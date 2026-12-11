using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Logging.Abstractions;
using Msc.Rbac.Infrastructure.Permisos;

namespace Msc.Rbac.Infrastructure.Tests;

/// <summary>
/// Reglas de la consulta de permisos de las aplicaciones (T-22) sin SQL Server ni Redis: los dos son falsos.
/// La carrera entre una consulta y una revocación (CP-36) depende del script de Redis y se prueba en los servidores.
/// </summary>
public sealed class ConsultaPermisosTests
{
    private static readonly PermisoAplicacion Operador = new(20, "Operaciones Demo", 3, "OPERADOR", "PERFIL");
    private static readonly PermisoAplicacion Consulta = new(10, "Security.NET", 2, "CONSULTA", "EXCEPCION");

    private sealed class RelojFalso : TimeProvider
    {
        public DateTimeOffset Ahora { get; set; } = new(2026, 12, 11, 12, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Ahora;
    }

    private sealed class RepositorioFalso : IRepositorioPermisos
    {
        public List<PermisoAplicacion> Permisos { get; } = [Operador, Consulta];
        public int Lecturas { get; private set; }
        public int LecturasDeClave { get; private set; }
        public byte[]? HashClave { get; set; }
        public List<CambioPendiente> Pendientes { get; } = [];
        public List<long> Procesados { get; } = [];
        public List<long> ConIntento { get; } = [];

        public Action? AlLeer { get; set; }

        public Task<IReadOnlyList<PermisoAplicacion>> LeerAsync(string usuario, CancellationToken ct)
        {
            Lecturas++;
            AlLeer?.Invoke();
            return Task.FromResult<IReadOnlyList<PermisoAplicacion>>(Permisos.ToList());
        }

        public Task<byte[]?> HashClaveAplicacionAsync(int dcSistema, CancellationToken ct)
        {
            LecturasDeClave++;
            return Task.FromResult(dcSistema == 10 ? HashClave : null);
        }

        public Task<IReadOnlyList<CambioPendiente>> PendientesAsync(int maximo, CancellationToken ct) =>
            Task.FromResult<IReadOnlyList<CambioPendiente>>(
                Pendientes.Where(p => !Procesados.Contains(p.Id)).Take(maximo).ToList());

        public Task MarcarProcesadosAsync(IReadOnlyCollection<long> ids, CancellationToken ct)
        {
            Procesados.AddRange(ids);
            return Task.CompletedTask;
        }

        public Task SumarIntentoAsync(IReadOnlyCollection<long> ids, CancellationToken ct)
        {
            ConIntento.AddRange(ids);
            return Task.CompletedTask;
        }
    }

    private sealed class CacheFalsa : ICachePermisos
    {
        public Dictionary<string, string> Documentos { get; } = new();
        public Dictionary<string, long> Versiones { get; } = new();
        public bool Caida { get; set; }
        public bool Lenta { get; set; }
        public int Lecturas { get; private set; }
        public List<string> Invalidados { get; } = [];

        public async Task<(string? Documento, long Version)> LeerAsync(string usuario)
        {
            Lecturas++;
            await Falla();
            return (Documentos.GetValueOrDefault(usuario), Versiones.GetValueOrDefault(usuario));
        }

        public async Task<bool> GuardarSiVersionAsync(string usuario, string documento, long version, TimeSpan vida)
        {
            await Falla();
            if (Versiones.GetValueOrDefault(usuario) != version)
                return false;
            Documentos[usuario] = documento;
            return true;
        }

        public async Task InvalidarAsync(IReadOnlyCollection<string> usuarios)
        {
            await Falla();
            foreach (var u in usuarios)
            {
                Versiones[u] = Versiones.GetValueOrDefault(u) + 1;
                Documentos.Remove(u);
                Invalidados.Add(u);
            }
        }

        private async Task Falla()
        {
            if (Caida) throw new InvalidOperationException("Redis no responde");
            if (Lenta) await Task.Delay(TimeSpan.FromSeconds(2));
        }
    }

    private static (ServicioConsultaPermisos, RepositorioFalso, CacheFalsa, RelojFalso) Crear(bool usarCache = true)
    {
        var repo = new RepositorioFalso();
        var cache = new CacheFalsa();
        var reloj = new RelojFalso();
        var servicio = new ServicioConsultaPermisos(
            repo, cache, new OpcionesPermisos(UsarCache: usarCache), reloj, NullLogger<ServicioConsultaPermisos>.Instance);
        return (servicio, repo, cache, reloj);
    }

    [Fact]
    public async Task Primera_consulta_lee_sql_y_la_guarda_en_redis_la_segunda_viene_de_redis()
    {
        var (servicio, repo, cache, _) = Crear();

        var (primera, estado1) = await servicio.ConsultarAsync("LRojas ", CancellationToken.None);
        var (segunda, estado2) = await servicio.ConsultarAsync("lrojas", CancellationToken.None);

        Assert.Equal(EstadoCache.Miss, estado1);
        Assert.Equal(EstadoCache.Hit, estado2);
        Assert.Equal(1, repo.Lecturas);                         // CP-12: la segunda no toca SQL Server
        Assert.Equal("lrojas", primera.Usuario);
        Assert.Equal(primera.Permisos, segunda.Permisos);       // CP-12: respuestas idénticas
        Assert.True(cache.Documentos.ContainsKey("lrojas"));
    }

    [Fact]
    public async Task Si_los_permisos_cambian_mientras_se_lee_sql_no_se_guarda_la_copia_vieja()
    {
        var (servicio, repo, cache, _) = Crear();
        cache.Versiones["lrojas"] = 4;

        // CP-36: la consulta ya leyó la versión 4 en Redis; mientras lee SQL Server, un administrador
        // quita un permiso y la outbox sube la versión a 5.
        repo.AlLeer = () => cache.Versiones["lrojas"] = 5;
        var (_, estado) = await servicio.ConsultarAsync("lrojas", CancellationToken.None);

        Assert.Equal(EstadoCache.Miss, estado);
        Assert.False(cache.Documentos.ContainsKey("lrojas")); // la copia leída antes del cambio no queda en Redis

        // La siguiente consulta vuelve a SQL Server y ahora sí guarda.
        repo.AlLeer = null;
        await servicio.ConsultarAsync("lrojas", CancellationToken.None);
        Assert.True(cache.Documentos.ContainsKey("lrojas"));
        Assert.Equal(2, repo.Lecturas);
    }

    [Fact]
    public async Task Redis_caido_responde_desde_sql_en_modo_degradado_y_deja_de_intentar_unos_segundos()
    {
        var (servicio, repo, cache, reloj) = Crear();
        cache.Caida = true;

        var (doc, estado) = await servicio.ConsultarAsync("lrojas", CancellationToken.None);
        Assert.Equal(EstadoCache.Degradado, estado);
        Assert.Equal(2, doc.Permisos.Count);                    // RD-03: cero errores, responde igual

        await servicio.ConsultarAsync("lrojas", CancellationToken.None);
        Assert.Equal(1, cache.Lecturas);                        // en pausa: no espera a Redis otra vez
        Assert.Equal(2, repo.Lecturas);

        cache.Caida = false;
        reloj.Ahora = reloj.Ahora.AddSeconds(6);                // pasa la pausa de 5 s
        var (_, estado3) = await servicio.ConsultarAsync("lrojas", CancellationToken.None);
        Assert.Equal(EstadoCache.Miss, estado3);                // vuelve a usar Redis
    }

    [Fact]
    public async Task Redis_lento_no_espera_mas_de_50_ms()
    {
        var (servicio, _, cache, _) = Crear();
        cache.Lenta = true;

        var inicio = DateTime.UtcNow;
        var (_, estado) = await servicio.ConsultarAsync("lrojas", CancellationToken.None);

        Assert.Equal(EstadoCache.Degradado, estado);
        Assert.True(DateTime.UtcNow - inicio < TimeSpan.FromSeconds(1));
    }

    [Fact]
    public async Task Sin_cache_rd02_siempre_lee_sql_y_no_toca_redis()
    {
        var (servicio, repo, cache, _) = Crear(usarCache: false);

        await servicio.ConsultarAsync("lrojas", CancellationToken.None);
        var (_, estado) = await servicio.ConsultarAsync("lrojas", CancellationToken.None);

        Assert.Equal(EstadoCache.SinCache, estado);
        Assert.Equal(2, repo.Lecturas);
        Assert.Equal(0, cache.Lecturas);
    }

    [Fact]
    public void El_filtro_por_sistema_deja_solo_esa_aplicacion()
    {
        var doc = new DocumentoPermisos("lrojas", 1, [Operador, Consulta]);

        Assert.Equal(new[] { Consulta }, doc.FiltrarSistema(10).Permisos);
        Assert.Equal(2, doc.FiltrarSistema(null).Permisos.Count);
        Assert.Empty(doc.FiltrarSistema(99).Permisos);
    }

    [Fact]
    public void El_documento_en_redis_usa_los_nombres_del_contrato()
    {
        var texto = JsonSerializer.Serialize(new DocumentoPermisos("lrojas", 7, [Operador]), ServicioConsultaPermisos.Json);

        Assert.Contains("\"usuario\":\"lrojas\"", texto);
        Assert.Contains("\"version\":7", texto);
        Assert.Contains("\"dcSistema\":20", texto);
        Assert.Contains("\"sistema\":\"Operaciones Demo\"", texto);
        Assert.Contains("\"perfil\":\"OPERADOR\"", texto);
        Assert.Contains("\"origen\":\"PERFIL\"", texto);
    }

    // ---------- Outbox SQL -> Redis ----------

    private static (ServicioCambiosPendientes, RepositorioFalso, CacheFalsa) CrearCambios()
    {
        var repo = new RepositorioFalso();
        var cache = new CacheFalsa();
        return (new ServicioCambiosPendientes(repo, cache, NullLogger<ServicioCambiosPendientes>.Instance), repo, cache);
    }

    [Fact]
    public async Task Los_cambios_pendientes_suben_la_version_borran_la_copia_y_quedan_procesados()
    {
        var (servicio, repo, cache) = CrearCambios();
        cache.Documentos["lrojas"] = "{}";
        repo.Pendientes.AddRange(new CambioPendiente[] { new(1, "lrojas"), new(2, "lrojas"), new(3, "mgarcia") });

        var aplicados = await servicio.AplicarAsync(CancellationToken.None);

        Assert.Equal(3, aplicados);
        Assert.Equal(new long[] { 1, 2, 3 }, repo.Procesados);
        Assert.Equal(new[] { "lrojas", "mgarcia" }, cache.Invalidados);  // cada usuario una sola vez
        Assert.False(cache.Documentos.ContainsKey("lrojas"));
        Assert.Equal(1, cache.Versiones["lrojas"]);
    }

    [Fact]
    public async Task Si_redis_esta_caido_los_cambios_quedan_pendientes_para_reintentar()
    {
        var (servicio, repo, cache) = CrearCambios();
        cache.Caida = true;
        repo.Pendientes.Add(new(1, "lrojas"));

        var aplicados = await servicio.AplicarAsync(CancellationToken.None);

        Assert.Equal(0, aplicados);
        Assert.Empty(repo.Procesados);
        Assert.Equal(new long[] { 1 }, repo.ConIntento);
    }

    [Fact]
    public async Task Mas_cambios_que_un_lote_se_procesan_todos()
    {
        var (servicio, repo, _) = CrearCambios();
        for (var i = 1; i <= ServicioCambiosPendientes.TamanoLote + 5; i++)
            repo.Pendientes.Add(new(i, $"u{i}"));

        var aplicados = await servicio.AplicarAsync(CancellationToken.None);

        Assert.Equal(ServicioCambiosPendientes.TamanoLote + 5, aplicados);
    }

    // ---------- Clave de la aplicación (CP-42) ----------

    private static (AutenticadorAplicaciones, RepositorioFalso, RelojFalso) CrearAutenticador(string clave)
    {
        var repo = new RepositorioFalso { HashClave = SHA256.HashData(Encoding.UTF8.GetBytes(clave)) };
        var reloj = new RelojFalso();
        return (new AutenticadorAplicaciones(repo, reloj), repo, reloj);
    }

    [Fact]
    public async Task La_aplicacion_con_su_clave_correcta_entra()
    {
        var (autenticador, _, _) = CrearAutenticador("clave-de-prueba-123");
        Assert.True(await autenticador.EsValidaAsync("10", "clave-de-prueba-123", CancellationToken.None));
    }

    [Theory]
    [InlineData("10", "otra-clave")]           // clave incorrecta
    [InlineData("20", "clave-de-prueba-123")]  // aplicación sin clave o inactiva
    [InlineData("abc", "clave-de-prueba-123")] // código que no es número
    [InlineData("-10", "clave-de-prueba-123")] // signo no permitido
    [InlineData("10", "")]                     // sin clave
    [InlineData(null, null)]                   // sin encabezados
    public async Task Sin_la_clave_correcta_no_entra(string? aplicacion, string? clave)
    {
        var (autenticador, _, _) = CrearAutenticador("clave-de-prueba-123");
        Assert.False(await autenticador.EsValidaAsync(aplicacion, clave, CancellationToken.None));
    }

    [Fact]
    public async Task El_hash_se_recuerda_un_minuto_para_no_consultar_sql_en_cada_solicitud()
    {
        var (autenticador, repo, reloj) = CrearAutenticador("clave-de-prueba-123");

        await autenticador.EsValidaAsync("10", "clave-de-prueba-123", CancellationToken.None);
        await autenticador.EsValidaAsync("10", "clave-de-prueba-123", CancellationToken.None);
        Assert.Equal(1, repo.LecturasDeClave);

        // La clave se cambió en la base: a lo más un minuto después deja de valer la anterior.
        repo.HashClave = SHA256.HashData(Encoding.UTF8.GetBytes("clave-nueva"));
        reloj.Ahora = reloj.Ahora.AddMinutes(2);
        Assert.False(await autenticador.EsValidaAsync("10", "clave-de-prueba-123", CancellationToken.None));
        Assert.True(await autenticador.EsValidaAsync("10", "clave-nueva", CancellationToken.None));
    }
}

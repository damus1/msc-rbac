using Microsoft.Extensions.Logging.Abstractions;
using Msc.Rbac.Infrastructure.Bajas;
using Msc.Rbac.Infrastructure.Sesiones;

namespace Msc.Rbac.Infrastructure.Tests;

/// <summary>Reglas de la baja (T-13) sin SQL Server ni Redis: el repositorio y Redis son falsos.</summary>
public sealed class ServicioBajaTests
{
    private static readonly byte[] Marca = [0, 0, 0, 0, 0, 0, 7, 209];

    private sealed class RepositorioFalso : IRepositorioBajas
    {
        public List<SolicitudBaja> Recibidas { get; } = [];
        public ResultadoBaja Respuesta { get; set; } = ResultadoBaja.Ok(new ResumenBaja(2, 1, 3));

        public Task<ResultadoBaja> DarDeBajaAsync(SolicitudBaja solicitud, CancellationToken ct)
        {
            Recibidas.Add(solicitud);
            return Task.FromResult(Respuesta);
        }
    }

    private sealed class RevocacionFalsa : IRevocacionSesiones
    {
        public List<string> Revocados { get; } = [];
        public bool RedisCaido { get; set; }

        public Task RevocarAsync(string usuario, CancellationToken ct)
        {
            if (RedisCaido) throw new InvalidOperationException("Redis no responde");
            Revocados.Add(usuario);
            return Task.CompletedTask;
        }

        public Task<DateTimeOffset?> RevocadaDesdeAsync(string usuario, CancellationToken ct)
            => Task.FromResult<DateTimeOffset?>(null);
    }

    private static (ServicioBaja, RepositorioFalso, RevocacionFalsa) Crear()
    {
        var repo = new RepositorioFalso();
        var revocacion = new RevocacionFalsa();
        return (new ServicioBaja(repo, revocacion, NullLogger<ServicioBaja>.Instance), repo, revocacion);
    }

    [Fact]
    public async Task Baja_manual_correcta_cierra_las_sesiones()
    {
        var (servicio, repo, revocacion) = Crear();

        var r = await servicio.DarDeBajaAsync(
            new SolicitudBaja(" mgarcia ", OrigenBaja.Manual, "rsalas", " Término de contrato ", Marca), default);

        Assert.True(r.Correcta);
        Assert.Equal("mgarcia", repo.Recibidas.Single().Usuario);
        Assert.Equal("Término de contrato", repo.Recibidas.Single().Motivo);
        Assert.Equal("mgarcia", Assert.Single(revocacion.Revocados));
    }

    [Fact]
    public async Task Baja_manual_sin_motivo_es_ERR_03_y_no_toca_la_base()
    {
        var (servicio, repo, _) = Crear();

        var r = await servicio.DarDeBajaAsync(new SolicitudBaja("mgarcia", OrigenBaja.Manual, "rsalas", "  ", Marca), default);

        Assert.Equal(ErroresBaja.FaltanDatos, r.Codigo);
        Assert.Empty(repo.Recibidas);
    }

    [Fact]
    public async Task Baja_manual_sin_marca_es_ERR_03()
    {
        var (servicio, repo, _) = Crear();

        var r = await servicio.DarDeBajaAsync(new SolicitudBaja("mgarcia", OrigenBaja.Manual, "rsalas", "Salida", null), default);

        Assert.Equal(ErroresBaja.FaltanDatos, r.Codigo);
        Assert.Empty(repo.Recibidas);
    }

    [Fact]
    public async Task Nadie_se_da_de_baja_a_si_mismo()
    {
        var (servicio, repo, _) = Crear();

        var r = await servicio.DarDeBajaAsync(new SolicitudBaja("RSALAS", OrigenBaja.Manual, "rsalas", "Prueba", Marca), default);

        Assert.Equal(ErroresBaja.NoPermitido, r.Codigo);
        Assert.Empty(repo.Recibidas);
    }

    [Fact]
    public async Task Baja_por_directorio_no_pide_marca_ni_motivo_del_operador()
    {
        var (servicio, repo, revocacion) = Crear();

        var r = await servicio.DarDeBajaAsync(
            new SolicitudBaja("lrojas", OrigenBaja.Directorio, "rsalas", null, null, new DateOnly(2026, 12, 9)), default);

        Assert.True(r.Correcta);
        Assert.Equal(OrigenBaja.Directorio, repo.Recibidas.Single().Origen);
        Assert.Equal("lrojas", Assert.Single(revocacion.Revocados));
    }

    [Fact]
    public async Task Si_la_base_rechaza_la_baja_no_se_cierran_sesiones()
    {
        var (servicio, repo, revocacion) = Crear();
        repo.Respuesta = ResultadoBaja.Error(ErroresBaja.Conflicto, "Otro administrador modificó este registro.");

        var r = await servicio.DarDeBajaAsync(new SolicitudBaja("mgarcia", OrigenBaja.Manual, "rsalas", "Salida", Marca), default);

        Assert.Equal(ErroresBaja.Conflicto, r.Codigo);
        Assert.Empty(revocacion.Revocados);
    }

    [Fact]
    public async Task Si_Redis_no_responde_la_baja_igual_queda_hecha()
    {
        var (servicio, _, revocacion) = Crear();
        revocacion.RedisCaido = true;

        var r = await servicio.DarDeBajaAsync(new SolicitudBaja("mgarcia", OrigenBaja.Manual, "rsalas", "Salida", Marca), default);

        Assert.True(r.Correcta);
    }

    [Fact]
    public async Task Motivo_de_mas_de_500_caracteres_es_ERR_03()
    {
        var (servicio, repo, _) = Crear();

        var r = await servicio.DarDeBajaAsync(
            new SolicitudBaja("mgarcia", OrigenBaja.Manual, "rsalas", new string('x', 501), Marca), default);

        Assert.Equal(ErroresBaja.FaltanDatos, r.Codigo);
        Assert.Empty(repo.Recibidas);
    }
}

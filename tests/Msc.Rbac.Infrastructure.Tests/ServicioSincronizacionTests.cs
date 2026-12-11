using Microsoft.Extensions.Logging.Abstractions;
using Msc.Rbac.Infrastructure.Bajas;
using Msc.Rbac.Infrastructure.Directorio;
using Msc.Rbac.Infrastructure.Sesiones;

namespace Msc.Rbac.Infrastructure.Tests;

/// <summary>Reglas de la sincronización con el directorio (T-13, HU12) sin SQL Server ni Redis.</summary>
public sealed class ServicioSincronizacionTests
{
    private static readonly ReglasSincronizacion Reglas = new(PorcentajeMaximoBajas: 5, MaximoBajasPorEjecucion: 10, BajasSinFreno: 1);

    private sealed class DirectorioFalso : IRepositorioDirectorio
    {
        public AltasAplicadas? Respuesta { get; set; }
        public (int Altas, int Bajas, bool Frenada, string Motivo)? Cierre { get; private set; }

        public Task<AltasAplicadas?> AplicarAltasAsync(OrigenSincronizacion origen, CancellationToken ct) =>
            Task.FromResult(Respuesta);

        public Task CerrarEjecucionAsync(int idEjecucion, int altas, int bajas, bool frenada, string motivo, CancellationToken ct)
        {
            Cierre = (altas, bajas, frenada, motivo);
            return Task.CompletedTask;
        }

        public Task<bool> AgregarAlDirectorioAsync(IngresoDirectorio ingreso, CancellationToken ct) => Task.FromResult(true);
    }

    private sealed class BajasFalsas : IRepositorioBajas
    {
        public List<SolicitudBaja> Recibidas { get; } = [];

        public Task<ResultadoBaja> DarDeBajaAsync(SolicitudBaja solicitud, CancellationToken ct)
        {
            Recibidas.Add(solicitud);
            return Task.FromResult(ResultadoBaja.Ok(new ResumenBaja(1, 0, 2)));
        }
    }

    private sealed class SesionesFalsas : IRevocacionSesiones
    {
        public List<string> Revocados { get; } = [];

        public Task RevocarAsync(string usuario, CancellationToken ct)
        {
            Revocados.Add(usuario);
            return Task.CompletedTask;
        }

        public Task<DateTimeOffset?> RevocadaDesdeAsync(string usuario, CancellationToken ct) =>
            Task.FromResult<DateTimeOffset?>(null);
    }

    private static (ServicioSincronizacion, DirectorioFalso, BajasFalsas, SesionesFalsas) Crear()
    {
        var directorio = new DirectorioFalso();
        var bajas = new BajasFalsas();
        var sesiones = new SesionesFalsas();
        var servicioBaja = new ServicioBaja(bajas, sesiones, NullLogger<ServicioBaja>.Instance);
        return (new ServicioSincronizacion(directorio, servicioBaja, Reglas, NullLogger<ServicioSincronizacion>.Instance),
            directorio, bajas, sesiones);
    }

    private static AltasAplicadas Aplicadas(int enDirectorio, int enSistema, string[] nuevos, string[] ausentes) =>
        new(IdEjecucion: 1, enDirectorio, enSistema, nuevos, Actualizados: 0, SinCorreo: 0, ausentes);

    [Fact]
    public async Task Alta_nueva_sin_ausentes_no_da_de_baja_a_nadie()
    {
        var (servicio, directorio, bajas, _) = Crear();
        directorio.Respuesta = Aplicadas(7, 7, ["nuevo01"], []);

        var r = await servicio.SincronizarAsync(OrigenSincronizacion.Sondeo, default);

        Assert.True(r.Ejecutada);
        Assert.Equal(1, r.Altas);
        Assert.Equal("nuevo01", Assert.Single(r.Nuevos));
        Assert.Empty(bajas.Recibidas);
        Assert.Equal((1, 0, false), (directorio.Cierre!.Value.Altas, directorio.Cierre.Value.Bajas, directorio.Cierre.Value.Frenada));
    }

    [Fact]
    public async Task Quien_ya_no_esta_en_el_directorio_se_da_de_baja_y_se_cierran_sus_sesiones()
    {
        var (servicio, directorio, bajas, sesiones) = Crear();
        directorio.Respuesta = Aplicadas(6, 7, [], ["lrojas"]);

        var r = await servicio.SincronizarAsync(OrigenSincronizacion.Sondeo, default);

        Assert.Equal(1, r.Bajas);
        Assert.False(r.Frenada);
        var baja = Assert.Single(bajas.Recibidas);
        Assert.Equal(("lrojas", OrigenBaja.Sondeo, RepositorioBajas.OperadorDirectorio), (baja.Usuario, baja.Origen, baja.Operador));
        Assert.Equal("lrojas", Assert.Single(sesiones.Revocados));
    }

    [Fact]
    public async Task CP31_si_el_directorio_devuelve_40_de_100_no_se_da_de_baja_a_nadie()
    {
        var (servicio, directorio, bajas, _) = Crear();
        var ausentes = Enumerable.Range(1, 60).Select(i => $"u{i:000}").ToArray();
        directorio.Respuesta = Aplicadas(40, 100, [], ausentes);

        var r = await servicio.SincronizarAsync(OrigenSincronizacion.Sondeo, default);

        Assert.True(r.Frenada);
        Assert.Equal(0, r.Bajas);
        Assert.Empty(bajas.Recibidas);
        Assert.True(directorio.Cierre!.Value.Frenada);
        Assert.Contains("FRENADA", directorio.Cierre.Value.Motivo);
    }

    [Fact]
    public async Task Si_la_otra_instancia_esta_sincronizando_no_hace_nada()
    {
        var (servicio, directorio, bajas, _) = Crear();
        directorio.Respuesta = null;

        var r = await servicio.SincronizarAsync(OrigenSincronizacion.Sondeo, default);

        Assert.False(r.Ejecutada);
        Assert.Null(directorio.Cierre);
        Assert.Empty(bajas.Recibidas);
    }

    [Theory]
    [InlineData(0, 100, 100, false)]   // nadie falta
    [InlineData(1, 7, 6, false)]       // una baja en los datos de prueba (14 %): pasa por BajasSinFreno (CP-06)
    [InlineData(2, 7, 5, true)]        // dos de 7 (29 %): sobre el 5 %
    [InlineData(5, 100, 95, false)]    // 5 de 100: justo el 5 %
    [InlineData(6, 100, 94, true)]     // 6 de 100: sobre el 5 %
    [InlineData(11, 1000, 989, true)]  // más que el máximo por ejecución
    [InlineData(1, 1, 0, true)]        // el directorio llegó vacío: se frena aunque sea una sola
    public void Freno_de_seguridad(int ausentes, int enSistema, int enDirectorio, bool frena)
    {
        Assert.Equal(frena, ServicioSincronizacion.DebeFrenar(ausentes, enSistema, enDirectorio, Reglas, out _));
    }
}

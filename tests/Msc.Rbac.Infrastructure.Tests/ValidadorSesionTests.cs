using Microsoft.Extensions.Logging.Abstractions;
using Msc.Rbac.Infrastructure.Datos;
using Msc.Rbac.Infrastructure.Sesiones;

namespace Msc.Rbac.Infrastructure.Tests;

/// <summary>Una sesión revocada (por ejemplo, por una baja) deja de valer en cualquiera de los dos servidores.</summary>
public sealed class ValidadorSesionTests
{
    private sealed class RevocacionesFalsas : IRevocacionSesiones
    {
        public DateTimeOffset? Desde { get; set; }
        public bool RedisCaido { get; set; }

        public Task RevocarAsync(string usuario, CancellationToken ct) => Task.CompletedTask;

        public Task<DateTimeOffset?> RevocadaDesdeAsync(string usuario, CancellationToken ct)
            => RedisCaido ? throw new InvalidOperationException("Redis no responde") : Task.FromResult(Desde);
    }

    private static readonly DateTimeOffset Ahora = new(2026, 12, 9, 15, 0, 0, TimeSpan.Zero);

    private static (ValidadorSesion, RevocacionesFalsas, RepositorioCuentasFalso) Crear()
    {
        var revocaciones = new RevocacionesFalsas();
        var cuentas = new RepositorioCuentasFalso();
        return (new ValidadorSesion(revocaciones, cuentas, NullLogger<ValidadorSesion>.Instance), revocaciones, cuentas);
    }

    [Fact]
    public async Task Sin_revocacion_la_sesion_sigue()
    {
        var (validador, _, _) = Crear();
        Assert.True(await validador.SigueValidaAsync("mgarcia", Ahora, default));
    }

    [Fact]
    public async Task Sesion_iniciada_antes_de_la_baja_se_cierra()
    {
        var (validador, revocaciones, _) = Crear();
        revocaciones.Desde = Ahora.AddMinutes(5);

        Assert.False(await validador.SigueValidaAsync("mgarcia", Ahora, default));
    }

    [Fact]
    public async Task Sesion_iniciada_despues_de_la_revocacion_sigue()
    {
        var (validador, revocaciones, _) = Crear();
        revocaciones.Desde = Ahora.AddMinutes(-5);

        Assert.True(await validador.SigueValidaAsync("mgarcia", Ahora, default));
    }

    [Fact]
    public async Task Sin_Redis_una_cuenta_desactivada_pierde_la_sesion()
    {
        var (validador, revocaciones, cuentas) = Crear();
        revocaciones.RedisCaido = true;
        cuentas.Cuentas["mgarcia"] = new CuentaAcceso(4, "mgarcia", "María García", "hash", "COLABORADOR", "DESACTIVADA", 0, null);

        Assert.False(await validador.SigueValidaAsync("mgarcia", Ahora, default));
    }

    [Fact]
    public async Task Sin_Redis_una_cuenta_activa_conserva_la_sesion()
    {
        var (validador, revocaciones, cuentas) = Crear();
        revocaciones.RedisCaido = true;
        cuentas.Cuentas["mgarcia"] = new CuentaAcceso(4, "mgarcia", "María García", "hash", "COLABORADOR", "ACTIVA", 0, null);

        Assert.True(await validador.SigueValidaAsync("mgarcia", Ahora, default));
    }
}

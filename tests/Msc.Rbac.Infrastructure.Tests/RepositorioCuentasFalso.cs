using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Tests;

/// <summary>Repositorio en memoria: imita la base de datos para probar el login sin SQL Server.</summary>
public sealed class RepositorioCuentasFalso : IRepositorioCuentas
{
    public Dictionary<string, CuentaAcceso> Cuentas { get; } = [];

    public Task<CuentaAcceso?> BuscarPorUsuarioAsync(string usuario, CancellationToken ct)
        => Task.FromResult(Cuentas.GetValueOrDefault(usuario));

    public Task RegistrarFalloAsync(int idCuenta, CancellationToken ct)
    {
        var c = Cuentas.Values.First(x => x.IdCuenta == idCuenta);
        var intentos = c.IntentosFallidos + 1;
        Cuentas[c.Usuario] = c with
        {
            IntentosFallidos = intentos,
            BloqueadaHasta = intentos >= 5 ? DateTime.UtcNow.AddMinutes(15) : c.BloqueadaHasta
        };
        return Task.CompletedTask;
    }

    public Task ReiniciarIntentosAsync(int idCuenta, CancellationToken ct)
    {
        var c = Cuentas.Values.First(x => x.IdCuenta == idCuenta);
        Cuentas[c.Usuario] = c with { IntentosFallidos = 0, BloqueadaHasta = null };
        return Task.CompletedTask;
    }
        public Task CambiarContrasenaAsync(int idCuenta, string hashContrasena, string usuario, CancellationToken ct)
    {
        var c = Cuentas.Values.First(x => x.IdCuenta == idCuenta);
        Cuentas[c.Usuario] = c with { HashContrasena = hashContrasena };
        return Task.CompletedTask;
    }
}
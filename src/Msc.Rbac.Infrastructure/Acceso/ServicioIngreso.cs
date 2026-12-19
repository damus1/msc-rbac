using Microsoft.AspNetCore.Identity;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Acceso;

/// <summary>Cómo terminó un intento de ingreso.</summary>
public enum ResultadoIngreso
{
    Correcto,
    CredencialesInvalidas, //ER-13
    Bloqueada, //ER-14
}

/// <summary>Revisa usuario y contraseña, y aplica el bloqueo por intentos.</summary>
public sealed class ServicioIngreso(IRepositorioCuentas cuentas)
{
    private readonly PasswordHasher<CuentaAcceso> hasher = new();

    public async Task<(ResultadoIngreso Resultado, CuentaAcceso? Cuenta)> IngresarAsync (
        string usuario, string contrasena, CancellationToken ct)
    {
        var cuenta = await cuentas.BuscarPorUsuarioAsync(usuario, ct);

        //1. Si no existe la cuenta, no se dice cuál de los dos datos es inválido (SEC-06).
        if (cuenta is null || cuenta.Estado != "ACTIVA" || cuenta.HashContrasena is null)
        {
            hasher.HashPassword(null!, contrasena);
            return (ResultadoIngreso.CredencialesInvalidas, null);

        }

        //2. Si la cuenta está bloqueada, no se dice cuál de los dos datos es inválido
        if (cuenta.BloqueadaHasta > DateTime.UtcNow)
            return (ResultadoIngreso.Bloqueada, null);

        //3. Si la contraseña es inválida, se registra el fallo (al 5.º la cuenta queda bloqueada 15 minutos) y la
        //   respuesta es siempre la misma (ERR-13). ERR-14 aparece recién en el intento siguiente (CP-43).
        var verificacion = hasher.VerifyHashedPassword(cuenta, cuenta.HashContrasena, contrasena);
        if (verificacion == PasswordVerificationResult.Failed)
        {
            await cuentas.RegistrarFalloAsync(cuenta.IdCuenta, ct);
            return (ResultadoIngreso.CredencialesInvalidas, null);
        }

        //4. Si la contraseña es correcta, se devuelve la cuenta
        await cuentas.ReiniciarIntentosAsync(cuenta.IdCuenta, ct);
        return (ResultadoIngreso.Correcto, cuenta);
    }
    
}
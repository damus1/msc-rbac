using Microsoft.AspNetCore.Identity;
using Msc.Rbac.Infrastructure.Acceso;
using Msc.Rbac.Infrastructure.Datos;
namespace Msc.Rbac.Infrastructure.Tests;

public class ServicioIngresoTests
{
    private const string Clave = "Puerto.Seguro.2026";
    private readonly RepositorioCuentasFalso repo = new();
    private readonly ServicioIngreso servicio;

    public ServicioIngresoTests()
    {
        var hash = new PasswordHasher<CuentaAcceso>().HashPassword(null!, Clave);
        repo.Cuentas["rsalas"] = new CuentaAcceso(1, "rsalas", "Rodrigo Salas", hash, "ADMINISTRADOR_TI", "ACTIVA", 0, null);
        servicio = new ServicioIngreso(repo);
    }

    [Fact]
    public async Task Contrasena_correcta_permite_ingresar()
    {
        var (resultado, cuenta) = await servicio.IngresarAsync("rsalas", Clave, default);
        Assert.Equal(ResultadoIngreso.Correcto, resultado);
        Assert.Equal("ADMINISTRADOR_TI", cuenta!.Rol);
    }

    [Fact]
    public async Task Contrasena_mala_y_usuario_inexistente_dan_el_mismo_resultado()
    {
        var (mala, _) = await servicio.IngresarAsync("rsalas", "mala", default);
        var (noExiste, _) = await servicio.IngresarAsync("noexiste", Clave, default);
        Assert.Equal(ResultadoIngreso.CredencialesInvalidas, mala);
        Assert.Equal(ResultadoIngreso.CredencialesInvalidas, noExiste);
    }

    [Fact]
    public async Task Cinco_fallos_bloquean_la_cuenta_aunque_luego_la_contrasena_sea_correcta()
    {
        for (var i = 0; i < 4; i++)
            await servicio.IngresarAsync("rsalas", "mala", default);

        var (quinto, _) = await servicio.IngresarAsync("rsalas", "mala", default);
        var (despues, _) = await servicio.IngresarAsync("rsalas", Clave, default);

        // CP-43: los 5 intentos fallidos reciben el mismo mensaje (ERR-13); ERR-14 recién desde el 6.º
        Assert.Equal(ResultadoIngreso.CredencialesInvalidas, quinto);
        Assert.Equal(ResultadoIngreso.Bloqueada, despues);
    }

    [Fact]
    public async Task Ingreso_correcto_reinicia_los_intentos()
    {
        await servicio.IngresarAsync("rsalas", "mala", default);
        await servicio.IngresarAsync("rsalas", Clave, default);
        Assert.Equal(0, repo.Cuentas["rsalas"].IntentosFallidos);
    }

    [Fact]
    public async Task Cuenta_no_activa_no_puede_ingresar()
    {
        repo.Cuentas["rsalas"] = repo.Cuentas["rsalas"] with { Estado = "PENDIENTE_ACTIVACION" };
        var (resultado, _) = await servicio.IngresarAsync("rsalas", Clave, default);
        Assert.Equal(ResultadoIngreso.CredencialesInvalidas, resultado);
    }
}
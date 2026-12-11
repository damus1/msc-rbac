using Microsoft.AspNetCore.Authorization;
using System.Xml.Linq;
using Microsoft.AspNetCore.Authorization.Infrastructure;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Msc.Rbac.Api.Tests;

/// <summary>
/// La API sin SQL Server ni Redis: solo se arma para leer cómo quedó protegido cada endpoint.
/// Los procesos de fondo (sondeo del directorio y cambios pendientes) no se inician.
/// </summary>
public sealed class FabricaApi : WebApplicationFactory<Program>
{
    static FabricaApi()
    {
        // Program.cs lee las cadenas de conexión antes de que la fábrica aplique su configuración,
        // por eso van como variables de entorno. Apuntan a puertos cerrados: nada se conecta.
        Environment.SetEnvironmentVariable("ConnectionStrings__Sql",
            "Server=127.0.0.1,1;Database=SecurityNetDemo;Integrated Security=true;TrustServerCertificate=true;Connect Timeout=1");
        Environment.SetEnvironmentVariable("ConnectionStrings__Redis", "127.0.0.1:1,connectTimeout=200");
        Environment.SetEnvironmentVariable("BaseDatos__InicializarAlArrancar", "false");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Pruebas");
        builder.ConfigureTestServices(servicios =>
        {
            var propios = servicios
                .Where(d => d.ServiceType == typeof(IHostedService)
                            && d.ImplementationType?.Assembly == typeof(Program).Assembly)
                .ToList();
            foreach (var d in propios)
                servicios.Remove(d);

            // Las llaves de la cookie quedan en memoria: sin esto se esperan 5 s a un Redis que no existe.
            servicios.PostConfigure<KeyManagementOptions>(o => o.XmlRepository = new LlavesEnMemoria());
        });
    }
}

/// <summary>Repositorio de llaves de Data Protection solo para las pruebas.</summary>
internal sealed class LlavesEnMemoria : IXmlRepository
{
    private readonly List<XElement> _llaves = [];
    public IReadOnlyCollection<XElement> GetAllElements() => _llaves.ToList();
    public void StoreElement(XElement element, string friendlyName) => _llaves.Add(element);
}

/// <summary>
/// Autorización en el servidor (T-24): cada endpoint de /api tiene exactamente la protección que le corresponde.
/// Si alguien agrega un endpoint y olvida Roles(...), esta prueba falla en el CI.
/// </summary>
public sealed class AutorizacionEndpointsTests
{
    private const string Publico = "PUBLICO";
    private const string Sesion = "SESION";            // cualquier persona con sesión iniciada
    private const string Admin = "ROL:ADMINISTRADOR_TI";

    // Los únicos endpoints sin sesión: ingreso, enlaces de correo, pedir acceso, salud y la consulta de
    // las aplicaciones (que se autoriza con la clave de la aplicación, CP-42).
    private static readonly HashSet<string> Publicos =
    [
        "POST /api/auth/ingresar",
        "POST /api/cuentas/activar",
        "POST /api/cuentas/restablecer",
        "POST /api/cuentas/reenviar-activacion",
        "POST /api/cuentas/recuperar",
        "POST /api/solicitudes-acceso",
        "GET /api/salud",
        "GET /api/aplicaciones/permisos/{usuario}",
    ];

    // Lo que puede usar cualquier persona con sesión, también un COLABORADOR: solo sus propios datos.
    private static readonly HashSet<string> ConSesion =
    [
        "GET /api/auth/sesion",
        "POST /api/auth/salir",
        "GET /api/mis-permisos",
        "POST /api/cuentas/cambiar-contrasena",
    ];

    [Fact]
    public async Task Cada_endpoint_tiene_la_proteccion_que_le_corresponde()
    {
        var encontrados = await LeerProteccionesAsync();

        // Si esto falla, la API no se armó bien y la prueba no estaría revisando nada.
        Assert.True(encontrados.Count >= 30, $"Se esperaban al menos 30 endpoints y se encontraron {encontrados.Count}.");

        var errores = new List<string>();
        foreach (var (endpoint, proteccion) in encontrados.OrderBy(x => x.Key))
        {
            var esperada = Publicos.Contains(endpoint) ? Publico : ConSesion.Contains(endpoint) ? Sesion : Admin;
            if (proteccion != esperada)
                errores.Add($"{endpoint}: tiene {proteccion} y debería tener {esperada}");
        }
        foreach (var endpoint in Publicos.Concat(ConSesion).Where(e => !encontrados.ContainsKey(e)))
            errores.Add($"{endpoint}: está en la lista de la prueba pero ya no existe");

        Assert.True(errores.Count == 0, "Endpoints mal protegidos:\n" + string.Join("\n", errores));
    }

    private static async Task<Dictionary<string, string>> LeerProteccionesAsync()
    {
        await using var fabrica = new FabricaApi();
        _ = fabrica.Server; // arma la API y registra los endpoints

        var fuente = fabrica.Services.GetRequiredService<EndpointDataSource>();
        var politicas = fabrica.Services.GetRequiredService<IAuthorizationPolicyProvider>();
        var resultado = new Dictionary<string, string>();

        foreach (var endpoint in fuente.Endpoints.OfType<RouteEndpoint>())
        {
            var ruta = "/" + (endpoint.RoutePattern.RawText ?? "").TrimStart('/');
            if (!ruta.StartsWith("/api/", StringComparison.Ordinal))
                continue;
            var proteccion = await ProteccionAsync(endpoint, politicas);
            foreach (var metodo in endpoint.Metadata.GetMetadata<IHttpMethodMetadata>()?.HttpMethods ?? [])
                resultado[$"{metodo} {ruta}"] = proteccion;
        }
        return resultado;
    }

    private static async Task<string> ProteccionAsync(Endpoint endpoint, IAuthorizationPolicyProvider politicas)
    {
        if (endpoint.Metadata.GetMetadata<IAllowAnonymous>() is not null)
            return Publico;

        var politica = await AuthorizationPolicy.CombineAsync(
            politicas,
            endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(),
            endpoint.Metadata.GetOrderedMetadata<AuthorizationPolicy>());
        if (politica is null)
            return "SIN_PROTECCION";

        var roles = politica.Requirements.OfType<RolesAuthorizationRequirement>()
            .SelectMany(r => r.AllowedRoles).Distinct().Order().ToList();
        if (roles.Count > 0)
            return "ROL:" + string.Join(",", roles);

        return politica.Requirements.OfType<DenyAnonymousAuthorizationRequirement>().Any() ? Sesion : "SIN_PROTECCION";
    }
}

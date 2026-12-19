using FastEndpoints;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
using StackExchange.Redis;
using Microsoft.AspNetCore.Authentication.Cookies;
using Msc.Rbac.Infrastructure.Acceso;
using Msc.Rbac.Infrastructure.Perfiles;
using Msc.Rbac.Infrastructure.Solicitudes;
using Msc.Rbac.Infrastructure.Bajas;
using Msc.Rbac.Infrastructure.Sesiones;
using Msc.Rbac.Infrastructure.Directorio;
using Msc.Rbac.Api.Features.Directorio;
using Msc.Rbac.Api.Features.Acceso;
using System.Net;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.HttpOverrides;
using Msc.Rbac.Infrastructure.Correo;
using Msc.Rbac.Infrastructure.Enlaces;
using Msc.Rbac.Infrastructure.Colaboradores;
using Msc.Rbac.Infrastructure.Excepciones;
using Msc.Rbac.Infrastructure.Permisos;
using Msc.Rbac.Api.Features.Aplicaciones;
using Msc.Rbac.Infrastructure.Bitacora;
using Msc.Rbac.Infrastructure.Departamentos;
using Msc.Rbac.Infrastructure.Recertificacion;

// "--solo-migrar": crea o actualiza la base (scripts de database/) y termina, sin levantar la API.
// Lo usa deploy/windows/3-desplegar-api.ps1 con la cuenta de administración de SQL Server, para que la API en IIS
// funcione con un usuario de permisos mínimos y nunca reciba la contraseña de sa (RI-06, CP-38).
var soloMigrar = args.Contains("--solo-migrar");
var builder = WebApplication.CreateBuilder(args.Where(a => a != "--solo-migrar").ToArray());

// Cadenas de conexión: la contraseña NO está en el repositorio (SEC-04).
// En desarrollo se define con: dotnet user-secrets set "ConnectionStrings:Sql" "..."
var cadenaSql = builder.Configuration.GetConnectionString("Sql")
    ?? throw new InvalidOperationException("Falta ConnectionStrings:Sql (ver docs/DESARROLLO.md).");
var cadenaRedis = builder.Configuration.GetConnectionString("Redis") ?? "localhost:6379";

if (soloMigrar)
{
    using var registro = LoggerFactory.Create(l => l.AddConsole());
    await new InicializadorBaseDatos(
        cadenaSql,
        Path.Combine(AppContext.BaseDirectory, "database"),
        registro.CreateLogger<InicializadorBaseDatos>()).EjecutarAsync();
    return;
}

var redis = ConnectionMultiplexer.Connect($"{cadenaRedis},abortConnect=false");
builder.Services.AddSingleton<IConnectionMultiplexer>(redis);
builder.Services.AddSingleton(new FabricaConexiones(                              
    new SqlConnectionStringBuilder(cadenaSql) { InitialCatalog = "SecurityNetDemo" }.ConnectionString));

// Las instancias de la API (IIS en las dos Windows) comparten en Redis las llaves que firman la cookie
// de sesión: así una sesión iniciada en un servidor sigue válida en el otro (CP-28, CP-50).
builder.Services.AddDataProtection()
    .SetApplicationName("msc-rbac")
    .PersistKeysToStackExchangeRedis(redis, "msc-rbac:llaves-proteccion-datos");

builder.Services.AddSingleton<IRepositorioCuentas, RepositorioCuentas>();
builder.Services.AddSingleton<ServicioIngreso>();
builder.Services.AddSingleton<RepositorioSolicitudes>();
builder.Services.AddSingleton<RepositorioPerfiles>();
builder.Services.AddSingleton<RepositorioColaboradores>();
builder.Services.AddSingleton<RepositorioExcepciones>();
builder.Services.AddSingleton<RepositorioBitacora>(); // consulta de la bitácora (T-24)
builder.Services.AddSingleton<RegistroSeguridad>(); // eventos ACCESO_DENEGADO
builder.Services.AddSingleton<RepositorioDepartamentos>(); // catálogo de departamentos (HU06)
builder.Services.AddSingleton<RepositorioRecertificacion>(); // recertificación de accesos (HU11)
builder.Services.AddSingleton(new OpcionesCorreo(                                
    builder.Configuration["Correo:Servidor"] ?? "localhost",
    builder.Configuration.GetValue("Correo:Puerto", 1025),
    builder.Configuration["Correo:Remitente"] ?? "portal-accesos@msc.example"));
builder.Services.AddSingleton<IServicioCorreo, ServicioCorreoSmtp>();

// Enlaces de un solo uso por correo (T-12, HU17 y HU18). Portal:Url arma http(s)://.../#activar=<token>.
builder.Services.AddSingleton(new OpcionesPortal(builder.Configuration["Portal:Url"] ?? "http://localhost:5173"));
builder.Services.AddSingleton<RepositorioEnlaces>();
builder.Services.AddSingleton<ServicioEnlaces>();

// Bajas (T-13): por aviso del directorio (simulado) o manual desde el portal. Cierran las sesiones al instante.
builder.Services.AddSingleton<IRevocacionSesiones, RevocacionSesionesRedis>();
builder.Services.AddSingleton<ValidadorSesion>();
builder.Services.AddSingleton<IRepositorioBajas, RepositorioBajas>();
builder.Services.AddSingleton<ServicioBaja>();

// Altas desde el directorio (T-13, HU12): revisión cada 10 minutos (solo en api1) y aviso simulado de AD.
// El freno de seguridad (5 %) evita bajas masivas si el directorio responde incompleto (CP-31).
builder.Services.AddSingleton(new ReglasSincronizacion(
    builder.Configuration.GetValue("Directorio:PorcentajeMaximoBajas", 5),
    builder.Configuration.GetValue("Directorio:MaximoBajasPorEjecucion", 10),
    builder.Configuration.GetValue("Directorio:BajasSinFreno", 1)));
builder.Services.AddSingleton<IRepositorioDirectorio, RepositorioDirectorio>();
builder.Services.AddSingleton<ServicioSincronizacion>();
builder.Services.AddHostedService<SondeoDirectorio>();

// Consulta de permisos para las aplicaciones satélite (T-22): Redis con 50 ms de espera máxima y SQL Server de respaldo.
// Permisos__UsarCache=false apaga Redis para medir el camino sin caché (RD-02).
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(new OpcionesPermisos(
    builder.Configuration.GetValue("Permisos:UsarCache", true),
    builder.Configuration.GetValue("Permisos:EsperaMaximaRedisMs", 50),
    builder.Configuration.GetValue("Permisos:TtlMinutos", 10),
    builder.Configuration.GetValue("Permisos:SegundosSinRedisTrasFalla", 5)));
builder.Services.AddSingleton<IRepositorioPermisos, RepositorioPermisos>();
builder.Services.AddSingleton<ICachePermisos, CachePermisosRedis>();
builder.Services.AddSingleton<AutenticadorAplicaciones>();
builder.Services.AddSingleton<ServicioConsultaPermisos>();
// Outbox SQL -> Redis (D-12): aplica rbac.cambio_pendiente cada 2 s (reintentos) y antes de responder cada cambio.
builder.Services.AddSingleton<ServicioCambiosPendientes>();
builder.Services.AddHostedService<ProcesoCambiosPendientes>();

// nginx (Linux) es la puerta de entrada: la API confía en sus encabezados X-Forwarded-For y X-Forwarded-Proto
// para saber la IP real del usuario y que la conexión original fue HTTPS (T-17, CP-50).
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    foreach (var ip in builder.Configuration.GetSection("Proxy:Confiables").Get<string[]>() ?? [])
        if (IPAddress.TryParse(ip, out var direccion))
            o.KnownProxies.Add(direccion);
});

builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(o =>
    {
        o.Cookie.Name = "msc_sesion";
        o.Cookie.HttpOnly = true; // NO permitir acceso desde JS 
        o.Cookie.SecurePolicy = CookieSecurePolicy.Always; // Solo HTTPS
        o.Cookie.SameSite = SameSiteMode.Strict; // No enviar la cookie a otros sitios
        // Ciclo de vida de la sesión (informe EVA 2, sección 9.3; CP-38, CP-47): se cierra tras 15 minutos sin uso y
        // dura como máximo 8 horas (un turno) desde el ingreso, aunque se siga usando.
        o.ExpireTimeSpan = TimeSpan.FromMinutes(15);
        o.SlidingExpiration = true; // Si el usuario está activo, la cookie se renueva
        o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; }; // No redirigir a /login, solo devolver 401
        // No redirigir a /acceso-denegado: se responde 403 y el intento queda en la bitácora como ACCESO_DENEGADO.
        o.Events.OnRedirectToAccessDenied = async c =>
        {
            c.Response.StatusCode = 403;
            var usuario = c.HttpContext.User.FindFirstValue(ClaimTypes.Name);
            if (usuario is not null)
                await c.HttpContext.RequestServices.GetRequiredService<RegistroSeguridad>().AccesoDenegadoAsync(
                    usuario, c.Request.Method, c.Request.Path.Value ?? "", "Su rol no permite esta acción", c.HttpContext.RequestAborted);
        };
        // En cada solicitud: si la sesión fue revocada (por ejemplo, por una baja) en cualquiera de los dos
        // servidores, se cierra aquí también (T-13, T-17).
        o.Events.OnValidatePrincipal = async c =>
        {
            var usuario = c.Principal?.FindFirstValue(ClaimTypes.Name);
            if (usuario is null) return;

            // Duración máxima: 8 horas desde el ingreso (claim "inicio"). Una sesión sin ese dato se cierra.
            var inicio = long.TryParse(c.Principal?.FindFirstValue(ClavesSesion.Inicio), out var segundos)
                ? DateTimeOffset.FromUnixTimeSeconds(segundos)
                : (DateTimeOffset?)null;
            if (inicio is null || DateTimeOffset.UtcNow - inicio > ClavesSesion.DuracionMaxima)
            {
                c.RejectPrincipal();
                await c.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
                return;
            }

            var validador = c.HttpContext.RequestServices.GetRequiredService<ValidadorSesion>();
            if (!await validador.SigueValidaAsync(usuario, c.Properties.IssuedUtc, c.HttpContext.RequestAborted))
            {
                c.RejectPrincipal();
                await c.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            }
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddFastEndpoints();

var app = builder.Build();

if (app.Configuration.GetValue("BaseDatos:InicializarAlArrancar", false))
{
    var inicializador = new InicializadorBaseDatos(
        cadenaSql,
        Path.Combine(AppContext.BaseDirectory, "database"),
        app.Services.GetRequiredService<ILoggerFactory>().CreateLogger<InicializadorBaseDatos>());
    await inicializador.EjecutarAsync();
}

app.UseForwardedHeaders();
app.UseAuthentication();
app.UseAuthorization();

// Después de cualquier cambio (POST, PUT, DELETE en /api), y ANTES de que salga la respuesta, se aplican en Redis los
// cambios de permisos que la operación dejó en rbac.cambio_pendiente. Así, cuando el portal recibe la confirmación,
// las aplicaciones satélite ya no pueden recibir los permisos anteriores desde la caché (CP-41, RD-04).
// Si Redis no responde en 1 s, la respuesta sale igual y el proceso de fondo lo reintenta.
app.Use(async (contexto, siguiente) =>
{
    var metodo = contexto.Request.Method;
    if (!HttpMethods.IsGet(metodo) && !HttpMethods.IsHead(metodo) && !HttpMethods.IsOptions(metodo)
        && contexto.Request.Path.StartsWithSegments("/api"))
    {
        contexto.Response.OnStarting(async () =>
        {
            if (contexto.Response.StatusCode >= 400)
                return;
            try
            {
                await contexto.RequestServices.GetRequiredService<ServicioCambiosPendientes>()
                    .AplicarAsync(CancellationToken.None)
                    .WaitAsync(TimeSpan.FromSeconds(1));
            }
            catch (Exception ex)
            {
                contexto.RequestServices.GetRequiredService<ILogger<ServicioCambiosPendientes>>()
                    .LogWarning(ex, "Los cambios de permisos quedan pendientes para el proceso de fondo.");
            }
        });
    }
    await siguiente(contexto);
});

app.UseFastEndpoints();

app.Run();

// Permite que las pruebas armen la API (tests/Msc.Rbac.Api.Tests, T-24).
public partial class Program;

using FastEndpoints;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
using StackExchange.Redis;
using Microsoft.AspNetCore.Authentication.Cookies;
using Msc.Rbac.Infrastructure.Acceso; 
using Msc.Rbac.Infrastructure.Perfiles;
using Msc.Rbac.Infrastructure.Solicitudes; 

var builder = WebApplication.CreateBuilder(args);

// Cadenas de conexión: la contraseña NO está en el repositorio (SEC-04).
// En desarrollo se define con: dotnet user-secrets set "ConnectionStrings:Sql" "..."
var cadenaSql = builder.Configuration.GetConnectionString("Sql")
    ?? throw new InvalidOperationException("Falta ConnectionStrings:Sql (ver docs/DESARROLLO.md).");
var cadenaRedis = builder.Configuration.GetConnectionString("Redis") ?? "localhost:6379";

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

builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
    .AddCookie(o =>
    {
        o.Cookie.Name = "msc_sesion";
        o.Cookie.HttpOnly = true; // NO permitir acceso desde JS 
        o.Cookie.SecurePolicy = CookieSecurePolicy.Always; // Solo HTTPS
        o.Cookie.SameSite = SameSiteMode.Strict; // No enviar la cookie a otros sitios
        o.ExpireTimeSpan = TimeSpan.FromMinutes(30); // La cookie expira en 30 minutos
        o.SlidingExpiration = true; // Si el usuario está activo, la cookie se renueva
        o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; }; // No redirigir a /login, solo devolver 401
        o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; }; // No redirigir a /acceso-denegado, solo devolver 403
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

app.UseAuthentication();
app.UseAuthorization();
app.UseFastEndpoints();

app.Run();

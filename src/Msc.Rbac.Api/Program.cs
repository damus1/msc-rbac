using FastEndpoints;
using Microsoft.Data.SqlClient;
using Msc.Rbac.Infrastructure.Datos;
using StackExchange.Redis;

var builder = WebApplication.CreateBuilder(args);

// Cadenas de conexión: la contraseña NO está en el repositorio (SEC-04).
// En desarrollo se define con: dotnet user-secrets set "ConnectionStrings:Sql" "..."
var cadenaSql = builder.Configuration.GetConnectionString("Sql")
    ?? throw new InvalidOperationException("Falta ConnectionStrings:Sql (ver docs/DESARROLLO.md).");
var cadenaRedis = builder.Configuration.GetConnectionString("Redis") ?? "localhost:6379";

builder.Services.AddSingleton<IConnectionMultiplexer>(_ =>
    ConnectionMultiplexer.Connect($"{cadenaRedis},abortConnect=false"));
builder.Services.AddSingleton(new FabricaConexiones(
    new SqlConnectionStringBuilder(cadenaSql) { InitialCatalog = "SecurityNetDemo" }.ConnectionString));

builder.Services.AddAuthentication();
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

/// <summary>Entrega conexiones a la base SecurityNetDemo.</summary>
public sealed class FabricaConexiones(string cadena)
{
    public SqlConnection Crear() => new(cadena);
}

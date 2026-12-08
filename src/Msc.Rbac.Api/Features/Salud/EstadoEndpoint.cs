using FastEndpoints;
using Microsoft.Data.SqlClient;
using StackExchange.Redis;
using Msc.Rbac.Infrastructure.Datos;

namespace Msc.Rbac.Api.Features.Salud;

public sealed record EstadoResponse(string Sql, string Redis, DateTime HoraServidorUtc);

/// <summary>GET /api/salud: confirma que la API llega a SQL Server y a Redis (sirve para el manual de despliegue).</summary>
public sealed class EstadoEndpoint(FabricaConexiones conexiones, IConnectionMultiplexer redis) : EndpointWithoutRequest<EstadoResponse>
{
    public override void Configure()
    {
        Get("/api/salud");
        AllowAnonymous();
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        string estadoSql;
        try
        {
            await using var cn = conexiones.Crear();
            await cn.OpenAsync(ct);
            await using var cmd = new SqlCommand(
                "SELECT 1", cn);
            await cmd.ExecuteScalarAsync(ct);
            estadoSql = "OK";
        }
        catch (Exception)
        {
            estadoSql = "SIN CONEXIÓN"; // sin detalles internos (SEC-06)
        }

        string estadoRedis;
        try
        {
            await redis.GetDatabase().PingAsync();
            estadoRedis = "OK";
        }
        catch (Exception)
        {
            estadoRedis = "SIN CONEXIÓN";
        }

        await Send.OkAsync(new EstadoResponse(estadoSql, estadoRedis, DateTime.UtcNow), ct);
    }
}

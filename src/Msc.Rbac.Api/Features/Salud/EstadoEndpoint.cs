using FastEndpoints;
using Microsoft.Data.SqlClient;
using StackExchange.Redis;

namespace Msc.Rbac.Api.Features.Salud;

public sealed record EstadoResponse(string Sql, string Redis, int Colaboradores, int PermisosEfectivos, DateTime HoraServidorUtc);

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
        int colaboradores = 0, permisos = 0;
        try
        {
            await using var cn = conexiones.Crear();
            await cn.OpenAsync(ct);
            await using var cmd = new SqlCommand(
                "SELECT (SELECT COUNT(*) FROM rbac.colaborador), (SELECT COUNT(*) FROM rbac.permiso_efectivo)", cn);
            await using var lector = await cmd.ExecuteReaderAsync(ct);
            await lector.ReadAsync(ct);
            colaboradores = lector.GetInt32(0);
            permisos = lector.GetInt32(1);
            estadoSql = "OK";
        }
        catch (Exception)
        {
            estadoSql = "SIN CONEXIÓN"; // sin detalles internos (SEC-05)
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

        await Send.OkAsync(new EstadoResponse(estadoSql, estadoRedis, colaboradores, permisos, DateTime.UtcNow), ct);
    }
}

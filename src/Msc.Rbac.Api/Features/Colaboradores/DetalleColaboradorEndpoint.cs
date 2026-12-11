using FastEndpoints;
using Msc.Rbac.Infrastructure.Colaboradores;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;
using Msc.Rbac.Infrastructure.Excepciones;
namespace Msc.Rbac.Api.Features.Colaboradores;

/// <summary>GET /api/colaboradores/{usuario}: perfiles, permisos efectivos y marca del colaborador (HU07).</summary>
public sealed class DetalleColaboradorEndpoint(RepositorioColaboradores repositorio, RepositorioExcepciones excepciones)
    : EndpointWithoutRequest<ColaboradorDetalle>
{
    public override void Configure()
    {
        Get("/api/colaboradores/{usuario}");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var usuario = (Route<string>("usuario") ?? "").Trim().ToLowerInvariant();
        var colaborador = await repositorio.DetalleAsync(usuario, ct);
        if (colaborador is null)
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-01", "No encontramos ese colaborador."), statusCode: 404));
            return;
        }
        var suyas = await excepciones.ListarAsync("TODAS", colaborador.Usuario, ct);           // ← después
        await Send.OkAsync(colaborador with { Excepciones = [.. suyas] }, ct);
    }
}
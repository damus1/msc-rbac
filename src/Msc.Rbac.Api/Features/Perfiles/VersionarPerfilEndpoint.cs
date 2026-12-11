using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Perfiles;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Perfiles;

public sealed record PermisoElegido(int IdSistema, int IdPerfilLegado);

public sealed record CambioDePerfilRequest(
    List<PermisoElegido>? Permisos, string? AplicarA, List<string>? Usuarios, string? Motivo, string? Marca);

/// <summary>POST /api/perfiles/{id}/versiones: guarda una versión nueva y la aplica a todos o a algunos (HU03).</summary>
public sealed class VersionarPerfilEndpoint(RepositorioPerfiles repositorio)
    : Endpoint<CambioDePerfilRequest, PerfilDetalle>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public override void Configure()
    {
        Post("/api/perfiles/{id}/versiones");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CambioDePerfilRequest req, CancellationToken ct)
    {
        var idPerfil = Route<int>("id");
        var aTodos = req.AplicarA == "TODOS";
        var usuarios = (req.Usuarios ?? []).Select(u => u.Trim().ToLowerInvariant()).Where(u => u != "").ToList();

        // ERR-03: faltan permisos, motivo, o usuarios cuando se aplica solo a algunos
        if (req.Permisos is not { Count: > 0 } || string.IsNullOrWhiteSpace(req.Motivo)
            || req.AplicarA is not ("TODOS" or "ALGUNOS") || (!aTodos && usuarios.Count == 0))
        {
            await Error("ERR-03", "Complete los campos obligatorios marcados.", 400);
            return;
        }

        byte[] marca;
        try { marca = Convert.FromBase64String(req.Marca ?? ""); }
        catch (FormatException) { marca = []; }

        var resultado = await repositorio.VersionarAsync(
            idPerfil,
            JsonSerializer.Serialize(req.Permisos, Json),
            aTodos,
            JsonSerializer.Serialize(usuarios, Json),
            req.Motivo.Trim(),
            marca,
            User.FindFirstValue(ClaimTypes.Name)!,
            ct);

        switch (resultado)
        {
            case ResultadoVersion.NoVigente:
                await Error("ERR-06", "El elemento no está vigente.", 400);
                return;
            case ResultadoVersion.Conflicto:
                await Error("ERR-05", "Otro administrador modificó este registro. Recargue antes de continuar.", 409);
                return;
            case ResultadoVersion.PermisoInvalido:
                await Error("ERR-03", "Complete los campos obligatorios marcados.", 400);
                return;
        }

        await Send.OkAsync((await repositorio.DetalleAsync(idPerfil, ct))!, ct);
    }

    private Task Error(string codigo, string mensaje, int estado) =>
        Send.ResultAsync(Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado));
}
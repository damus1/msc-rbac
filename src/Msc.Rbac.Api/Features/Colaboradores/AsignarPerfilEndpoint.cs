using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Colaboradores;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Colaboradores;

public sealed record AsignarPerfilRequest(int IdPerfil, string? Marca);

/// <summary>Traduce el resultado de asignar o quitar a la respuesta del contrato (la usan los dos endpoints).</summary>
internal static class RespuestasColaborador
{
    public static IResult? Error(ResultadoCambio r) => r switch
    {
        ResultadoCambio.NoExiste => Json("ERR-01", "No encontramos ese colaborador.", 404),
        ResultadoCambio.Desactivado => Json("ERR-02", "El colaborador está desactivado.", 400),
        ResultadoCambio.Conflicto => Json("ERR-05", "Otro administrador modificó este registro. Recargue antes de continuar.", 409),
        ResultadoCambio.PerfilInvalido => Json("ERR-06", "El perfil no está vigente o el colaborador ya lo tiene.", 400),
        _ => null
    };

    public static byte[] Marca(string? texto)
    {
        try { return Convert.FromBase64String(texto ?? ""); }
        catch (FormatException) { return []; }
    }

    private static IResult Json(string codigo, string mensaje, int estado) =>
        Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado);
}

/// <summary>POST /api/colaboradores/{usuario}/perfiles: asigna un perfil en su versión actual (HU07).</summary>
public sealed class AsignarPerfilEndpoint(RepositorioColaboradores repositorio) : Endpoint<AsignarPerfilRequest>
{
    public override void Configure()
    {
        Post("/api/colaboradores/{usuario}/perfiles");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(AsignarPerfilRequest req, CancellationToken ct)
    {
        var usuario = (Route<string>("usuario") ?? "").Trim().ToLowerInvariant();
        var resultado = await repositorio.AsignarPerfilAsync(
            usuario, req.IdPerfil, RespuestasColaborador.Marca(req.Marca), User.FindFirstValue(ClaimTypes.Name)!, ct);

        var error = RespuestasColaborador.Error(resultado);
        if (error is not null)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.NoContentAsync(ct);
    }
}
using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Colaboradores;

namespace Msc.Rbac.Api.Features.Colaboradores;

/// <summary>DELETE /api/colaboradores/{usuario}/perfiles/{idPerfil}?marca=...: quita un perfil (HU07).</summary>
public sealed class QuitarPerfilEndpoint(RepositorioColaboradores repositorio) : EndpointWithoutRequest
{
    public override void Configure()
    {
        Delete("/api/colaboradores/{usuario}/perfiles/{idPerfil}");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var usuario = (Route<string>("usuario") ?? "").Trim().ToLowerInvariant();
        var marca = RespuestasColaborador.Marca(Query<string>("marca", isRequired: false));

        var resultado = await repositorio.QuitarPerfilAsync(
            usuario, Route<int>("idPerfil"), marca, User.FindFirstValue(ClaimTypes.Name)!, ct);

        var error = RespuestasColaborador.Error(resultado);
        if (error is not null)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.NoContentAsync(ct);
    }
}
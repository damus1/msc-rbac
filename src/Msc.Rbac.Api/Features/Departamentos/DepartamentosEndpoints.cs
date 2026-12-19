using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Departamentos;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Departamentos;

public sealed record NombreDepartamentoRequest(string? Nombre);

public sealed record EstadoDepartamentoRequest(bool? Activo, string? Motivo);

/// <summary>Respuestas comunes del catálogo de departamentos (HU06).</summary>
internal static class RespuestasDepartamento
{
    public static IResult Error(string codigo, string mensaje, int estado) =>
        Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado);

    public static IResult? DeResultado(ResultadoDepartamento r) => r switch
    {
        ResultadoDepartamento.NoExiste => Error("ERR-06", "El departamento no existe.", 404),
        ResultadoDepartamento.NombreRepetido => Error("ERR-06", "Ya existe un departamento con ese nombre.", 409),
        ResultadoDepartamento.TienePerfiles => Error("ERR-06",
            "El departamento tiene perfiles vigentes. Desactive o mueva esos perfiles antes de desactivarlo.", 409),
        _ => null,
    };

    /// <summary>El nombre limpio, o null si falta o es demasiado largo (ERR-03).</summary>
    public static string? Nombre(string? nombre)
    {
        var limpio = string.Join(' ', (nombre ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries));
        return limpio.Length is > 0 and <= RepositorioDepartamentos.LargoMaximoNombre ? limpio : null;
    }
}

/// <summary>GET /api/departamentos: el catálogo, con cuántos perfiles vigentes tiene cada uno (HU06).</summary>
public sealed class ListarDepartamentosEndpoint(RepositorioDepartamentos repositorio)
    : EndpointWithoutRequest<List<Departamento>>
{
    public override void Configure()
    {
        Get("/api/departamentos");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct) =>
        await Send.OkAsync(await repositorio.ListarAsync(ct), ct);
}

/// <summary>POST /api/departamentos: crea un departamento. El nombre es único (HU06).</summary>
public sealed class CrearDepartamentoEndpoint(RepositorioDepartamentos repositorio)
    : Endpoint<NombreDepartamentoRequest>
{
    public override void Configure()
    {
        Post("/api/departamentos");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(NombreDepartamentoRequest req, CancellationToken ct)
    {
        var nombre = RespuestasDepartamento.Nombre(req.Nombre);
        if (nombre is null)
        {
            await Send.ResultAsync(RespuestasDepartamento.Error("ERR-03",
                $"Escriba el nombre del departamento (hasta {RepositorioDepartamentos.LargoMaximoNombre} caracteres).", 400));
            return;
        }

        var (resultado, id) = await repositorio.CrearAsync(nombre, User.FindFirstValue(ClaimTypes.Name)!, ct);
        if (RespuestasDepartamento.DeResultado(resultado) is { } error)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.ResultAsync(Results.Json(new Departamento(id, nombre, true, 0), statusCode: 201));
    }
}

/// <summary>POST /api/departamentos/{id}/nombre: le cambia el nombre (HU06).</summary>
public sealed class RenombrarDepartamentoEndpoint(RepositorioDepartamentos repositorio)
    : Endpoint<NombreDepartamentoRequest>
{
    public override void Configure()
    {
        Post("/api/departamentos/{id}/nombre");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(NombreDepartamentoRequest req, CancellationToken ct)
    {
        var nombre = RespuestasDepartamento.Nombre(req.Nombre);
        if (nombre is null)
        {
            await Send.ResultAsync(RespuestasDepartamento.Error("ERR-03",
                $"Escriba el nombre del departamento (hasta {RepositorioDepartamentos.LargoMaximoNombre} caracteres).", 400));
            return;
        }

        var resultado = await repositorio.RenombrarAsync(Route<int>("id"), nombre, User.FindFirstValue(ClaimTypes.Name)!, ct);
        if (RespuestasDepartamento.DeResultado(resultado) is { } error)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.NoContentAsync(ct);
    }
}

/// <summary>
/// POST /api/departamentos/{id}/estado: lo activa o lo desactiva. Nunca se borra (RI-08), y no se desactiva
/// mientras tenga perfiles vigentes (informe EVA 2, sección 6).
/// </summary>
public sealed class EstadoDepartamentoEndpoint(RepositorioDepartamentos repositorio)
    : Endpoint<EstadoDepartamentoRequest>
{
    public override void Configure()
    {
        Post("/api/departamentos/{id}/estado");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(EstadoDepartamentoRequest req, CancellationToken ct)
    {
        var motivo = req.Motivo?.Trim();
        if (req.Activo is null || (req.Activo == false && string.IsNullOrEmpty(motivo)) || motivo is { Length: > 500 })
        {
            await Send.ResultAsync(RespuestasDepartamento.Error("ERR-03", "Complete los campos obligatorios marcados.", 400));
            return;
        }

        var resultado = await repositorio.CambiarEstadoAsync(
            Route<int>("id"), req.Activo.Value, string.IsNullOrEmpty(motivo) ? null : motivo,
            User.FindFirstValue(ClaimTypes.Name)!, ct);
        if (RespuestasDepartamento.DeResultado(resultado) is { } error)
        {
            await Send.ResultAsync(error);
            return;
        }
        await Send.NoContentAsync(ct);
    }
}

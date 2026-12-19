using System.Security.Claims;
using System.Text.Json;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Perfiles;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Perfiles;

public sealed record NuevoPerfilRequest(string? Nombre, int? IdDepartamento, List<PermisoElegido>? Permisos, string? Motivo);

public sealed record EstadoPerfilRequest(bool? Activo, string? Motivo, string? Marca);

/// <summary>
/// POST /api/perfiles: crea un perfil (cargo) con su plantilla de permisos, en la versión 1 (HU07, RF-01).
/// Nombre único dentro del departamento, departamento activo, al menos un permiso y el motivo.
/// </summary>
public sealed class CrearPerfilEndpoint(RepositorioPerfiles repositorio) : Endpoint<NuevoPerfilRequest, PerfilDetalle>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public override void Configure()
    {
        Post("/api/perfiles");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(NuevoPerfilRequest req, CancellationToken ct)
    {
        var nombre = string.Join(' ', (req.Nombre ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries));
        var motivo = req.Motivo?.Trim() ?? "";
        if (nombre.Length is 0 or > RepositorioPerfiles.LargoMaximoNombre || req.IdDepartamento is null
            || req.Permisos is not { Count: > 0 } || motivo.Length is 0 or > 500)
        {
            await Error("ERR-03", "Complete los campos obligatorios marcados: nombre, departamento, al menos un permiso y el motivo.", 400);
            return;
        }

        var (resultado, id) = await repositorio.CrearAsync(
            nombre, req.IdDepartamento.Value, JsonSerializer.Serialize(req.Permisos, Json), motivo,
            User.FindFirstValue(ClaimTypes.Name)!, ct);

        switch (resultado)
        {
            case ResultadoCreacion.DepartamentoNoVigente:
                await Error("ERR-06", "El departamento no existe o está desactivado.", 400);
                return;
            case ResultadoCreacion.NombreRepetido:
                await Error("ERR-06", "Ya existe un perfil con ese nombre en el departamento.", 409);
                return;
            case ResultadoCreacion.PermisoInvalido:
                await Error("ERR-03", "Uno de los permisos elegidos no existe en el catálogo.", 400);
                return;
        }

        await Send.ResultAsync(Results.Json((await repositorio.DetalleAsync(id, ct))!, Json, statusCode: 201));
    }

    private Task Error(string codigo, string mensaje, int estado) =>
        Send.ResultAsync(Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado));
}

/// <summary>
/// POST /api/perfiles/{id}/estado: activa o desactiva un perfil (HU07). Nunca se borra (RI-08), y no se desactiva
/// mientras alguien lo tenga asignado (CP-27). Desactivar exige motivo; la marca evita pisar a otro administrador.
/// </summary>
public sealed class EstadoPerfilEndpoint(RepositorioPerfiles repositorio) : Endpoint<EstadoPerfilRequest, PerfilDetalle>
{
    public override void Configure()
    {
        Post("/api/perfiles/{id}/estado");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(EstadoPerfilRequest req, CancellationToken ct)
    {
        var idPerfil = Route<int>("id");
        var motivo = req.Motivo?.Trim();
        if (req.Activo is null || (req.Activo == false && string.IsNullOrEmpty(motivo)) || motivo is { Length: > 500 })
        {
            await Error("ERR-03", "Complete los campos obligatorios marcados.", 400);
            return;
        }

        byte[] marca;
        try { marca = Convert.FromBase64String(req.Marca ?? ""); }
        catch (FormatException) { marca = []; }

        var resultado = await repositorio.CambiarEstadoAsync(
            idPerfil, req.Activo.Value, string.IsNullOrEmpty(motivo) ? null : motivo, marca,
            User.FindFirstValue(ClaimTypes.Name)!, ct);

        switch (resultado)
        {
            case ResultadoEstadoPerfil.NoExiste:
                await Error("ERR-06", "El perfil no existe.", 404);
                return;
            case ResultadoEstadoPerfil.TieneAsignados:
                await Error("ERR-06",
                    "El perfil tiene colaboradores asignados. Quíteselo o asígneles otro perfil antes de desactivarlo.", 409);
                return;
            case ResultadoEstadoPerfil.DepartamentoNoVigente:
                await Error("ERR-06", "El departamento del perfil está desactivado. Actívelo primero.", 400);
                return;
            case ResultadoEstadoPerfil.Conflicto:
                await Error("ERR-05", "Otro administrador modificó este registro. Recargue antes de continuar.", 409);
                return;
        }

        await Send.OkAsync((await repositorio.DetalleAsync(idPerfil, ct))!, ct);
    }

    private Task Error(string codigo, string mensaje, int estado) =>
        Send.ResultAsync(Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado));
}

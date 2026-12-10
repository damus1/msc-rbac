using FastEndpoints;
using Msc.Rbac.Infrastructure.Solicitudes;

namespace Msc.Rbac.Api.Feature.Solicitudes;

///<summary> GET /api/solicitudes-acceso?estado=PENDIENTE: El admin TI ve las solicitudes por resolver (HU16)</summary>
public sealed class ListarSolictudesEndpoint(RepositorioSolicitudes repositorio)
    : EndpointWithoutRequest<List<SolicitudPendiente>>
{
    public override void Configure()
    {
        Get("/api/solicitudes-acceso");
        Roles("ADMINISTRADOR_TI"); //solo el admin puede ver la lista
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        await Send.OkAsync(await repositorio.ListarPendientesAsync(ct), ct);
    }
}
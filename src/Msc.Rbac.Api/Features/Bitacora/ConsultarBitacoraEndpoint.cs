using System.Globalization;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Bitacora;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Bitacora;

/// <summary>
/// GET /api/bitacora?usuario=&amp;tipo=&amp;desde=2026-12-01&amp;hasta=2026-12-31&amp;ticket=&amp;pagina=1&amp;tamano=50 (T-24).
/// Solo lectura: la bitácora es una tabla ledger que no admite cambios (RI-06).
/// </summary>
public sealed class ConsultarBitacoraEndpoint(RepositorioBitacora repositorio)
    : EndpointWithoutRequest<PaginaBitacora>
{
    public const int TamanoMaximo = 100;

    public override void Configure()
    {
        Get("/api/bitacora");
        Roles("ADMINISTRADOR_TI");
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        static string? Texto(string? valor) => string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();

        if (!LeerFecha("desde", out var desde) || !LeerFecha("hasta", out var hasta))
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-03", "Las fechas deben tener el formato AAAA-MM-DD."), statusCode: 400));
            return;
        }
        if (desde is not null && hasta is not null && hasta < desde)
        {
            await Send.ResultAsync(Results.Json(
                new ErrorResponse("ERR-03", "La fecha hasta no puede ser anterior a la fecha desde."), statusCode: 400));
            return;
        }

        var pagina = Math.Max(1, Query<int?>("pagina", isRequired: false) ?? 1);
        var tamano = Math.Clamp(Query<int?>("tamano", isRequired: false) ?? 50, 1, TamanoMaximo);

        var filtro = new FiltroBitacora(
            Texto(Query<string>("usuario", isRequired: false))?.ToLowerInvariant(),
            Texto(Query<string>("tipo", isRequired: false))?.ToUpperInvariant(),
            desde, hasta,
            Texto(Query<string>("ticket", isRequired: false)),
            pagina, tamano);

        await Send.OkAsync(await repositorio.ConsultarAsync(filtro, ct), ct);
    }

    private bool LeerFecha(string nombre, out DateOnly? fecha)
    {
        fecha = null;
        var texto = Query<string>(nombre, isRequired: false);
        if (string.IsNullOrWhiteSpace(texto))
            return true;
        if (!DateOnly.TryParseExact(texto.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var valor))
            return false;
        fecha = valor;
        return true;
    }
}

using System.Globalization;
using System.Security.Claims;
using FastEndpoints;
using Msc.Rbac.Infrastructure.Excepciones;
using ErrorResponse = Msc.Rbac.Api.Features.Acceso.ErrorResponse;

namespace Msc.Rbac.Api.Features.Excepciones;

/// <summary>POST /api/excepciones (multipart): pide una concesión o un retiro temporal con respaldo (T-19).</summary>
public sealed class SolicitarExcepcionEndpoint(RepositorioExcepciones repositorio) : EndpointWithoutRequest
{
    public override void Configure()
    {
        Post("/api/excepciones");
        Roles("ADMINISTRADOR_TI");
        AllowFileUploads();
    }

    public override async Task HandleAsync(CancellationToken ct)
    {
        var form = await HttpContext.Request.ReadFormAsync(ct);
        string Campo(string nombre) => form[nombre].ToString().Trim();

        // 1. Campos obligatorios (ERR-03)
        var usuario = Campo("usuario").ToLowerInvariant();
        var tipo = Campo("tipo") switch { "CONCESION" => "C", "RETIRO" => "R", _ => "" };
        var motivo = Campo("motivo");
        var ticket = Campo("ticket");
        if (usuario == "" || tipo == "" || motivo == "" || ticket == "" || motivo.Length > 500 || ticket.Length > 30
            || !int.TryParse(Campo("idSistema"), out var idSistema)
            || !int.TryParse(Campo("idPerfilLegado"), out var idPerfil)
            || !DateOnly.TryParseExact(Campo("termina"), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var termina))
        {
            await Error("ERR-03", "Complete los campos obligatorios marcados.", 400);
            return;
        }

        // 2. Plazo: después de hoy y como máximo 180 días (ERR-11)
        var hoy = DateOnly.FromDateTime(DateTime.UtcNow);
        if (termina <= hoy || termina > hoy.AddDays(180))
        {
            await Error("ERR-11", "La fecha de término debe estar dentro de 180 días.", 400);
            return;
        }

        // 3. Adjuntos: máximo 5, de 5 MB, formato permitido y firma correcta (ERR-10)
        var archivos = form.Files.GetFiles("adjuntos");
        if (archivos.Count > ValidadorAdjuntos.MaximoArchivos)
        {
            await Error("ERR-10", "Puede adjuntar como máximo 5 archivos.", 400);
            return;
        }

        var adjuntos = new List<Adjunto>();
        foreach (var archivo in archivos)
        {
            var nombre = Path.GetFileName(archivo.FileName);
            if (archivo.Length > ValidadorAdjuntos.MaximoBytes)
            {
                await Error("ERR-10", $"El archivo {nombre} supera el tamaño o el formato permitido.", 400);
                return;
            }

            using var memoria = new MemoryStream();
            await archivo.CopyToAsync(memoria, ct);
            var contenido = memoria.ToArray();

            var tipoContenido = ValidadorAdjuntos.TipoSiEsValido(nombre, contenido);
            if (tipoContenido is null)
            {
                await Error("ERR-10", $"El archivo {nombre} supera el tamaño o el formato permitido.", 400);
                return;
            }
            adjuntos.Add(new Adjunto(nombre.Length > 200 ? nombre[..200] : nombre, tipoContenido, contenido));
        }

        // 4. Guardar
        var resultado = await repositorio.SolicitarAsync(new NuevaExcepcion(
            usuario, tipo, idSistema, idPerfil, termina, motivo, ticket,
            int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!), User.FindFirstValue(ClaimTypes.Name)!,
            adjuntos), ct);

        switch (resultado)
        {
            case ResultadoExcepcion.NoExiste:
                await Error("ERR-01", "No encontramos ese colaborador.", 404);
                return;
            case ResultadoExcepcion.Desactivado:
                await Error("ERR-02", "El colaborador está desactivado.", 400);
                return;
            case ResultadoExcepcion.PermisoInvalido:
                await Error("ERR-06", "El elemento no está vigente.", 400);
                return;
            case ResultadoExcepcion.FechaInvalida:
                await Error("ERR-11", "La fecha de término debe estar dentro de 180 días.", 400);
                return;
        }

        await Send.NoContentAsync(ct);
    }

    private Task Error(string codigo, string mensaje, int estado) =>
        Send.ResultAsync(Results.Json(new ErrorResponse(codigo, mensaje), statusCode: estado));
}
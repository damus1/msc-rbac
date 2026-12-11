namespace Msc.Rbac.Infrastructure.Excepciones;

/// <summary>Un archivo de respaldo ya leído y validado.</summary>
public sealed record Adjunto(string Nombre, string TipoContenido, byte[] Contenido);

/// <summary>
/// Revisa los adjuntos de una excepción (ERR-10): máximo 5 archivos de 5 MB, solo los formatos acordados
/// con el profesor, y que el contenido (la firma de los primeros bytes) coincida con la extensión.
/// </summary>
public static class ValidadorAdjuntos
{
    public const int MaximoArchivos = 5;
    public const int MaximoBytes = 5 * 1024 * 1024;

    private static readonly byte[] Pdf = "%PDF"u8.ToArray();
    private static readonly byte[] Png = [0x89, 0x50, 0x4E, 0x47];
    private static readonly byte[] Jpeg = [0xFF, 0xD8, 0xFF];
    private static readonly byte[] Ole = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]; // .msg y .doc
    private static readonly byte[] Zip = [0x50, 0x4B, 0x03, 0x04];                           // .docx

    // Extensión → (tipo de contenido que se guarda en la base, firma esperada)
    private static readonly Dictionary<string, (string Tipo, byte[] Firma)> Formatos = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = ("application/pdf", Pdf),
        [".png"] = ("image/png", Png),
        [".jpg"] = ("image/jpeg", Jpeg),
        [".jpeg"] = ("image/jpeg", Jpeg),
        [".msg"] = ("application/vnd.ms-outlook", Ole),
        [".doc"] = ("application/msword", Ole),
        [".docx"] = ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", Zip),
    };

    /// <summary>Devuelve el tipo de contenido si el archivo es válido, o null si no lo es (ERR-10).</summary>
    public static string? TipoSiEsValido(string nombre, byte[] contenido)
    {
        if (contenido.Length == 0 || contenido.Length > MaximoBytes)
            return null;
        if (!Formatos.TryGetValue(Path.GetExtension(nombre), out var formato))
            return null;
        return contenido.AsSpan().StartsWith(formato.Firma) ? formato.Tipo : null;
    }
}
using Msc.Rbac.Infrastructure.Excepciones;
namespace Msc.Rbac.Infrastructure.Tests;

public class ValidadorAdjuntosTests
{
    private static byte[] Con(params byte[] inicio) => [.. inicio, .. new byte[20]];

    [Theory]
    [InlineData("respaldo.pdf", new byte[] { 0x25, 0x50, 0x44, 0x46 }, "application/pdf")]
    [InlineData("pantallazo.png", new byte[] { 0x89, 0x50, 0x4E, 0x47 }, "image/png")]
    [InlineData("foto.JPG", new byte[] { 0xFF, 0xD8, 0xFF }, "image/jpeg")]
    [InlineData("correo.msg", new byte[] { 0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1 }, "application/vnd.ms-outlook")]
    [InlineData("carta.docx", new byte[] { 0x50, 0x4B, 0x03, 0x04 }, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")]
    public void Acepta_los_formatos_acordados_con_su_firma(string nombre, byte[] firma, string tipoEsperado)
    {
        Assert.Equal(tipoEsperado, ValidadorAdjuntos.TipoSiEsValido(nombre, Con(firma)));
    }

    [Fact]
    public void Rechaza_un_archivo_con_extension_de_pdf_pero_otro_contenido()
    {
        Assert.Null(ValidadorAdjuntos.TipoSiEsValido("falso.pdf", "esto no es un pdf"u8.ToArray()));
    }

    [Fact]
    public void Rechaza_un_ejecutable_renombrado()
    {
        Assert.Null(ValidadorAdjuntos.TipoSiEsValido("factura.pdf", Con(0x4D, 0x5A))); // "MZ": firma de un .exe
    }

    [Fact]
    public void Rechaza_extensiones_no_permitidas()
    {
        Assert.Null(ValidadorAdjuntos.TipoSiEsValido("correo.eml", Con(0x25, 0x50, 0x44, 0x46)));
    }

    [Fact]
    public void Rechaza_archivos_vacios_o_de_mas_de_5_MB()
    {
        Assert.Null(ValidadorAdjuntos.TipoSiEsValido("vacio.pdf", []));
        var grande = new byte[ValidadorAdjuntos.MaximoBytes + 1];
        "%PDF"u8.CopyTo(grande);
        Assert.Null(ValidadorAdjuntos.TipoSiEsValido("grande.pdf", grande));
    }
}

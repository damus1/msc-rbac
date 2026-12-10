using Msc.Rbac.Infrastructure.Enlaces;

namespace Msc.Rbac.Infrastructure.Tests;

/// <summary>Reglas de una contraseña nueva al activar o restablecer (ERR-16, CP-33).</summary>
public sealed class PoliticaContrasenaTests
{
    [Theory]
    [InlineData("Puerto.Seguro.2026", true)]
    [InlineData("grua-azul-muelle-7", true)]
    [InlineData("Corta.2026", false)]            // menos de 12 caracteres
    [InlineData("123456789012345", false)]       // solo números
    [InlineData("nuevo01.Puerto2026", false)]    // contiene el usuario
    [InlineData("NUEVO01-puerto-2026", false)]   // contiene el usuario, aunque cambien mayúsculas
    [InlineData("aaaaaaaaaaaaaa", false)]        // un mismo carácter repetido
    [InlineData("password1234", false)]          // de las más usadas
    [InlineData("", false)]
    public void Valida_la_contrasena_nueva(string contrasena, bool esValida)
    {
        Assert.Equal(esValida, PoliticaContrasena.EsValida(contrasena, "nuevo01"));
    }

    [Fact]
    public void Rechaza_contrasenas_de_mas_de_128_caracteres()
    {
        Assert.False(PoliticaContrasena.EsValida(new string('x', 60) + "Puerto.2026" + new string('y', 60), "nuevo01"));
    }
}

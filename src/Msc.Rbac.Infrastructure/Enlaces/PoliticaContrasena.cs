namespace Msc.Rbac.Infrastructure.Enlaces;

/// <summary>
/// Reglas de una contraseña nueva (ERR-16), las mismas que muestra el portal:
/// al menos 12 caracteres, sin el nombre de usuario, no solo números, no un mismo carácter repetido
/// y no una de las contraseñas más usadas.
/// </summary>
public static class PoliticaContrasena
{
    public const int Minimo = 12;
    public const int Maximo = 128;

    public const string Mensaje = "La contraseña es débil: use al menos 12 caracteres, sin su usuario y no solo números.";

    private static readonly HashSet<string> Comunes = new(StringComparer.OrdinalIgnoreCase)
    {
        "123456789012", "1234567890123", "contraseña123", "contrasena123", "password1234", "password12345",
        "qwertyuiop12", "qwertyuiopas", "abcdefghijkl", "abc123456789", "iloveyou1234", "bienvenido123",
        "bienvenido2026", "msc123456789", "mscchile2026", "chile12345678", "administrador", "administrador1",
    };

    /// <summary>true si la contraseña cumple. Con 'usuario' revisa que no lo contenga.</summary>
    public static bool EsValida(string? contrasena, string usuario)
    {
        if (string.IsNullOrEmpty(contrasena) || contrasena.Length < Minimo || contrasena.Length > Maximo)
            return false;
        if (!string.IsNullOrWhiteSpace(usuario) && contrasena.Contains(usuario.Trim(), StringComparison.OrdinalIgnoreCase))
            return false;
        if (contrasena.All(char.IsDigit))
            return false;
        if (contrasena.Distinct().Count() < 4)
            return false;
        return !Comunes.Contains(contrasena);
    }
}

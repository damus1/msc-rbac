using Microsoft.Data.SqlClient;
namespace Msc.Rbac.Infrastructure.Datos;
/// <summary>Entrega conexiones a la base SecurityNetDemo.</summary>
public sealed class FabricaConexiones(string cadena)
{
    public SqlConnection Crear() => new(cadena);
}
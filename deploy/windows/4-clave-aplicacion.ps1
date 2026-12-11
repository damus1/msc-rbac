# Guarda el hash de la clave de una aplicación satélite en rbac.aplicacion.clave_hash (T-22, CP-42).
# La clave en texto queda solo en el Linux; aquí llega solo su hash SHA-256, que imprime deploy/linux/clave-aplicacion.sh.
# Se ejecuta en la Windows 1 (donde está SQL Server), en PowerShell como administrador. Se puede repetir.
#
# Uso:  .\4-clave-aplicacion.ps1 -Sistema 10 -Hash <64 caracteres hexadecimales>
param(
  [Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f]{64}$')][string]$Hash,
  [int]$Sistema = 10
)
$ErrorActionPreference = 'Stop'

$bytes = New-Object byte[] 32
for ($i = 0; $i -lt 32; $i++) { $bytes[$i] = [Convert]::ToByte($Hash.Substring($i * 2, 2), 16) }

# Autenticación de Windows: el grupo Administradores es administrador de SQL Server (2-instalar-sql.ps1).
$conexion = New-Object System.Data.SqlClient.SqlConnection 'Server=localhost;Database=SecurityNetDemo;Integrated Security=True'
$conexion.Open()
try {
  $comando = $conexion.CreateCommand()
  $comando.CommandText = 'UPDATE rbac.aplicacion SET clave_hash = @hash WHERE dc_sistema = @sistema'
  $parametro = $comando.Parameters.Add('@hash', [System.Data.SqlDbType]::Binary, 32)
  $parametro.Value = $bytes
  [void]$comando.Parameters.AddWithValue('@sistema', $Sistema)
  $filas = $comando.ExecuteNonQuery()
  if ($filas -eq 0) { throw "No existe la aplicación $Sistema en rbac.aplicacion." }
  Write-Host "LISTO: clave registrada para la aplicación $Sistema. Las dos API la aceptan en a lo más 1 minuto." -ForegroundColor Green
}
finally {
  $conexion.Close()
}

# Guarda el hash de la contraseña de las cuentas de prueba del portal (rsalas, ctorres, lrojas, mgarcia, jperez).
# La contraseña queda solo en el Linux (/etc/msc-rbac/secretos.env, CLAVE_CUENTAS_PRUEBA); aquí llega solo su hash,
# que imprime deploy/linux/clave-cuentas-prueba.sh. Se ejecuta en la Windows 1, PowerShell como administrador.
# Se puede repetir. Cierra las sesiones abiertas de esas cuentas solo por vencimiento normal (30 minutos).
#
# Uso:  .\5-clave-cuentas-prueba.ps1 -Hash <hash en Base64 que imprimió el Linux>
param(
  [Parameter(Mandatory)][ValidatePattern('^AQAAAAIAAYagAAAAE[A-Za-z0-9+/]{65}==$')][string]$Hash
)
$ErrorActionPreference = 'Stop'

# Autenticación de Windows: el grupo Administradores es administrador de SQL Server (2-instalar-sql.ps1).
$conexion = New-Object System.Data.SqlClient.SqlConnection 'Server=localhost;Database=SecurityNetDemo;Integrated Security=True'
$conexion.Open()
try {
  $comando = $conexion.CreateCommand()
  $comando.CommandText = @"
UPDATE rbac.cuenta SET hash_contrasena = @hash
WHERE nombre_usuario IN ('rsalas', 'ctorres', 'lrojas', 'mgarcia', 'jperez');
"@
  [void]$comando.Parameters.AddWithValue('@hash', $Hash)
  $filas = $comando.ExecuteNonQuery()
  Write-Host "LISTO: contraseña cambiada en $filas cuentas de prueba." -ForegroundColor Green
}
finally {
  $conexion.Close()
}

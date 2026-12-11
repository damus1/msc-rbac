# Ejecuta un script .sql de la prueba de carga en la Windows 1 sin necesitar sqlcmd (T-25).
# SQL Server Express no siempre deja sqlcmd en el PATH; este script usa la misma conexión que 4-clave-aplicacion.ps1:
# autenticación de Windows (el grupo Administradores es administrador de SQL Server). Separa los lotes en cada GO.
#
# Uso, en PowerShell como administrador:
#   cd C:\msc-rbac\codigo\tests\carga
#   .\ejecutar-sql.ps1 datos-sinteticos.sql          # carga los 1.000 colaboradores sintéticos
#   .\ejecutar-sql.ps1 borrar-datos-sinteticos.sql   # los quita al terminar
param(
  [Parameter(Mandatory)][string]$Archivo
)
$ErrorActionPreference = 'Stop'

$ruta = Resolve-Path (Join-Path $PSScriptRoot $Archivo) -ErrorAction SilentlyContinue
if (-not $ruta) { $ruta = Resolve-Path $Archivo }
$texto = Get-Content -Raw -Encoding UTF8 $ruta
$lotes = [regex]::Split($texto, '^\s*GO\s*$', [System.Text.RegularExpressions.RegexOptions]::Multiline) |
  Where-Object { $_.Trim() -ne '' }

$conexion = New-Object System.Data.SqlClient.SqlConnection 'Server=localhost;Database=SecurityNetDemo;Integrated Security=True'
$conexion.Open()
try {
  foreach ($lote in $lotes) {
    $comando = $conexion.CreateCommand()
    $comando.CommandText = $lote
    $comando.CommandTimeout = 300
    $lector = $comando.ExecuteReader()
    do {
      # Muestra los SELECT de resumen del script (por ejemplo, cuántos colaboradores y permisos quedaron).
      while ($lector.Read()) {
        $fila = for ($i = 0; $i -lt $lector.FieldCount; $i++) { '{0} = {1}' -f $lector.GetName($i), $lector.GetValue($i) }
        Write-Host ($fila -join '   ')
      }
    } while ($lector.NextResult())
    $lector.Close()
  }
  Write-Host "LISTO: $Archivo aplicado." -ForegroundColor Green
}
finally {
  $conexion.Close()
}

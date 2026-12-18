<#
  Despliega o actualiza la API en IIS. Se ejecuta en cada Windows, después de 1-preparar-servidor.ps1.
  Uso, en PowerShell como Administrador:
    Windows 1:  powershell -ExecutionPolicy Bypass -File .\3-desplegar-api.ps1 -Instancia api1
    Windows 2:  powershell -ExecutionPolicy Bypass -File .\3-desplegar-api.ps1 -Instancia api2
  Solo api1 aplica los scripts de la base de datos (con sa, en el paso 3) y crea el usuario msc_rbac_app con el que
  funcionan las dos API. Por eso se despliega primero la Windows 1.
#>
param(
  [Parameter(Mandatory)][ValidateSet('api1', 'api2')][string]$Instancia,
  [string]$Configuracion,
  [string]$Sql   = '10.80.0.11',
  [string]$Redis = '10.80.0.10',
  [string]$Correo = '10.80.0.10',
  [string]$Portal = 'https://lcs-v2.alumnos.itlopez.com',
  [string]$Repo  = 'https://github.com/kashii1i/msc-rbac.git',
  [string]$Rama  = 'main'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'comun.ps1')
Import-Module WebAdministration
# Que se reconozcan dotnet y git recién instalados, aunque la ventana sea antigua.
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

$secretos = Leer-Secretos $Configuracion
$codigo = 'C:\msc-rbac\codigo'
$sitio = 'C:\inetpub\msc-rbac-api'
$pool = 'msc-rbac'

Paso "[1/6] Código fuente ($Rama)..."
if (Test-Path "$codigo\.git") {
  git -C $codigo fetch origin $Rama
  git -C $codigo checkout -B $Rama "origin/$Rama"
} else {
  git clone --branch $Rama $Repo $codigo
}
if ($LASTEXITCODE -ne 0) { throw 'No se pudo descargar el código.' }
git -C $codigo log --oneline -1

Paso '[2/6] Compilando la API...'
$salida = 'C:\msc-rbac\publicado'
if (Test-Path $salida) { Remove-Item $salida -Recurse -Force }
dotnet publish "$codigo\src\Msc.Rbac.Api\Msc.Rbac.Api.csproj" -c Release -o $salida --nologo
if ($LASTEXITCODE -ne 0) { throw 'La compilación falló.' }

# La API en IIS usa el usuario msc_rbac_app, con permisos mínimos (RI-06, CP-38). La cuenta sa solo se usa aquí,
# durante el despliegue, para crear o actualizar la base y ese usuario; nunca queda en la configuración de IIS.
$cadenaSa = 'Server={0},1433;Database=master;User Id=sa;Password={1};TrustServerCertificate=True' -f $Sql, $secretos.SQL_SA_PASSWORD
if ($Instancia -eq 'api1') {
  Paso '[3/6] Base de datos (scripts de database/) y usuario de la API con permisos mínimos...'
  $env:ConnectionStrings__Sql = $cadenaSa
  try { dotnet "$salida\Msc.Rbac.Api.dll" --solo-migrar } finally { Remove-Item Env:ConnectionStrings__Sql -ErrorAction SilentlyContinue }
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo crear o actualizar la base de datos.' }
  $cn = New-Object System.Data.SqlClient.SqlConnection $cadenaSa
  $cn.Open()
  try {
    $cmd = $cn.CreateCommand()
    $cmd.CommandText = Get-Content (Join-Path $PSScriptRoot 'usuario-sql-app.sql') -Raw -Encoding UTF8
    [void]$cmd.Parameters.AddWithValue('@clave', $secretos.SQL_APP_PASSWORD)
    $r = $cmd.ExecuteReader()
    if ($r.Read()) { Write-Host ('Usuario {0}: lee={1} escribe={2} dueño de la base={3}' -f $r[0], $r[1], $r[2], $r[3]) }
    $r.Close()
  } finally { $cn.Close() }
} else {
  Paso '[3/6] Base de datos: la crea y actualiza el despliegue de api1 (despliegue primero la Windows 1).'
}

Paso '[4/6] Grupo de aplicaciones y sitio en IIS (puerto 80)...'
if (-not (Test-Path "IIS:\AppPools\$pool")) { New-WebAppPool $pool | Out-Null }
Set-ItemProperty "IIS:\AppPools\$pool" -Name managedRuntimeVersion -Value ''      # ASP.NET Core no usa CLR
Set-ItemProperty "IIS:\AppPools\$pool" -Name startMode -Value 'AlwaysRunning'
Set-ItemProperty "IIS:\AppPools\$pool" -Name processModel.idleTimeout -Value '00:00:00'

# Variables de entorno de la API: quedan en la configuración de IIS (solo administradores), no en web.config.
$ambiente = [ordered]@{
  'ASPNETCORE_ENVIRONMENT'           = 'Production'
  'ConnectionStrings__Sql'           = 'Server={0},1433;Database=SecurityNetDemo;User Id=msc_rbac_app;Password={1};TrustServerCertificate=True' -f $Sql, $secretos.SQL_APP_PASSWORD
  'ConnectionStrings__Redis'         = '{0}:6379,password={1}' -f $Redis, $secretos.REDIS_PASSWORD
  'Correo__Servidor'                 = $Correo
  'Correo__Puerto'                   = '1025'
  # Dirección pública del portal: con ella la API arma los enlaces de activación y recuperación de los correos (T-12).
  'Portal__Url'                      = $Portal
  # La base la actualiza el paso 3 con sa; la API ya no tiene permisos para cambiar tablas.
  'BaseDatos__InicializarAlArrancar' = 'false'
  # La revisión periódica del directorio (T-13) corre solo en la Windows 1, cada 10 minutos.
  'Directorio__Sondeo__Habilitado'   = $(if ($Instancia -eq 'api1') { 'true' } else { 'false' })
  # Servidor de evaluación: el profesor prueba la baja por aviso del directorio (T-13). En producción va apagado.
  'DirectorioSimulado__Habilitado'   = 'true'
  'Instancia'                        = $Instancia
}
$filtro = "system.applicationHost/applicationPools/add[@name='$pool']/environmentVariables"
Clear-WebConfiguration -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter $filtro -ErrorAction SilentlyContinue
foreach ($k in $ambiente.Keys) {
  Add-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Filter $filtro -Name '.' -Value @{ name = $k; value = $ambiente[$k] }
}

Stop-WebAppPool $pool -ErrorAction SilentlyContinue
Start-Sleep 3
New-Item -ItemType Directory -Force $sitio | Out-Null
robocopy $salida $sitio /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw 'No se pudieron copiar los archivos al sitio.' }

if (Get-Website 'Default Web Site' -ErrorAction SilentlyContinue) { Stop-Website 'Default Web Site'; Set-ItemProperty 'IIS:\Sites\Default Web Site' -Name serverAutoStart -Value $false }
if (-not (Get-Website 'msc-rbac-api' -ErrorAction SilentlyContinue)) {
  New-Website -Name 'msc-rbac-api' -PhysicalPath $sitio -ApplicationPool $pool -Port 80 -Force | Out-Null
}
Start-WebAppPool $pool
Start-Website 'msc-rbac-api'

Paso '[5/6] Firewall: HTTP solo desde el servidor Linux (puerta de entrada)...'
Remove-NetFirewallRule -DisplayName 'MSC RBAC - API' -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName 'MSC RBAC - API' -Direction Inbound -Protocol TCP -LocalPort 80 -RemoteAddress $Redis -Action Allow | Out-Null
# La regla que trae IIS permite HTTP desde cualquier equipo: se desactiva.
Disable-NetFirewallRule -Name 'IIS-WebServerRole-HTTP-In-TCP' -ErrorAction SilentlyContinue

Paso '[6/6] Probando la API...'
$ok = $false
foreach ($i in 1..24) {
  try { $r = Invoke-WebRequest 'http://localhost/api/salud' -UseBasicParsing -TimeoutSec 10; $ok = $true; break } catch { Start-Sleep 5 }
}
if ($ok) {
  Write-Host "API ${Instancia}: $($r.Content)"
  Write-Host "LISTO: la API $Instancia responde en http://localhost/api/salud" -ForegroundColor Green
} else {
  Write-Host '[ERROR] La API no responde. Revise el Visor de eventos (Aplicación) o active los registros:' -ForegroundColor Red
  Write-Host "  en $sitio\web.config cambie stdoutLogEnabled a true y vuelva a abrir http://localhost/api/salud"
  exit 1
}

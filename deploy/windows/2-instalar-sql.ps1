<#
  Instala SQL Server Express (la versión vigente que entrega Microsoft: 2025) en la Windows 1 (10.80.0.11), como instancia predeterminada en el
  puerto 1433, con autenticación mixta y la contraseña de "sa" generada en el servidor Linux.
  Uso, en PowerShell como Administrador:
    powershell -ExecutionPolicy Bypass -File .\2-instalar-sql.ps1
  Si es la primera vez, pide pegar la línea que muestra, en el Linux, deploy/linux/configuracion-windows.sh.
#>
param([string]$Configuracion, [string[]]$PermitirDesde = @('10.80.0.11', '10.80.0.12'))
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'comun.ps1')

$secretos = Leer-Secretos $Configuracion
$carpeta = 'C:\msc-rbac\sql'
New-Item -ItemType Directory -Force $carpeta | Out-Null

if (Get-Service MSSQLSERVER -ErrorAction SilentlyContinue) {
  Write-Host 'SQL Server ya está instalado.' -ForegroundColor Green
} else {
  Paso '[1/3] Descargando SQL Server Express...'
  $bootstrap = Join-Path $carpeta 'SQL2022-SSEI-Expr.exe'
  Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?linkid=2216019&clcid=0x409&culture=en-us&country=us' -OutFile $bootstrap -UseBasicParsing
  # El instalador debe estar en el idioma de Windows (en un Windows en español, el de inglés se rechaza).
  $idioma = if ((Get-UICulture).TwoLetterISOLanguageName -eq 'es') { 'es-ES' } else { 'en-US' }
  Get-ChildItem $carpeta -Filter 'SQLEXPR*.exe' | Remove-Item -Force
  if (Test-Path "$carpeta\setup") { Remove-Item "$carpeta\setup" -Recurse -Force }
  & $bootstrap /ACTION=Download /MEDIAPATH=$carpeta /MEDIATYPE=Core /LANGUAGE=$idioma /QUIET | Out-Null
  $paquete = Get-ChildItem $carpeta -Filter 'SQLEXPR*.exe' | Select-Object -First 1
  if (-not $paquete) { throw 'No se descargó el instalador de SQL Server Express.' }
  & $paquete.FullName /q /x:"$carpeta\setup" | Out-Null

  Paso '[2/3] Instalando (tarda 5 a 10 minutos)...'
  $argumentos = @(
    '/Q', '/ACTION=Install', '/FEATURES=SQLEngine', '/INSTANCENAME=MSSQLSERVER',
    '/IACCEPTSQLSERVERLICENSETERMS', '/UPDATEENABLED=0', '/TCPENABLED=1',
    "/SQLSYSADMINACCOUNTS=$(Grupo-Administradores)", '/SECURITYMODE=SQL', "/SAPWD=$($secretos.SQL_SA_PASSWORD)"
  )
  $p = Start-Process "$carpeta\setup\setup.exe" -ArgumentList $argumentos -Wait -PassThru -NoNewWindow
  if ($p.ExitCode -ne 0) { throw "La instalación de SQL Server terminó con código $($p.ExitCode). Revise el archivo Summary.txt en C:\Program Files\Microsoft SQL Server\<versión>\Setup Bootstrap\Log" }
}

Paso '[3/3] Puerto 1433 y firewall (solo desde las Windows de la API)...'
# La carpeta del registro depende de la versión (MSSQL16 = 2022, MSSQL17 = 2025): se busca la de la instancia.
$idInstancia = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL').MSSQLSERVER
$tcp = "HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\$idInstancia\MSSQLServer\SuperSocketNetLib\Tcp"
Set-ItemProperty "$tcp" -Name Enabled -Value 1
Set-ItemProperty "$tcp\IPAll" -Name TcpPort -Value '1433'
Set-ItemProperty "$tcp\IPAll" -Name TcpDynamicPorts -Value ''
Restart-Service MSSQLSERVER -Force
Remove-NetFirewallRule -DisplayName 'MSC RBAC - SQL Server' -ErrorAction SilentlyContinue
New-NetFirewallRule -DisplayName 'MSC RBAC - SQL Server' -Direction Inbound -Protocol TCP -LocalPort 1433 `
  -RemoteAddress $PermitirDesde -Action Allow | Out-Null
Write-Host 'LISTO: SQL Server Express escuchando en el puerto 1433.' -ForegroundColor Green

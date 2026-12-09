<#
  Prepara una Windows Server para alojar la API (se ejecuta en las DOS Windows, una vez).
  Instala IIS, el .NET 10 Hosting Bundle (módulo de ASP.NET Core para IIS), el SDK de .NET 10 y Git.
  Uso, en PowerShell como Administrador:
    powershell -ExecutionPolicy Bypass -File .\1-preparar-servidor.ps1
#>
$ErrorActionPreference = 'Continue'
function Paso($t) { Write-Host "`n$t" -ForegroundColor Cyan }

Paso '[1/3] IIS...'
Install-WindowsFeature Web-Server, Web-Mgmt-Console -IncludeManagementTools | Format-Table Success, RestartNeeded -AutoSize

Paso '[2/3] .NET 10 Hosting Bundle, SDK de .NET 10 y Git (winget)...'
foreach ($paquete in 'Microsoft.DotNet.HostingBundle.10', 'Microsoft.DotNet.SDK.10', 'Git.Git') {
  winget install --id $paquete -e --silent --disable-interactivity --scope machine `
    --accept-package-agreements --accept-source-agreements
  # 0 = instalado; -1978335189 = ya estaba instalado y al día.
  if ($LASTEXITCODE -notin 0, -1978335189) { Write-Host "[AVISO] $paquete terminó con código $LASTEXITCODE" -ForegroundColor Yellow }
}

Paso '[3/3] Reiniciando IIS para cargar el módulo de ASP.NET Core...'
iisreset | Out-Null
$modulo = Get-WebGlobalModule -Name AspNetCoreModuleV2 -ErrorAction SilentlyContinue
if ($modulo) { Write-Host 'LISTO: IIS con el módulo de ASP.NET Core.' -ForegroundColor Green }
else { Write-Host '[ERROR] Falta el módulo AspNetCoreModuleV2: reinstale Microsoft.DotNet.HostingBundle.10.' -ForegroundColor Red }
Write-Host 'Cierre esta ventana y abra una nueva para que se reconozcan dotnet y git.'

# Funciones compartidas por los scripts de Windows.
function Paso($t) { Write-Host "`n$t" -ForegroundColor Cyan }

# La "configuración para las Windows" son las contraseñas de SQL Server (sa y el usuario de la API) y Redis que genera
# deploy/linux/instalar.sh, en una línea (Base64, que NO cifra: por eso no se publica por la red).
# Se obtiene así, en orden:
#   1. el parámetro -Configuracion;
#   2. C:\msc-rbac\secretos.txt, si ya se guardó antes (solo lo leen los administradores);
#   3. pegándola a mano: en el Linux, como root, bash /opt/msc-rbac/deploy/linux/configuracion-windows.sh
# Nunca se guarda en el repositorio (SEC-04).
function Leer-Secretos([string]$Configuracion) {
  $archivo = 'C:\msc-rbac\secretos.txt'
  if (-not $Configuracion -and (Test-Path $archivo)) {
    $Configuracion = Get-Content $archivo -Raw
    # Una configuración guardada antes de existir el usuario de la API en SQL Server (SQL_APP_PASSWORD) no sirve:
    # se pide de nuevo la línea completa.
    $guardada = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Configuracion.Trim()))
    if ($guardada -notmatch 'SQL_APP_PASSWORD=') { $Configuracion = $null }
  }
  if (-not $Configuracion) {
    Write-Host 'En el Linux, como root, ejecute:  bash /opt/msc-rbac/deploy/linux/configuracion-windows.sh'
    $Configuracion = Read-Host 'Pegue aquí la línea que muestra'
  }
  $Configuracion = $Configuracion.Trim()
  $texto = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Configuracion))
  $valores = @{}
  foreach ($par in $texto.Split(';')) { $k, $v = $par.Split('=', 2); if ($k) { $valores[$k] = $v } }
  if (-not $valores.SQL_SA_PASSWORD -or -not $valores.SQL_APP_PASSWORD -or -not $valores.REDIS_PASSWORD) {
    throw 'La configuración no es válida: en el Linux, ejecute de nuevo instalar.sh y configuracion-windows.sh.'
  }

  New-Item -ItemType Directory -Force 'C:\msc-rbac' | Out-Null
  Set-Content $archivo $Configuracion -NoNewline
  $acl = New-Object Security.AccessControl.FileSecurity
  $acl.SetAccessRuleProtection($true, $false)
  # Administradores (S-1-5-32-544) y SYSTEM (S-1-5-18), por SID para no depender del idioma de Windows.
  foreach ($sid in 'S-1-5-32-544', 'S-1-5-18') {
    $quien = New-Object Security.Principal.SecurityIdentifier($sid)
    $acl.AddAccessRule((New-Object Security.AccessControl.FileSystemAccessRule($quien, 'FullControl', 'Allow')))
  }
  Set-Acl $archivo $acl
  return $valores
}

# Nombre del grupo Administradores en el idioma del servidor (Administrators / Administradores).
function Grupo-Administradores {
  (New-Object Security.Principal.SecurityIdentifier('S-1-5-32-544')).Translate([Security.Principal.NTAccount]).Value
}

# Instala el procesador de la Bitácora El Jaragual como tarea programada de Windows.
# Uso (PowerShell, en la carpeta procesador):  powershell -ExecutionPolicy Bypass -File .\instalar.ps1
# Se puede correr varias veces: reemplaza la tarea y conserva la configuración.

$ErrorActionPreference = 'Stop'
$Nombre = 'Bitacora El Jaragual - procesador'
$Base = Join-Path $env:LOCALAPPDATA 'BitacoraJaragual'
$NombreNov = 'Bitacora El Jaragual - novedades'
$NombreRev = 'Bitacora El Jaragual - preguntas'
$App = Join-Path $Base 'app'

Write-Host "`n== Procesador de la Bitácora El Jaragual ==`n"

# 1. Python
$py = $null
try { $py = (& py -3 -c "import sys; print(sys.executable)") 2>$null } catch {}
if (-not $py) { try { $py = (Get-Command python -ErrorAction Stop).Source } catch {} }
if (-not $py) { throw 'No encuentro Python 3. Instálalo desde https://www.python.org/downloads/ y vuelve a correr este instalador.' }
$pyw = Join-Path (Split-Path $py) 'pythonw.exe'
if (-not (Test-Path $pyw)) { throw "No encuentro pythonw.exe junto a $py" }
Write-Host "Python:      $py"

# 2. Claude Code
$claude = $null
try { $claude = (Get-Command claude -ErrorAction Stop).Source } catch {}
if (-not $claude) { throw 'No encuentro Claude Code (claude). Instálalo e inicia sesión una vez antes de seguir.' }
Write-Host "Claude Code: $claude"

# 3. Copiar el script a una carpeta fija (si mueves el repositorio, la tarea sigue funcionando)
New-Item -ItemType Directory -Force $App | Out-Null
Copy-Item ('procesar.py', 'novedades.py', 'claude_ia.py', 'revision.py' | ForEach-Object { Join-Path $PSScriptRoot $_ }) $App -Force
Write-Host "Script en:   $App`n"

# 4. Configuración (URL, PIN y token)
Write-Host 'Necesitas el token de Claude Code. Si no lo tienes, abre OTRA ventana de PowerShell y corre:'
Write-Host '    claude setup-token' -ForegroundColor Yellow
Write-Host 'Se abre el navegador para autorizar; al final copia el token que empieza por sk-ant-oat...'
Write-Host ''
& $py (Join-Path $App 'procesar.py') --configurar
if ($LASTEXITCODE -ne 0) { throw 'La configuración no terminó bien.' }

# 5. Tarea programada: al iniciar sesión y cada 30 minutos, oculta, y corre apenas pueda si se saltó una ejecución
$accion = New-ScheduledTaskAction -Execute $pyw -Argument ('"' + (Join-Path $App 'procesar.py') + '"') -WorkingDirectory $App
$repite = (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)).Repetition
$alEntrar = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$alEntrar.Delay = 'PT2M'   # deja que se conecte el wifi
$alEntrar.Repetition = $repite
$cadaMedia = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)
$ajustes = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 15) -MultipleInstances IgnoreNew -Hidden -RunOnlyIfNetworkAvailable:$false
$quien = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

Unregister-ScheduledTask -TaskName $Nombre -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $Nombre -Action $accion -Trigger @($alEntrar, $cadaMedia) -Settings $ajustes -Principal $quien `
  -Description 'Ordena con Claude Code los relatos pendientes de la Bitácora El Jaragual. Sin pendientes no abre Claude Code.' | Out-Null

# 6. Novedades: el programa revisa cada día si ya pasó una semana, y solo entonces busca
$accionNov = New-ScheduledTaskAction -Execute $pyw -Argument ('"' + (Join-Path $App 'novedades.py') + '"') -WorkingDirectory $App
$diario = New-ScheduledTaskTrigger -Daily -At '10:10'
$ajustesNov = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 40) -MultipleInstances IgnoreNew -Hidden -RunOnlyIfNetworkAvailable:$false
Unregister-ScheduledTask -TaskName $NombreNov -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $NombreNov -Action $accionNov -Trigger $diario -Settings $ajustesNov -Principal $quien `
  -Description 'Una vez por semana busca novedades para la finca. Entran por aprobar.' | Out-Null

# 7. Preguntas y revisión: mira cada 5 minutos; sin nada pendiente termina sin abrir Claude Code
$accionRev = New-ScheduledTaskAction -Execute $pyw -Argument ('"' + (Join-Path $App 'revision.py') + '"') -WorkingDirectory $App
$cadaCinco = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(3) -RepetitionInterval (New-TimeSpan -Minutes 5)
$entrarRev = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$entrarRev.Delay = 'PT3M'
$entrarRev.Repetition = $cadaCinco.Repetition
$ajustesRev = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 60) -MultipleInstances IgnoreNew -Hidden -RunOnlyIfNetworkAvailable:$false
Unregister-ScheduledTask -TaskName $NombreRev -Confirm:$false -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $NombreRev -Action $accionRev -Trigger @($entrarRev, $cadaCinco) -Settings $ajustesRev -Principal $quien `
  -Description 'Responde las preguntas de Carlos y revisa la finca una vez al día si hay datos nuevos. Todo entra por aprobar.' | Out-Null

Write-Host "`nTareas programadas creadas: '$Nombre', '$NombreNov' y '$NombreRev'" -ForegroundColor Green
Write-Host 'La primera corre al iniciar sesión y cada 30 minutos; la segunda, una vez por semana; la tercera mira cada 5 minutos. Ninguna abre ventanas.'
Write-Host "Registro de ejecuciones: $Base\registro.log"
Write-Host "Para ver el estado:      py `"$App\procesar.py`" --estado"
Write-Host "Para correrlo ya:        Start-ScheduledTask -TaskName '$Nombre'"

# Quita la tarea programada del procesador. Con -Todo borra también la configuración y el token.
param([switch]$Todo)
$Nombre = 'Bitacora El Jaragual - procesador'
Unregister-ScheduledTask -TaskName $Nombre -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'Bitacora El Jaragual - novedades' -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskName 'Bitacora El Jaragual - preguntas' -Confirm:$false -ErrorAction SilentlyContinue
Write-Host "Tareas eliminadas."
if ($Todo) {
  cmdkey /delete:BitacoraJaragual/claude-token | Out-Null
  Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA 'BitacoraJaragual') -ErrorAction SilentlyContinue
  Write-Host 'Configuración, registro y token borrados.'
}

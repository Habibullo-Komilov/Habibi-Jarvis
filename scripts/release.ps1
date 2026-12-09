# HABIBI JARVIS – Prüfen, bauen, installieren (nur wenn ALLE Prüfungen bestehen)
# Aufruf im Ordner habibi-desktop:  powershell -ExecutionPolicy Bypass -File scripts\release.ps1 [-NoInstall]
param([switch]$NoInstall)
# Fehler werden über Exit-Codes geprüft (npm schreibt normale Meldungen auf stderr)
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path $PSScriptRoot -Parent)
$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

Write-Host '1/5 Typprüfung ...'
$tc = npm run typecheck 2>&1 | Out-String
if ($tc -match 'error TS') { Write-Host $tc; throw 'Typprüfung fehlgeschlagen – nichts gebaut.' }

Write-Host '2/5 Tests ...'
$vt = npx vitest run 2>&1 | Out-String
if ($vt -match 'failed') { Write-Host $vt; throw 'Tests fehlgeschlagen – nichts gebaut.' }
($vt -split "`n" | Select-String 'Tests ').Line

# Handerkennung (Teil C): MediaPipe-Dateien müssen vorhanden sein (wasm aus node_modules, Modell von Google)
$mp = 'src\renderer\public\mediapipe'
if (-not (Test-Path "$mp\gesture_recognizer.task") -or -not (Test-Path "$mp\wasm\vision_wasm_internal.wasm")) { throw 'MediaPipe-Dateien fehlen in src\renderer\public\mediapipe – nichts gebaut.' }
Write-Host '3/5 Bauen ...'
npm run build 2>&1 | Select-Object -Last 1
if ($LASTEXITCODE -ne 0) { throw 'Vite-Build fehlgeschlagen.' }
npx electron-builder --win nsis --arm64 2>&1 | Select-Object -Last 1
if ($LASTEXITCODE -ne 0) { throw 'Bauen fehlgeschlagen.' }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$setup = "release\Habibi-Jarvis-Setup-$version-arm64.exe"
if (-not (Test-Path $setup)) { throw "Installer $setup fehlt." }
'{0}  {1:N1} MB  SHA-256 {2}' -f $setup, ((Get-Item $setup).Length / 1MB), (Get-FileHash $setup).Hash

# Regel des Inhabers (26.11.2026): Installer werden NIE automatisch gelöscht – nur angezeigt.
Write-Host '4/5 Vorhandene Installer (es wird nichts gelöscht) ...'
Get-ChildItem release -File -Filter 'Habibi-Jarvis-*-arm64.*' | Where-Object { $_.Extension -in '.exe', '.zip' } | Sort-Object LastWriteTime -Descending |
  ForEach-Object { '  {0}  {1:N1} MB' -f $_.Name, ($_.Length / 1MB) }

if ($NoInstall) { Write-Host 'Fertig (ohne Installation).'; exit 0 }
Write-Host '5/5 Installieren ...'
Get-Process -Name 'Habibi Jarvis' -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }
Start-Sleep 2
Get-Process -Name 'Habibi Jarvis' -ErrorAction SilentlyContinue | Stop-Process -Force
$p = Start-Process $setup -ArgumentList '/S' -PassThru
$p.WaitForExit(180000) | Out-Null
"Installiert: " + (Get-Item "$env:LOCALAPPDATA\Programs\Habibi Jarvis\Habibi Jarvis.exe").VersionInfo.ProductVersion
Start-Process "$env:LOCALAPPDATA\Programs\Habibi Jarvis\Habibi Jarvis.exe"

$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$portableNode=Join-Path $env:TEMP 'cinecopilot-tools\node-v22.16.0-win-x64'
if(-not (Get-Command node -ErrorAction SilentlyContinue) -and (Test-Path (Join-Path $portableNode 'node.exe'))){$env:PATH=$portableNode+';'+$env:PATH}
if(-not (Get-Command node -ErrorAction SilentlyContinue)){throw 'Installez Node.js 22 ou plus recent, puis relancez ce script.'}
Set-Location -LiteralPath $projectRoot
npm.cmd run dev:web

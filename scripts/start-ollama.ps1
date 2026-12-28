# Installs then starts Ollama natively on Windows, for local use only.
# The program and the models go on the chosen drive (D: by default).
param(
  [string]$Root = 'D:\ollama',
  [string]$Models = 'D:\ollama-models',
  [string]$Version = 'v0.40.16',
  [string[]]$Pull = @('qwen3.5:9b')
)

$ErrorActionPreference = 'Stop'
$exe = Join-Path $Root 'ollama.exe'
if (!(Test-Path $exe)) {
  New-Item -ItemType Directory -Force $Root | Out-Null
  $zip = Join-Path $Root 'ollama.zip'
  Invoke-WebRequest "https://github.com/ollama/ollama/releases/download/$Version/ollama-windows-amd64.zip" -OutFile $zip
  Expand-Archive $zip -DestinationPath $Root -Force
  Remove-Item $zip
}
New-Item -ItemType Directory -Force $Models | Out-Null
$env:OLLAMA_MODELS = $Models
$env:OLLAMA_HOST = '127.0.0.1:11434'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_NUM_PARALLEL = '1'
try { Invoke-RestMethod http://127.0.0.1:11434/api/version -TimeoutSec 2 | Out-Null }
catch {
  Start-Process -FilePath $exe -ArgumentList 'serve' -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $Root 'serve.log') -RedirectStandardError (Join-Path $Root 'serve.err.log') | Out-Null
  Start-Sleep -Seconds 4
}
foreach ($model in $Pull) { & $exe pull $model }
(Invoke-RestMethod http://127.0.0.1:11434/api/tags).models | Select-Object name, size

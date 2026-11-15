param(
  [ValidateRange(1024, 65535)][int]$WebPort = 3031,
  [ValidateRange(1024, 65535)][int]$ApiPort = 3001,
  [ValidateRange(1024, 65535)][int]$IntelligencePort = 3100,
  [string]$DataDirectory,
  [switch]$FundingCapture,
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (!$DataDirectory) { $DataDirectory = Join-Path $root '.agora' }
$data = [IO.Path]::GetFullPath($DataDirectory)
$ports = @($WebPort, $ApiPort, $IntelligencePort)
if (($ports | Select-Object -Unique).Count -ne 3) { throw 'Use a distinct port for each service.' }
foreach ($port in $ports) {
  $socket = [Net.Sockets.TcpClient]::new()
  try { $occupied = $socket.ConnectAsync('127.0.0.1', $port).Wait(650) }
  catch { $occupied = $socket.Connected }
  finally { $socket.Dispose() }
  if ($occupied) { throw "Port $port is already in use. Supply an unused port." }
}

function Invoke-Npm {
  & npm.cmd @args
  if ($LASTEXITCODE -ne 0) { throw "npm $args failed with status $LASTEXITCODE." }
}

function Wait-ForHttp([string]$uri) {
  for ($attempt = 0; $attempt -lt 18; $attempt++) {
    try {
      $response = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 8
      if ($response.StatusCode -eq 200) { return }
    } catch {}
    Start-Sleep -Milliseconds 450
  }
  throw "A service failed to start. Review the logs in $data."
}

$started = @()
$node = (Get-Command node.exe -ErrorAction Stop).Source
$temporaryEnvironment = @{}
foreach ($name in 'DATABASE_URL', 'HOST', 'PORT', 'CINE_API_URL', 'INTELLIGENCE_URL', 'NEXT_TELEMETRY_DISABLED') {
  $temporaryEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
Push-Location $root
try {
  New-Item -ItemType Directory -Path $data -Force | Out-Null
  if (!(Test-Path -LiteralPath (Join-Path $root 'node_modules/next'))) {
    Invoke-Npm ci --no-audit --no-fund
  }
  $env:NEXT_TELEMETRY_DISABLED = '1'
  if (!$SkipBuild) {
    Invoke-Npm run prisma:generate -w @cine/api
    Invoke-Npm run build
  }
  if (!(Test-Path 'apps/web/.next/BUILD_ID') -or !(Test-Path 'apps/api/dist/main.js')) {
    throw 'Build output is missing. Run the launcher without -SkipBuild.'
  }

  $db = Join-Path $data 'agora.db'
  if ($FundingCapture -and !(Test-Path -LiteralPath $db)) {
    $fixture = Invoke-Npm run demo:funding -w @cine/api --silent | ConvertFrom-Json
    Copy-Item -LiteralPath ($fixture.databaseUrl -replace '^file:', '') -Destination $db
  }
  $env:DATABASE_URL = 'file:' + $db.Replace('\','/')
  Invoke-Npm run db:migrate -w @cine/api

  function Start-Agora([string]$Name, [string[]]$Command, [string]$Directory) {
    Start-Process -FilePath $node -ArgumentList $Command -WorkingDirectory $Directory -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $data "$Name.log") -RedirectStandardError (Join-Path $data "$Name.error.log")
  }

  $env:HOST = '127.0.0.1'
  $env:INTELLIGENCE_URL = "http://127.0.0.1:$IntelligencePort"
  $env:CINE_API_URL = "http://127.0.0.1:$ApiPort"
  $env:PORT = [string]$IntelligencePort
  $started += Start-Agora -Name 'intelligence' -Command @('services/intelligence/server.mjs') -Directory $root
  $env:PORT = [string]$ApiPort
  $started += Start-Agora -Name 'api' -Command @('apps/api/dist/main.js') -Directory $root
  $started += Start-Agora -Name 'web' -Command @('../../node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', [string]$WebPort) -Directory (Join-Path $root 'apps/web')

  Wait-ForHttp "http://127.0.0.1:$WebPort/"
  Wait-ForHttp "http://127.0.0.1:$ApiPort/api/health"
  Wait-ForHttp "http://127.0.0.1:$IntelligencePort/health"
  [pscustomobject]@{ Web = "http://127.0.0.1:$WebPort/"; Api = "$env:CINE_API_URL/api/health"; Intelligence = "$env:INTELLIGENCE_URL/health"; Data = $data; ProcessIds = @($started.Id) }
} catch {
  $started | Where-Object { !$_.HasExited } | Stop-Process
  throw
} finally {
  Pop-Location
  foreach ($name in $temporaryEnvironment.Keys) {
    [Environment]::SetEnvironmentVariable($name, $temporaryEnvironment[$name], 'Process')
  }
}

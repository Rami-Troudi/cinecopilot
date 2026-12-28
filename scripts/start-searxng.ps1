# Installs then starts SearXNG natively on Windows, without Docker or WSL.
# The code, the Python environment and the cache go in $Root.
param(
  [string]$Root = 'D:\searxng',
  [ValidateRange(1024, 65535)][int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$settings = (Resolve-Path (Join-Path $PSScriptRoot '..\infra\searxng\settings.yml')).Path
$shim = Join-Path $Root '..\searxng-winshim'
$env:UV_PYTHON_INSTALL_DIR = Join-Path $Root '..\uv-python'
$env:UV_CACHE_DIR = Join-Path $Root '..\uv-cache'

if (!(Get-Command uv -ErrorAction SilentlyContinue)) { throw 'Installez uv : winget install astral-sh.uv' }
if (!(Test-Path (Join-Path $Root 'searx'))) {
  git clone --depth 1 https://github.com/searxng/searxng.git $Root
  # A few Linux configuration templates have names that Windows refuses; they are not needed here.
  git -C $Root -c core.longpaths=true checkout -f HEAD -- searx requirements.txt requirements-server.txt
}
$python = Join-Path $Root '.venv\Scripts\python.exe'
if (!(Test-Path $python)) {
  uv venv --python 3.12 (Join-Path $Root '.venv')
  uv pip install --python $python -r (Join-Path $Root 'requirements.txt') -r (Join-Path $Root 'requirements-server.txt')
}
# SearXNG imports the Unix module pwd; this stand-in supplies the Windows user name.
New-Item -ItemType Directory -Force $shim | Out-Null
Set-Content -Encoding utf8 (Join-Path $shim 'pwd.py') @'
import getpass
from collections import namedtuple

struct_passwd = namedtuple('struct_passwd', 'pw_name pw_passwd pw_uid pw_gid pw_gecos pw_dir pw_shell')


def getpwuid(uid):
    return struct_passwd(getpass.getuser(), 'x', uid, 0, '', '', '')
'@

$env:SEARXNG_SETTINGS_PATH = $settings
$env:SEARXNG_SECRET = -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
$env:SEARXNG_PORT = [string]$Port
$env:SEARXNG_BIND_ADDRESS = '127.0.0.1'
$env:PYTHONPATH = "$Root;$shim"
$process = Start-Process -FilePath $python -ArgumentList '-m', 'searx.webapp' -WorkingDirectory $Root -WindowStyle Hidden `
  -RedirectStandardOutput (Join-Path $Root 'serve.log') -RedirectStandardError (Join-Path $Root 'serve.err.log') -PassThru
for ($attempt = 0; $attempt -lt 30; $attempt++) {
  try {
    Invoke-RestMethod "http://127.0.0.1:$Port/search?q=cinema&format=json" -TimeoutSec 10 | Out-Null
    [pscustomobject]@{ SearXNG = "http://127.0.0.1:$Port"; ProcessId = $process.Id; Journal = (Join-Path $Root 'serve.err.log') }
    return
  } catch { Start-Sleep -Seconds 1 }
}
throw "SearXNG did not start. See $(Join-Path $Root 'serve.err.log')."

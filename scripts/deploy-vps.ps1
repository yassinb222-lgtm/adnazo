# Sync this checkout to the production VPS and restart PM2 (Windows).
# Usage:
#   .\scripts\deploy-vps.ps1
# Optional:
#   .\scripts\deploy-vps.ps1 -HostName 145.239.72.133 -User ubuntu -IdentityFile $env:USERPROFILE\.ssh\adnazo-vps

param(
  [string]$HostName = $(if ($env:DEPLOY_HOST) { $env:DEPLOY_HOST } else { '145.239.72.133' }),
  [string]$User = $(if ($env:DEPLOY_USER) { $env:DEPLOY_USER } else { 'ubuntu' }),
  [string]$RemoteDir = $(if ($env:DEPLOY_PATH) { $env:DEPLOY_PATH } else { '/home/ubuntu/adnazo' }),
  [string]$IdentityFile = $(if ($env:DEPLOY_KEY) { $env:DEPLOY_KEY } else { Join-Path $env:USERPROFILE '.ssh\adnazo-vps' })
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$target = "${User}@${HostName}"
$ssh = @('-i', $IdentityFile, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=20')

if (-not (Test-Path $IdentityFile)) {
  throw "SSH key not found: $IdentityFile"
}

$exclude = @(
  '.git', 'node_modules', 'mobile-app', 'tmp-ssh-install', 'backups',
  'uploads', 'coverage', '.cursor', '.env', '.env.local', '.env.production',
  '.env.jwt'
)

Write-Host "→ Archive local tree (excluding secrets, DB, uploads, mobile-app)"
$tar = Join-Path $env:TEMP "adnazo-deploy-$([DateTime]::UtcNow.ToString('yyyyMMddHHmmss')).tar"
if (Test-Path $tar) { Remove-Item -Force $tar }

$excludeArgs = @()
foreach ($e in $exclude) { $excludeArgs += @('--exclude', $e) }

Push-Location $root
try {
  & tar -cf $tar --exclude='*.db' --exclude='*.db-wal' --exclude='*.db-shm' @excludeArgs .
  if ($LASTEXITCODE -ne 0) { throw "tar failed $LASTEXITCODE" }
} finally {
  Pop-Location
}

Write-Host "→ Upload archive to $target"
& scp @ssh $tar "${target}:/tmp/adnazo-deploy.tar"
if ($LASTEXITCODE -ne 0) { throw "scp failed $LASTEXITCODE" }

Write-Host "→ Extract on server (keeps .env.production, DBs, uploads)"
$remote = @"
set -euo pipefail
mkdir -p '$RemoteDir'
tar -xf /tmp/adnazo-deploy.tar -C '$RemoteDir'
rm -f /tmp/adnazo-deploy.tar
APP_DIR='$RemoteDir' bash '$RemoteDir/scripts/remote-deploy.sh'
"@
$remote = $remote -replace "`r", ""
& ssh @ssh $target $remote
if ($LASTEXITCODE -ne 0) { throw "remote deploy failed $LASTEXITCODE" }

Remove-Item -Force $tar -ErrorAction SilentlyContinue
Write-Host "Deploy finished."

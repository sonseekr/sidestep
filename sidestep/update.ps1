# Gets the newest Sidestep from github.com/sonseekr/sidestep and puts it in this folder.
# -Setup also makes it run by itself each time you sign in to Windows.
param([switch]$Setup)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$here = $PSScriptRoot; $repo = 'sonseekr/sidestep'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('sidestep-' + [Guid]::NewGuid().ToString('N'))
function Read-Manifest($dir) { Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'manifest.json') | ConvertFrom-Json }
try {
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
  $now = Read-Manifest $here
  if ($now.name -notlike 'Sidestep*') { throw 'This file has to stay inside the Sidestep folder.' }

  if ($Setup) {
    $link = Join-Path ([Environment]::GetFolderPath('Startup')) 'Sidestep updates.lnk'
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
    $s.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $s.Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $here 'update.ps1') + '"'
    $s.WindowStyle = 7; $s.Description = 'Keeps Sidestep up to date'; $s.Save()
    Write-Host 'Sidestep will check for updates each time you sign in to Windows.'
  }

  # Right after sign-in the internet may not be up yet, so try a few times.
  $latest = $null
  for ($i = 0; $i -lt 6 -and -not $latest; $i++) {
    try { $latest = (Invoke-RestMethod -UseBasicParsing -Uri ("https://raw.githubusercontent.com/$repo/main/version.json?t=" + [DateTime]::UtcNow.Ticks)).version }
    catch { if ($Setup) { throw 'Could not reach GitHub. Check your internet connection and try again.' }; Start-Sleep -Seconds 20 }
  }
  if (-not $latest) { exit 1 }
  if ([Version]$latest -le [Version]$now.version) { Write-Host "You have the newest version, $($now.version)."; exit 0 }

  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zip = Join-Path $tmp 'new.zip'
  Invoke-WebRequest -UseBasicParsing -Uri "https://codeload.github.com/$repo/zip/refs/heads/main" -OutFile $zip
  Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp 'x')
  $new = Join-Path (Get-ChildItem -Directory (Join-Path $tmp 'x') | Select-Object -First 1).FullName 'sidestep'
  $got = Read-Manifest $new
  if ($got.name -ne $now.name -or [Version]$got.version -le [Version]$now.version) { throw 'The download was not a newer Sidestep, so nothing was changed.' }

  # manifest.json goes last: it is what tells Sidestep that every other file is in place.
  Get-ChildItem -Path $new | Where-Object { $_.Name -ne 'manifest.json' } | Copy-Item -Destination $here -Recurse -Force
  Copy-Item (Join-Path $new 'manifest.json') $here -Force
  Write-Host "Updated from $($now.version) to $($got.version). Sidestep restarts by itself once your video tabs are closed."
} catch { Write-Host ('Update did not work: ' + $_.Exception.Message); exit 1 }
finally { if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp } }

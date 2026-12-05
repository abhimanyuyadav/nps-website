# Run in PowerShell 7 as the authorized school deployment owner.
# Only a SHA-256 digest and the detected MIME type go to Convex.
param([Parameter(Mandatory=$true)][string]$Path, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
$entry = Get-Item -LiteralPath $Path
if (!$entry.Length -or $entry.Length -gt 50MB -or $entry.FullName -notmatch '^[A-Za-z]:\\') {
  throw 'Choose a local file up to 50 MB.'
}
$allowed = @{
  '.pdf'='application/pdf'; '.doc'='application/msword'; '.xls'='application/vnd.ms-excel'
  '.docx'='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  '.xlsx'='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  '.mp4'='video/mp4'; '.mov'='video/quicktime'; '.webm'='video/webm'
}
$expected=$allowed[$entry.Extension.ToLowerInvariant()]
if (!$expected) { throw 'Unsupported file extension.' }
$status=Get-MpComputerStatus
if (!$status.AntivirusEnabled -or !$status.AntivirusSignatureLastUpdated -or
    $status.AntivirusSignatureLastUpdated -lt (Get-Date).AddDays(-2)) {
  throw 'Update and enable Microsoft Defender before scanning.'
}
$scanner=Join-Path $env:ProgramFiles 'Windows Defender\MpCmdRun.exe'
# Keep a read lock while checking the file, so its bytes cannot be replaced midway.
$lock=[System.IO.File]::Open($entry.FullName,'Open','Read','Read')
try {
  $detected=& "$env:ProgramFiles\Git\usr\bin\file.exe" -b --mime-type -- $entry.FullName
  if ($LASTEXITCODE -ne 0 -or $detected -cne $expected) { throw 'The file contents and file name do not match.' }
  $result=& $scanner -Scan -ScanType 3 -File $entry.FullName -DisableRemediation 2>&1
  if ($LASTEXITCODE -ne 0 -or !($result -match 'found no threats')) { throw 'No clean scan was confirmed. File blocked.' }
  $digest=(Get-FileHash -InputStream $lock -Algorithm SHA256).Hash.ToLowerInvariant()
} finally { $lock.Dispose() }
if ($CheckOnly) { Write-Output 'Type matched and Defender reported no threats. No receipt issued.'; return }
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $json = @{digest=$digest;mimeType=$expected}|ConvertTo-Json -Compress
  & node node_modules/convex/bin/main.js run --deployment curious-eel-107 uploadGate:attest $json
  if ($LASTEXITCODE -ne 0) { throw 'Scan approval failed.' }
  Write-Output 'Upload this exact file in the staff panel within 24 hours.'
} finally { Pop-Location }

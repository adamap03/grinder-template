# Reads new emails from the classic Outlook program on this computer and hands them to Grinder, which looks for replies
# to applications (see README, "Replies from Outlook"). It only reads: nothing in the mailbox is changed, moved or sent.
# Emails go to the app on this computer only (localhost).
#
#   -DryRun     show what would change; nothing is saved
#   -Install    switch on: creates the key, and a Windows task that runs this every 3 hours while you are signed in
#   -Uninstall  switch off: removes the task
# Every mailbox in Outlook is read (inbox, its folders, junk). To add one: Outlook > File > Add Account; its past year is
# read on every run for the first 3 days, because Outlook downloads old emails bit by bit. The mailboxes and the day each
# was first read are in %LOCALAPPDATA%\Grinder\outlook-mailboxes.txt.
#
#   -Days N     look back N days instead of since the last read (first read: 365 days)
#   -Apps       other copies of Grinder to hand the same emails to, as "folder|port" (default: this copy)
[CmdletBinding()]
param([switch]$DryRun, [switch]$Install, [switch]$Uninstall, [int]$Days = 0, [string[]]$Apps = @())

$ErrorActionPreference = 'Stop'
$task = 'Grinder Outlook sync'
$here = Split-Path -Parent $PSScriptRoot
if ($Apps.Count -eq 1 -and $Apps[0] -match ',') { $Apps = $Apps[0] -split ',' } # from the scheduled task's command line
if (-not $Apps.Count) { $Apps = @("$here|8080") }

if ($Uninstall) { Unregister-ScheduledTask -TaskName $task -Confirm:$false; Write-Host 'Switched off. Grinder no longer reads Outlook.'; exit 0 }

# ---- the key each copy of Grinder expects (kept in its .env.napi, never shown) ----
function Get-Setting([string]$file, [string]$name) {
  $line = [IO.File]::ReadAllLines($file) | Where-Object { $_ -match "^$name=" } | Select-Object -First 1
  if ($line) { $line.Substring($name.Length + 1).Trim().Trim('"') } else { '' }
}
$targets = foreach ($a in $Apps) {
  $folder, $port = $a -split '\|'
  $file = Join-Path $folder '.env.napi'
  if (-not (Test-Path -LiteralPath $file)) { throw "No .env.napi in $folder" }
  if ($Install -and -not (Get-Setting $file 'MAIL_SYNC_KEY')) {
    $bytes = New-Object byte[] 32; $rng = [Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes)
    $key = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    [IO.File]::AppendAllText($file, "`n# Lets scripts/outlook-sync.ps1 hand over emails from Outlook on this computer`nMAIL_SYNC_KEY=$key`n", (New-Object Text.UTF8Encoding $false))
    Write-Host "Key created for $folder. Start that app again so it knows the key."
  }
  [pscustomobject]@{ Url = "http://localhost:$port/api/mail"; Key = (Get-Setting $file 'MAIL_SYNC_KEY'); Name = "localhost:$port" }
}

if ($Install) {
  $arg = "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Apps `"$($Apps -join ',')`""
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arg
  $every = New-ScheduledTaskTrigger -Once -At (Get-Date).Date.AddMinutes(10) -RepetitionInterval (New-TimeSpan -Hours 3)
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew
  $who = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $task -Action $action -Trigger $every -Settings $settings -Principal $who -Description 'Hands new Outlook emails to Grinder so replies to applications update the tracker. Reads only.' -Force | Out-Null
  Write-Host 'Switched on: Outlook is read every 3 hours while you are signed in to Windows.'
  exit 0
}

# ---- which copies are up, and since when they need emails ----
$ready = @()
foreach ($t in $targets) {
  if (-not $t.Key) { Write-Host "$($t.Name): no key yet; run with -Install first."; continue }
  try {
    $r = Invoke-RestMethod -Uri $t.Url -Headers @{ Authorization = "Bearer $($t.Key)" } -TimeoutSec 120
    # Two days' overlap: emails already handled are skipped by the app.
    $since = if ($Days) { (Get-Date).AddDays(-$Days) } elseif ($r.last) { ([datetime]$r.last).ToLocalTime().AddDays(-2) } else { (Get-Date).AddDays(-365) }
    $ready += [pscustomobject]@{ App = $t; Since = $since }
  } catch { Write-Host "$($t.Name): skipped ($($_.Exception.Message))" }
}
if (-not $ready.Count) { exit 1 }
$from = ($ready | Sort-Object Since | Select-Object -First 1).Since

$seenFile = Join-Path $env:LOCALAPPDATA 'Grinder\outlook-mailboxes.txt'
$seen = @{} # mailbox -> day it was first read
if (Test-Path -LiteralPath $seenFile) { foreach ($l in Get-Content -LiteralPath $seenFile -Encoding UTF8) { $n, $d = $l -split '\|'; if ($n) { $seen[$n] = $(if ($d) { $d } else { '2000-01-01' }) } } }
$settled = (Get-Date).AddDays(-3).ToString('yyyy-MM-dd')

# ---- read Outlook ----
$wasOpen = [bool](Get-Process OUTLOOK -ErrorAction SilentlyContinue)
$outlook = New-Object -ComObject Outlook.Application
try {
  $ns = $outlook.GetNamespace('MAPI')
  $ns.Logon($null, $null, $false, $false) # the default profile, no window
  if (-not $wasOpen) { try { $ns.SendAndReceive($false) } catch { }; Start-Sleep -Seconds 60 } # let new emails arrive
  $mails = New-Object Collections.Generic.List[object]
  function Read-Folder($folder, [string]$filter, [bool]$new) {
    foreach ($m in $folder.Items.Restrict($filter)) {
      if ($m.Class -ne 43) { continue } # emails only
      try {
        $id = ''; try { $id = $m.PropertyAccessor.GetProperty('http://schemas.microsoft.com/mapi/proptag/0x1035001F') } catch { }
        $body = [string]$m.Body; if ($body.Length -gt 8000) { $body = $body.Substring(0, 8000) }
        $subject = [string]$m.Subject; if ($subject.Length -gt 900) { $subject = $subject.Substring(0, 900) }
        $name = [string]$m.SenderName; if ($name.Length -gt 290) { $name = $name.Substring(0, 290) }
        $addr = [string]$m.SenderEmailAddress; if ($addr.Length -gt 300) { $addr = $addr.Substring(0, 300) }
        $mails.Add([pscustomobject]@{ id = $(if ($id) { $id } else { $m.EntryID }); from = $name; address = $addr; subject = $subject; body = $body; received = $m.ReceivedTime.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ'); new = $new })
      } catch { } # an email Outlook cannot open is skipped
    }
    foreach ($f in $folder.Folders) { Read-Folder $f $filter $new }
  }
  foreach ($store in $ns.Stores) {
    $new = -not $seen[$store.DisplayName] -or $seen[$store.DisplayName] -gt $settled
    $start = if ($new -and -not $Days) { (Get-Date).AddDays(-365) } else { $from }
    $filter = "@SQL=""urn:schemas:httpmail:datereceived"" >= '$($start.ToUniversalTime().ToString('yyyy-MM-dd HH:mm'))'"
    $before = $mails.Count; $opened = $false
    foreach ($kind in 6, 23) { try { $box = $store.GetDefaultFolder($kind); if ($kind -eq 6) { $opened = $true }; Read-Folder $box $filter $new } catch { } } # inbox (with its folders) and junk
    if (-not $opened) { continue } # e.g. iCloud, which only holds calendars and contacts here
    # The 3 days start once the first emails have arrived.
    if ($mails.Count -gt $before -and -not $seen[$store.DisplayName]) { $seen[$store.DisplayName] = (Get-Date).ToString('yyyy-MM-dd') }
    Write-Host "$($store.DisplayName): $($mails.Count - $before) emails since $($start.ToString('d MMM yyyy'))$(if ($new) { ' (new mailbox: reading its past year)' })"
  }
} finally {
  if (-not $wasOpen) { $outlook.Quit() }
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($outlook)
}

# ---- hand them over, 50 at a time ----
foreach ($r in $ready) {
  $mine = @($mails | Where-Object { $_.new -or [datetime]::Parse($_.received).ToUniversalTime() -ge $r.Since.ToUniversalTime() } | Sort-Object received)
  $found = @(); $late = 0
  for ($i = 0; $i -eq 0 -or $i -lt $mine.Count; $i += 50) {
    $batch = @($mine | Select-Object -Skip $i -First 50 -Property id, from, address, subject, body, received)
    $json = ConvertTo-Json -Depth 5 -Compress @{ mails = $batch; dry = [bool]$DryRun; done = ($i + 50 -ge $mine.Count) }
    $res = Invoke-RestMethod -Method Post -Uri $r.App.Url -Headers @{ Authorization = "Bearer $($r.App.Key)" } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 900
    $found += @($res.results); $late += $res.unanswered
  }
  $sure = @($found | Where-Object { $_.state -eq 'applied' }); $ask = @($found | Where-Object { $_.state -eq 'review' })
  Write-Host "$($r.App.Name): $($mine.Count) emails checked, $($sure.Count) clear, $($ask.Count) to check by hand, $late now unanswered$(if ($DryRun) { ' (trial run: nothing saved)' })"
  if ($DryRun) { $found | ForEach-Object { '  {0,-8} {1,-9} {2} | {3} | {4} | {5} -> {6}' -f $_.state, $_.kind, ([string]$_.received).Substring(0, 10), "$($_.company) ($($_.position))", $_.sender, $_.subject, $(if ($_.after) { ($_.after | ConvertTo-Json -Compress) } else { '-' }) } }
}
if (-not $DryRun -and $seen.Count) {
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $seenFile) | Out-Null
  [IO.File]::WriteAllLines($seenFile, [string[]]@($seen.Keys | Sort-Object | ForEach-Object { "$_|$($seen[$_])" }))
}

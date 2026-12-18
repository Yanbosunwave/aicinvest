# Install a per-user task without storing a password or any model key.
param([switch]$RepairLauncher)
$ErrorActionPreference = 'Stop'
$taskName = 'AICInvest-PublicQuotes'
$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
$python = (Get-Command python.exe).Source
$entry = Join-Path $PSScriptRoot 'launch.py'
$hostPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
# The scheduler returned 0x800736B1 for pythonw.exe. Run the same public job via the console interpreter.
$exe = $python.Replace("'","''")
$file = $entry.Replace("'","''")
$arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -Command "& ''' + $exe + ''' ''' + $file + ''' --scheduled; exit $LASTEXITCODE"'
$action = New-ScheduledTaskAction -Execute $hostPath -WorkingDirectory $PSScriptRoot -Argument $arguments
if ($RepairLauncher) {
    if (-not $existing -or $existing.State -ne 'Ready' -or $existing.Actions.Count -ne 1 -or
        $existing.Actions[0].WorkingDirectory -ne $PSScriptRoot -or
        $existing.Actions[0].Execute -ne (Get-Command pythonw.exe).Source -or
        $existing.Actions[0].Arguments -ne ('"'+$entry+'" --scheduled')) {
        throw 'Cannot identify an idle original launcher for this checkout.'
    }
    Set-ScheduledTask -TaskName $taskName -Action $action | Out-Null
    $updated = Get-ScheduledTask -TaskName $taskName
    if ($updated.Actions[0].Arguments -ne $arguments -or $updated.Triggers.Count -ne $existing.Triggers.Count) {
        throw 'Check scheduled task configuration.'
    }
    Get-ScheduledTaskInfo -TaskName $taskName | Select-Object NextRunTime,LastTaskResult
    return
}
if ($existing) { throw 'AICInvest-PublicQuotes already exists. No existing task was changed.' }
$times = '06:30','07:00','07:35','08:00','16:30','19:30','20:00','20:30'
$triggers = foreach ($t in $times) { New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At $t }
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 19)
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'AIC Invest local public research snapshots only'
Get-ScheduledTaskInfo -TaskName $taskName | Select-Object NextRunTime,LastTaskResult

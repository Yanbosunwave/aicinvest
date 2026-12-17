# Install a per-user task without storing a password or any model key.
$ErrorActionPreference = 'Stop'
$taskName = 'AICInvest-PublicQuotes'
if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    throw 'AICInvest-PublicQuotes already exists. No existing task was changed.'
}
$python = (Get-Command pythonw.exe).Source
$entry = Join-Path $PSScriptRoot 'launch.py'
$action = New-ScheduledTaskAction -Execute $python -WorkingDirectory $PSScriptRoot -Argument ('"'+$entry+'" --scheduled')
$times = '06:30','07:00','07:35','08:00','16:30','19:30','20:00','20:30'
$triggers = foreach ($t in $times) { New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At $t }
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 19)
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description 'AIC Invest local public research snapshots only'
Get-ScheduledTaskInfo -TaskName $taskName | Select-Object NextRunTime,LastTaskResult

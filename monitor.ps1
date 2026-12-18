# Per-user public loop. No model credentials, broker connection or additional billing.
$ErrorActionPreference = 'Stop'
$name = 'AICInvest-Monitor'
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
    throw 'AICInvest-Monitor already exists. No task changed.'
}
$python = (Get-Command python.exe).Source.Replace("'","''")
$file = (Join-Path $PSScriptRoot 'launch.py').Replace("'","''")
$hostPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$argsText = '-NoProfile -NonInteractive -WindowStyle Hidden -Command "& ''' + $python + ''' ''' + $file + ''' --public-only --monitor --port 8766; exit $LASTEXITCODE"'
$action = New-ScheduledTaskAction -Execute $hostPath -WorkingDirectory $PSScriptRoot -Argument $argsText
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2)
Register-ScheduledTask -TaskName $name -Action $action -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $user) -Settings $settings -Principal $principal -Description 'AIC Invest public local monitor only'
Start-ScheduledTask -TaskName $name

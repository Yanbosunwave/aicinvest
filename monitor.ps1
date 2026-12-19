# Unified loopback desk. The task arguments never include credentials.
param([switch]$UpdateExisting)
$ErrorActionPreference = 'Stop'
$name = 'AICInvest-Monitor'
$existing = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if ($existing -and -not $UpdateExisting) {
    throw 'AICInvest-Monitor already exists. No task changed.'
}
$python = (Get-Command python.exe).Source.Replace("'","''")
$file = (Join-Path $PSScriptRoot 'launch.py').Replace("'","''")
$hostPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$argsText = '-NoProfile -NonInteractive -WindowStyle Hidden -Command "& ''' + $python + ''' ''' + $file + ''' --monitor --port 8766; exit $LASTEXITCODE"'
$action = New-ScheduledTaskAction -Execute $hostPath -WorkingDirectory $PSScriptRoot -Argument $argsText
if ($UpdateExisting) {
    if (-not $existing -or $existing.Actions.Count -ne 1 -or $existing.Actions[0].Execute -ne $hostPath -or
        $existing.Actions[0].WorkingDirectory -ne $PSScriptRoot -or
        $existing.Actions[0].Arguments -ne $argsText.Replace(' --monitor',' --public-only --monitor')) {
        throw 'Expected the original public monitor for this checkout.'
    }
    $old = $existing.Actions[0]
    Stop-ScheduledTask -TaskName $name
    try {
        Start-Sleep -Seconds 3
        if (Get-NetTCPConnection -LocalPort 8766 -State Listen -ErrorAction SilentlyContinue) {throw '8766 still in use'}
        Set-ScheduledTask -TaskName $name -Action $action | Out-Null
        Start-ScheduledTask -TaskName $name
        for ($i=0; $i -lt 25; $i++) {
            Start-Sleep -Seconds 2
            try { $desk = Invoke-RestMethod -Uri 'http://127.0.0.1:8766/api/desk' -TimeoutSec 8 } catch { continue }
            if ($desk.modelSettings.enabled) { Write-Output 'Unified desk ready'; return }
        }
        throw 'New service unavailable'
    } catch {
        Stop-ScheduledTask -TaskName $name
        Set-ScheduledTask -TaskName $name -Action $old | Out-Null
        Start-ScheduledTask -TaskName $name
        throw
    }
}
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2)
Register-ScheduledTask -TaskName $name -Action $action -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $user) -Settings $settings -Principal $principal -Description 'AIC Invest local monitor and research desk'
Start-ScheduledTask -TaskName $name

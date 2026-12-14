$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
# Discovery returns metadata only. Native artwork is read on demand.
$apps = @()
try {
    $apps = @(Get-StartApps -ErrorAction Stop | Where-Object { $_.Name -and $_.AppID } | ForEach-Object {
        [PSCustomObject]@{ name = [string]$_.Name; appId = [string]$_.AppID }
    })
} catch {
    $apps = @()
}
if (-not $apps.Count) {
    $shell = $null; $folder = $null; $items = $null
    try {
        $shell = New-Object -ComObject Shell.Application
        $folder = $shell.Namespace('shell:AppsFolder')
        if ($null -ne $folder) {
            $items = $folder.Items()
            $list = New-Object System.Collections.Generic.List[object]
            foreach ($entry in $items) {
                if ($entry.Name -and $entry.Path) {
                    [void]$list.Add([PSCustomObject]@{ name = [string]$entry.Name; appId = [string]$entry.Path })
                }
            }
            $apps = $list.ToArray()
        }
    } finally {
        if ($null -ne $items) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($items) }
        if ($null -ne $folder) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($folder) }
        if ($null -ne $shell) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($shell) }
    }
}
ConvertTo-Json -InputObject @($apps) -Depth 3 -Compress

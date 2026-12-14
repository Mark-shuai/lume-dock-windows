$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$seen = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
try {
    foreach ($proc in [System.Diagnostics.Process]::GetProcesses()) {
        try {
            $mod = $proc.MainModule
            if ($mod -and $mod.FileName) { [void]$seen.Add([string]$mod.FileName) }
        } catch {
        } finally {
            try { $proc.Dispose() } catch {}
        }
    }
} catch {}
if ($seen.Count -eq 0) {
    try {
        foreach ($entry in @(Get-CimInstance Win32_Process -Property ExecutablePath -ErrorAction Stop)) {
            if ($entry.ExecutablePath) { [void]$seen.Add([string]$entry.ExecutablePath) }
        }
    } catch {}
}
$paths = New-Object 'System.Collections.Generic.List[string]'
foreach ($p in $seen) { [void]$paths.Add($p) }
$paths.Sort([StringComparer]::OrdinalIgnoreCase)
ConvertTo-Json -InputObject @($paths.ToArray()) -Compress

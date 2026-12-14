# LumeMediaSession helper
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

$script:MediaReady = $false
$script:AsTaskGeneric = $null
$script:SessionManagerType = $null

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $script:AsTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  })[0]
  $script:SessionManagerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
  if ($script:AsTaskGeneric -and $script:SessionManagerType) { $script:MediaReady = $true }
} catch {
  $script:MediaReady = $false
}

function Invoke-WinRtAsync($WinRtTask, $ResultType) {
  $netTask = $script:AsTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
  if (-not $netTask.Wait(4000)) { throw 'WinRT timeout' }
  return $netTask.Result
}

function Get-MediaSnapshot([string]$Action) {
  if (-not $script:MediaReady) {
    return @{ available = $false; active = $false; title = ''; artist = ''; status = 'Unavailable' }
  }
  $manager = Invoke-WinRtAsync ($script:SessionManagerType::RequestAsync()) $script:SessionManagerType
  if ($null -eq $manager) {
    return @{ available = $true; active = $false; title = ''; artist = ''; status = 'Idle' }
  }
  $session = $manager.GetCurrentSession()
  if ($null -eq $session) {
    return @{ available = $true; active = $false; title = ''; artist = ''; status = 'Idle' }
  }
  if ($Action -eq 'play-pause') { [void](Invoke-WinRtAsync ($session.TryTogglePlayPauseAsync()) ([bool])) }
  elseif ($Action -eq 'previous') { [void](Invoke-WinRtAsync ($session.TrySkipPreviousAsync()) ([bool])) }
  elseif ($Action -eq 'next') { [void](Invoke-WinRtAsync ($session.TrySkipNextAsync()) ([bool])) }

  $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
  $props = Invoke-WinRtAsync ($session.TryGetMediaPropertiesAsync()) $propsType
  $info = $session.GetPlaybackInfo()
  $status = if ($info -and $info.PlaybackStatus) { $info.PlaybackStatus.ToString() } else { 'Idle' }
  $title = if ($props -and $props.Title) { [string]$props.Title } else { '' }
  $artist = if ($props -and $props.Artist) { [string]$props.Artist } else { '' }
  $active = [bool]($title.Trim().Length -gt 0 -or $status -eq 'Playing' -or $status -eq 'Paused')
  return @{
    available = $true
    active = $active
    title = $title.Trim()
    artist = $artist.Trim()
    status = $status
  }
}

while ($null -ne ($line = [Console]::ReadLine())) {
  $cmd = $line.Trim()
  if ($cmd -notin @('probe', 'play-pause', 'previous', 'next')) { continue }
  try {
    $snap = Get-MediaSnapshot $cmd
    [Console]::WriteLine((ConvertTo-Json -InputObject $snap -Compress))
    [Console]::Out.Flush()
  } catch {
    [Console]::WriteLine('{"available":false,"active":false,"title":"","artist":"","status":"Unavailable"}')
    [Console]::Out.Flush()
  }
}

; Lume Dock NSIS hooks: auto-relaunch after silent in-app update & clean up on uninstall
!macro NSIS_HOOK_POSTINSTALL
  IfSilent 0 +2
    Exec '"$INSTDIR\Lume Dock.exe"'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\lnkfile\shell\LumeDockAdd"
  DeleteRegKey HKCU "Software\Classes\InternetShortcut\shell\LumeDockAdd"
  DeleteRegKey HKCU "Software\Classes\lnkfile\shell\LumeDock"
  DeleteRegKey HKCU "Software\Classes\InternetShortcut\shell\LumeDock"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Lume Dock"
  DeleteRegKey HKCU "Software\lumedock"
  nsExec::ExecToLog 'schtasks.exe /Delete /TN "LumeDockAutoStart" /F'
!macroend

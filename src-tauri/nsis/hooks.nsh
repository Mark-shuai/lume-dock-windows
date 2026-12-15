; Lume Dock NSIS hooks: clean up per-user registry integrations on uninstall
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\lnkfile\shell\LumeDockAdd"
  DeleteRegKey HKCU "Software\Classes\InternetShortcut\shell\LumeDockAdd"
  DeleteRegKey HKCU "Software\Classes\lnkfile\shell\LumeDock"
  DeleteRegKey HKCU "Software\Classes\InternetShortcut\shell\LumeDock"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Lume Dock"
  DeleteRegKey HKCU "Software\lumedock"
  nsExec::ExecToLog 'schtasks.exe /Delete /TN "LumeDockAutoStart" /F'
!macroend

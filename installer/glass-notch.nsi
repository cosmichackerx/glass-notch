!include "MUI2.nsh"

!define APP_NAME "Glass Notch"
!define APP_EXE "GlassNotch.exe"
!define APP_VERSION "1.1.0"
!define APP_PUBLISHER "Glass Notch"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\GlassNotch"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "..\dist\GlassNotch-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\GlassNotch"
InstallDirRegKey HKCU "Software\GlassNotch" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ManifestDPIAware true

!define MUI_ICON "..\assets\glass-notch.ico"
!define MUI_UNICON "..\assets\glass-notch.ico"
!define MUI_ABORTWARNING

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Launch Glass Notch"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "Glass Notch" SecMain
  SetOutPath "$INSTDIR"
  File "..\dist\portable\GlassNotch.exe"
  File "..\assets\glass-notch.ico"

  WriteRegStr HKCU "Software\GlassNotch" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\glass-notch.ico"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1

  CreateDirectory "$SMPROGRAMS\Glass Notch"
  CreateShortcut "$SMPROGRAMS\Glass Notch\Glass Notch.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\glass-notch.ico"
  CreateShortcut "$SMPROGRAMS\Glass Notch\Uninstall.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\Glass Notch.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\glass-notch.ico"

  WriteUninstaller "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  ExecWait 'taskkill /F /IM ${APP_EXE}'
  Delete "$SMPROGRAMS\Glass Notch\Glass Notch.lnk"
  Delete "$SMPROGRAMS\Glass Notch\Uninstall.lnk"
  RMDir "$SMPROGRAMS\Glass Notch"
  Delete "$DESKTOP\Glass Notch.lnk"

  Delete "$INSTDIR\GlassNotch.exe"
  Delete "$INSTDIR\glass-notch.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${UNINSTALL_KEY}"
  DeleteRegKey HKCU "Software\GlassNotch"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "GlassNotch"
SectionEnd

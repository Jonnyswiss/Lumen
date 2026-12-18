; Installationsprogramm für Lumen unter Windows (NSIS).
; Bauen: makensis /DQUELLE=<Ordner mit Lumen.exe> /DVERSION=<x.y.z> /DAUSGABE=<Lumen-Windows-Setup.exe> lumen.nsi
; Installiert für alle Konten nach «C:\Program Files\Lumen» (nur mit Administratorrechten änderbar),
; meldet Lumen als Browser bei Windows an und legt Verknüpfungen an.
Unicode true
SetCompressor /SOLID lzma
RequestExecutionLevel admin
ManifestDPIAware true

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define NAME "Lumen"
!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\Lumen"
!define CLIENT "Software\Clients\StartMenuInternet\Lumen"
!define DEINST "Lumen deinstallieren.exe"

Name "${NAME}"
OutFile "${AUSGABE}"
InstallDir "$PROGRAMFILES64\Lumen"
BrandingText "Lumen ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Lumen"
VIAddVersionKey "FileDescription" "Lumen installieren"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Lumen"
VIAddVersionKey "LegalCopyright" "Lumen"

!define MUI_ICON "..\Lumen.ico"
!define MUI_UNICON "..\Lumen.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Willkommen bei Lumen"
!define MUI_WELCOMEPAGE_TEXT "Lumen ist ein geschützter Browser mit Tagebuch, Bibel und vielen Werkzeugen. Alles läuft auf diesem PC, nichts wird an Lumen gesendet.$\r$\n$\r$\nLumen wird für alle Konten auf diesem PC installiert. Danach richtest du Lumen beim ersten Start in wenigen Schritten ein.$\r$\n$\r$\nTipp: Die Person am PC sollte ein Standardkonto benutzen. Das Administratorkonto hält die Vertrauensperson."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Lumen jetzt starten"
!define MUI_FINISHPAGE_RUN_FUNCTION StarteLumen

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Lumen braucht ein 64-Bit-Windows (Windows 10 oder 11)."
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

; Lumen im Konto der angemeldeten Person starten, nicht mit den Rechten des Installationsprogramms
Function StarteLumen
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\Lumen.exe"'
FunctionEnd

; Laufendes Lumen aus dem Programmordner beenden (der Wächter läuft aus einer eigenen Kopie und bleibt)
!macro LumenBeenden
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "Get-Process -Name Lumen -ErrorAction SilentlyContinue | Where-Object { $$_.Path -and $$_.Path.StartsWith('$INSTDIR\', [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force"`
  Pop $0
  Sleep 1500
!macroend

Section "Lumen"
  SetShellVarContext all
  !insertmacro LumenBeenden
  ; alte Dateien entfernen, damit nichts von früheren Versionen liegen bleibt
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "${QUELLE}\*.*"
  WriteUninstaller "$INSTDIR\${DEINST}"

  CreateShortcut "$SMPROGRAMS\Lumen.lnk" "$INSTDIR\Lumen.exe" "" "$INSTDIR\Lumen.exe" 0
  CreateShortcut "$DESKTOP\Lumen.lnk" "$INSTDIR\Lumen.exe" "" "$INSTDIR\Lumen.exe" 0

  ; Eintrag in «Apps & Features»
  WriteRegStr HKLM "${UNINST}" "DisplayName" "Lumen"
  WriteRegStr HKLM "${UNINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINST}" "Publisher" "Lumen"
  WriteRegStr HKLM "${UNINST}" "DisplayIcon" "$INSTDIR\Lumen.exe,0"
  WriteRegStr HKLM "${UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINST}" "UninstallString" '"$INSTDIR\${DEINST}"'
  WriteRegStr HKLM "${UNINST}" "QuietUninstallString" '"$INSTDIR\${DEINST}" /S'
  WriteRegDWORD HKLM "${UNINST}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINST}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKLM "${UNINST}" "EstimatedSize" $0

  ; Lumen als Browser anmelden (erscheint unter Einstellungen → Apps → Standard-Apps)
  WriteRegStr HKLM "Software\Classes\LumenURL" "" "Lumen-Webadresse"
  WriteRegStr HKLM "Software\Classes\LumenURL" "URL Protocol" ""
  WriteRegStr HKLM "Software\Classes\LumenURL\DefaultIcon" "" "$INSTDIR\Lumen.exe,0"
  WriteRegStr HKLM "Software\Classes\LumenURL\shell\open\command" "" '"$INSTDIR\Lumen.exe" "%1"'
  WriteRegStr HKLM "Software\Classes\LumenHTML" "" "Lumen-Dokument"
  WriteRegStr HKLM "Software\Classes\LumenHTML\DefaultIcon" "" "$INSTDIR\Lumen.exe,0"
  WriteRegStr HKLM "Software\Classes\LumenHTML\shell\open\command" "" '"$INSTDIR\Lumen.exe" "%1"'
  WriteRegStr HKLM "${CLIENT}" "" "Lumen"
  WriteRegStr HKLM "${CLIENT}\DefaultIcon" "" "$INSTDIR\Lumen.exe,0"
  WriteRegStr HKLM "${CLIENT}\shell\open\command" "" '"$INSTDIR\Lumen.exe"'
  WriteRegStr HKLM "${CLIENT}\Capabilities" "ApplicationName" "Lumen"
  WriteRegStr HKLM "${CLIENT}\Capabilities" "ApplicationDescription" "Der Browser, der auf deiner Seite steht."
  WriteRegStr HKLM "${CLIENT}\Capabilities" "ApplicationIcon" "$INSTDIR\Lumen.exe,0"
  WriteRegStr HKLM "${CLIENT}\Capabilities\URLAssociations" "http" "LumenURL"
  WriteRegStr HKLM "${CLIENT}\Capabilities\URLAssociations" "https" "LumenURL"
  WriteRegStr HKLM "${CLIENT}\Capabilities\FileAssociations" ".htm" "LumenHTML"
  WriteRegStr HKLM "${CLIENT}\Capabilities\FileAssociations" ".html" "LumenHTML"
  WriteRegStr HKLM "${CLIENT}\Capabilities\StartMenu" "StartMenuInternet" "Lumen"
  WriteRegStr HKLM "Software\RegisteredApplications" "Lumen" "${CLIENT}\Capabilities"
  ; Windows über die neue Anmeldung informieren
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Function un.onInit
  SetRegView 64
  ; Ist der Schutz eingerichtet, entfernt nur der Wächter Lumen (nach dem Antrag mit Code der Vertrauensperson)
  ReadEnvStr $1 "ProgramData"
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/LUMENFREIGABE" $2
  ${If} ${Errors}
  ${AndIf} ${FileExists} "$1\Lumen\settings.json"
    MessageBox MB_ICONINFORMATION "Lumen ist geschützt und lässt sich hier nicht entfernen.$\r$\n$\r$\nSo geht es: In Lumen unter Einstellungen → Schutz den Antrag zum Entfernen stellen. Nach 24 Stunden bestätigt die Vertrauensperson mit ihrem Freigabe-Code, dann entfernt sich Lumen selbst. Die Vertrauensperson kann den Schutz auch in den Einstellungen aufheben."
    Abort
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext all
  !insertmacro LumenBeenden
  Delete "$SMPROGRAMS\Lumen.lnk"
  Delete "$DESKTOP\Lumen.lnk"
  DeleteRegKey HKLM "${UNINST}"
  DeleteRegKey HKLM "${CLIENT}"
  DeleteRegKey HKLM "Software\Classes\LumenURL"
  DeleteRegKey HKLM "Software\Classes\LumenHTML"
  DeleteRegValue HKLM "Software\RegisteredApplications" "Lumen"
  RMDir /r "$INSTDIR"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

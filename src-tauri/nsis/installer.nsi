Unicode true
ManifestDPIAware true
ManifestDPIAwareness PerMonitorV2

!if "{{compression}}" == "none"
  SetCompress off
!else
  SetCompressor /SOLID "{{compression}}"
!endif

{{#if signed_plugins_path}}
!addplugindir "{{signed_plugins_path}}"
{{/if}}

!include MUI2.nsh
!include WinMessages.nsh
!include FileFunc.nsh
!include x64.nsh
!include WordFunc.nsh
!include "utils.nsh"
!include "FileAssociation.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"
!include "Win\RestartManager.nsh"
!include "StrFunc.nsh"
${StrCase}
${StrLoc}

{{#if installer_hooks}}
!include "{{installer_hooks}}"
{{/if}}

!define WEBVIEW2APPGUID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define MANUFACTURER "{{manufacturer}}"
!define PRODUCTNAME "{{product_name}}"
!define VERSION "{{version}}"
!define VERSIONWITHBUILD "{{version_with_build}}"
!define HOMEPAGE "{{homepage}}"
!define INSTALLMODE "{{install_mode}}"
!define LICENSE "{{license}}"
!define INSTALLERICON "{{installer_icon}}"
!define SIDEBARIMAGE "{{sidebar_image}}"
!define HEADERIMAGE "{{header_image}}"
!define UNINSTALLERICON "{{uninstaller_icon}}"
!define UNINSTALLERHEADERIMAGE "{{uninstaller_header_image}}"
!define MAINBINARYNAME "{{main_binary_name}}"
!define MAINBINARYSRCPATH "{{main_binary_path}}"
!define BUNDLEID "{{bundle_id}}"
!define COPYRIGHT "{{copyright}}"
!define OUTFILE "{{out_file}}"
!define ARCH "{{arch}}"
!define ADDITIONALPLUGINSPATH "{{additional_plugins_path}}"
!define ALLOWDOWNGRADES "{{allow_downgrades}}"
!define DISPLAYLANGUAGESELECTOR "{{display_language_selector}}"
!define INSTALLWEBVIEW2MODE "{{install_webview2_mode}}"
!define WEBVIEW2INSTALLERARGS "{{webview2_installer_args}}"
!define WEBVIEW2BOOTSTRAPPERPATH "{{webview2_bootstrapper_path}}"
!define WEBVIEW2INSTALLERPATH "{{webview2_installer_path}}"
!define MINIMUMWEBVIEW2VERSION "{{minimum_webview2_version}}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}"
!define MANUKEY "Software\${MANUFACTURER}"
!define MANUPRODUCTKEY "${MANUKEY}\${PRODUCTNAME}"
!define UNINSTALLERSIGNCOMMAND "{{uninstaller_sign_cmd}}"
!define ESTIMATEDSIZE "{{estimated_size}}"
!define STARTMENUFOLDER "{{start_menu_folder}}"

; Win32 visual constants for dark IObit-grade theming
!define /ifndef SS_BITMAP            0x0000000E
!define /ifndef SS_REALSIZECONTROL   0x00000040
!define /ifndef SS_NOTIFY            0x00000100
!define /ifndef IDC_HAND             32649
!define /ifndef PBM_SETBARCOLOR      0x0409
!define /ifndef PBM_SETBKCOLOR       0x2001
!define /ifndef LVM_SETBKCOLOR       0x1001
!define /ifndef LVM_SETTEXTCOLOR     0x1024
!define /ifndef LVM_SETTEXTBKCOLOR   0x1026
!define /ifndef WS_EX_LAYOUTRTL      0x00400000

; Palette (RGB for SetCtlColors, BGR 0x00BBGGRR for SendMessage / DWM)
!define SHANI_BG_RGB      0x0C0C10
!define SHANI_CARD_RGB    0x16161E
!define SHANI_TEXT_RGB    0xF4F4F6
!define SHANI_MUTED_RGB   0x9898A8
!define SHANI_ACCENT_RGB  0xE50914
!define SHANI_BG_BGR      0x00100C0C
!define SHANI_CARD_BGR    0x001E1616
!define SHANI_TRACK_BGR   0x00241C1C
!define SHANI_TEXT_BGR    0x00F6F4F4
!define SHANI_ACCENT_BGR  0x001409E5
!define SHANI_BORDER_BGR  0x00282020

Var PassiveMode
Var UpdateMode
Var NoShortcutMode
Var WixMode
Var OldMainBinaryName
Var AppStartMenuFolder

; Setup UI state
Var OptDesktopShortcut
Var OptStartMenuShortcut
Var OptCustomizeOpen
Var SetupDialog
Var SetupHeroBmp
Var SetupBtnInstall
Var SetupBtnCancel
Var SetupChkDesktop
Var SetupChkStartMenu
Var SetupLblDesktop
Var SetupLblStartMenu
Var SetupBtnCustomize
Var SetupPathBox
Var SetupBtnBrowse
Var SetupScopeBtn
Var SetupStatusLabel
Var SetupHintLabel
Var FinishDialog
Var FinishHeroBmp
Var FinishBtnLaunch
Var FinishBtnClose
Var HeroImageHandle
Var InstallBtnImageHandle
Var LaunchBtnImageHandle
Var FontTitle
Var FontSub
Var FontBtn
Var FontSmall

Name "${PRODUCTNAME}"
BrandingText "${COPYRIGHT}"
OutFile "${OUTFILE}"

!define PLACEHOLDER_INSTALL_DIR "placeholder\${PRODUCTNAME}"
InstallDir "${PLACEHOLDER_INSTALL_DIR}"

VIProductVersion "${VERSIONWITHBUILD}"
VIAddVersionKey "ProductName" "${PRODUCTNAME}"
VIAddVersionKey "FileDescription" "${PRODUCTNAME} Installer"
VIAddVersionKey "LegalCopyright" "${COPYRIGHT}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!addplugindir "${ADDITIONALPLUGINSPATH}"

!if "${UNINSTALLERSIGNCOMMAND}" != ""
  !uninstfinalize '${UNINSTALLERSIGNCOMMAND}'
!endif

!if "${INSTALLMODE}" == "perMachine"
  RequestExecutionLevel admin
!endif
!if "${INSTALLMODE}" == "currentUser"
  RequestExecutionLevel user
!endif
!if "${INSTALLMODE}" == "both"
  !define MULTIUSER_MUI
  !define MULTIUSER_INSTALLMODE_INSTDIR "${PRODUCTNAME}"
  !define MULTIUSER_INSTALLMODE_COMMANDLINE
  !if "${ARCH}" == "x64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !else if "${ARCH}" == "arm64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !endif
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_KEY "${UNINSTKEY}"
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_VALUENAME "CurrentUser"
  !define MULTIUSER_INSTALLMODEPAGE_SHOWUSERNAME
  !define MULTIUSER_INSTALLMODE_FUNCTION RestorePreviousInstallLocation
  !define MULTIUSER_EXECUTIONLEVEL Highest
  !include MultiUser.nsh
!endif

!if "${INSTALLERICON}" != ""
  !define MUI_ICON "${INSTALLERICON}"
!endif
!if "${UNINSTALLERICON}" != ""
  !define MUI_UNICON "${UNINSTALLERICON}"
!endif

!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "${MANUPRODUCTKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Installer Language"

!define MUI_CUSTOMFUNCTION_GUIINIT ShaniFlixGuiInit
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.ShaniFlixGuiInit

; -------------------------------------------------------------------
; Dark Window & Chrome Helpers
; -------------------------------------------------------------------
Function ApplyDarkFrame
  Exch $0
  ; Windows 10/11 Immersive Dark Mode titlebar + Windows 11 Obsidian Caption
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 35, *i ${SHANI_BG_BGR}, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 36, *i ${SHANI_TEXT_BGR}, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 34, *i ${SHANI_BORDER_BGR}, i 4)'
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  Pop $0
FunctionEnd

Function ShaniFlixGuiInit
  Push $HWNDPARENT
  Call ApplyDarkFrame

  ; Create crisp modern Segoe UI fonts
  CreateFont $FontTitle "Segoe UI" 13 700
  CreateFont $FontSub   "Segoe UI" 9 400
  CreateFont $FontBtn   "Segoe UI" 10 600
  CreateFont $FontSmall "Segoe UI" 8 400

  ; Hide noisy default branding text and bottom divider line
  GetDlgItem $0 $HWNDPARENT 1028
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1256
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1035
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1039
  ShowWindow $0 ${SW_HIDE}
FunctionEnd

Function un.ShaniFlixGuiInit
  Push $HWNDPARENT
  Call un.ApplyDarkFrame

  CreateFont $FontTitle "Segoe UI" 13 700
  CreateFont $FontSub   "Segoe UI" 9 400

  GetDlgItem $0 $HWNDPARENT 1028
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1256
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1035
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1039
  ShowWindow $0 ${SW_HIDE}

  GetDlgItem $0 $HWNDPARENT 1034
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_CARD_RGB}
  GetDlgItem $0 $HWNDPARENT 1037
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_CARD_RGB}
  SendMessage $0 ${WM_SETFONT} $FontTitle 1
  GetDlgItem $0 $HWNDPARENT 1038
  SetCtlColors $0 ${SHANI_MUTED_RGB} ${SHANI_CARD_RGB}
  SendMessage $0 ${WM_SETFONT} $FontSub 1
FunctionEnd

Function un.ApplyDarkFrame
  Exch $0
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 35, *i ${SHANI_BG_BGR}, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 36, *i ${SHANI_TEXT_BGR}, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p r0, i 34, *i ${SHANI_BORDER_BGR}, i 4)'
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  Pop $0
FunctionEnd

Function HideStandardChrome
  ; Hide outer Back / Next / Cancel buttons and standard header strip
  GetDlgItem $0 $HWNDPARENT 1
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 2
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 3
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1034
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1037
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1038
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1039
  ShowWindow $0 ${SW_HIDE}
  GetDlgItem $0 $HWNDPARENT 1046
  ShowWindow $0 ${SW_HIDE}
FunctionEnd

Function ShowStandardChrome
  GetDlgItem $0 $HWNDPARENT 1
  ShowWindow $0 ${SW_SHOW}
  GetDlgItem $0 $HWNDPARENT 2
  ShowWindow $0 ${SW_SHOW}
  GetDlgItem $0 $HWNDPARENT 3
  ShowWindow $0 ${SW_SHOW}
  GetDlgItem $0 $HWNDPARENT 1034
  ShowWindow $0 ${SW_SHOW}
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_CARD_RGB}
  GetDlgItem $0 $HWNDPARENT 1037
  ShowWindow $0 ${SW_SHOW}
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_CARD_RGB}
  SendMessage $0 ${WM_SETFONT} $FontTitle 1
  GetDlgItem $0 $HWNDPARENT 1038
  ShowWindow $0 ${SW_SHOW}
  SetCtlColors $0 ${SHANI_MUTED_RGB} ${SHANI_CARD_RGB}
  SendMessage $0 ${WM_SETFONT} $FontSub 1
FunctionEnd

; -------------------------------------------------------------------
; Page 1: Sleek One-Click ShaniFlix Setup (IObit-style)
; -------------------------------------------------------------------
Page custom PageShaniSetup PageShaniSetupLeave

Function PageShaniSetup
  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    Abort
  ${EndIf}

  Call HideStandardChrome

  nsDialogs::Create 1044
  Pop $SetupDialog
  ${If} $SetupDialog == error
    Abort
  ${EndIf}
  ${IfThen} $(^RTL) = 1 ${|} nsDialogs::SetRTL $(^RTL) ${|}
  SetCtlColors $SetupDialog ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}

  ; Full-bleed dark Hero Banner at top
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${SS_BITMAP}|${SS_REALSIZECONTROL} 0 0 0 100% 78u ""
  Pop $SetupHeroBmp
  !if "${SIDEBARIMAGE}" != ""
    System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\shani_hero.bmp", i 0, i 0, i 0, i 0x0010) p .s'
    Pop $HeroImageHandle
    ${If} $HeroImageHandle != 0
      SendMessage $SetupHeroBmp 0x0172 0 $HeroImageHandle
    ${EndIf}
  !endif

  ; Clean Version + Architecture tagline
  ${NSD_CreateLabel} 20u 86u 292u 12u "Ready to install ${PRODUCTNAME} v${VERSION} (${ARCH}) on your Windows PC."
  Pop $SetupStatusLabel
  SetCtlColors $SetupStatusLabel ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  SendMessage $SetupStatusLabel ${WM_SETFONT} $FontSub 1

  ; Primary Crimson CTA Button (INSTALL NOW)
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${SS_BITMAP}|${SS_REALSIZECONTROL}|${SS_NOTIFY} 0 96u 104u 140u 28u ""
  Pop $SetupBtnInstall
  !if "${HEADERIMAGE}" != ""
    System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\shani_install.bmp", i 0, i 0, i 0, i 0x0010) p .s'
    Pop $InstallBtnImageHandle
    ${If} $InstallBtnImageHandle != 0
      SendMessage $SetupBtnInstall 0x0172 0 $InstallBtnImageHandle
    ${EndIf}
  !endif
  ${NSD_OnClick} $SetupBtnInstall OnInstallNowClick

  ; Checkboxes Row (box + crisp light label)
  ${NSD_CreateCheckBox} 24u 140u 12u 12u ""
  Pop $SetupChkDesktop
  ${IfThen} $OptDesktopShortcut = 1 ${|} ${NSD_Check} $SetupChkDesktop ${|}
  ${NSD_CreateLabel} 39u 141u 125u 12u "Create Desktop Shortcut"
  Pop $SetupLblDesktop
  SetCtlColors $SetupLblDesktop ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  SendMessage $SetupLblDesktop ${WM_SETFONT} $FontSmall 1
  ${NSD_OnClick} $SetupLblDesktop OnToggleDesktopLabel

  ${NSD_CreateCheckBox} 174u 140u 12u 12u ""
  Pop $SetupChkStartMenu
  ${IfThen} $OptStartMenuShortcut = 1 ${|} ${NSD_Check} $SetupChkStartMenu ${|}
  ${NSD_CreateLabel} 189u 141u 128u 12u "Add Start Menu Shortcut"
  Pop $SetupLblStartMenu
  SetCtlColors $SetupLblStartMenu ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  SendMessage $SetupLblStartMenu ${WM_SETFONT} $FontSmall 1
  ${NSD_OnClick} $SetupLblStartMenu OnToggleStartMenuLabel

  ; Inline Custom Install Location Drawer (hidden unless expanded)
  ${NSD_CreateText} 24u 157u 212u 15u "$INSTDIR"
  Pop $SetupPathBox
  SetCtlColors $SetupPathBox ${SHANI_TEXT_RGB} ${SHANI_CARD_RGB}
  SendMessage $SetupPathBox ${WM_SETFONT} $FontSmall 1

  ${NSD_CreateButton} 242u 156u 46u 16u "Browse..."
  Pop $SetupBtnBrowse
  SendMessage $SetupBtnBrowse ${WM_SETFONT} $FontSmall 1
  ${NSD_OnClick} $SetupBtnBrowse OnBrowseDirClick

  ${NSD_CreateButton} 292u 156u 24u 16u "Scope"
  Pop $SetupScopeBtn
  SendMessage $SetupScopeBtn ${WM_SETFONT} $FontSmall 1
  ${NSD_OnClick} $SetupScopeBtn OnToggleScopeClick

  ${If} $OptCustomizeOpen = 0
    ShowWindow $SetupPathBox ${SW_HIDE}
    ShowWindow $SetupBtnBrowse ${SW_HIDE}
    ShowWindow $SetupScopeBtn ${SW_HIDE}
  ${Else}
    !if "${INSTALLMODE}" != "both"
      ShowWindow $SetupScopeBtn ${SW_HIDE}
    !endif
  ${EndIf}

  ; Footer bar: Customize Install link on left + Path hint + Cancel on right
  ${If} $OptCustomizeOpen = 1
    ${NSD_CreateLabel} 24u 178u 105u 12u "Hide Custom Options"
  ${Else}
    ${NSD_CreateLabel} 24u 178u 105u 12u "Custom Install Options >"
  ${EndIf}
  Pop $SetupBtnCustomize
  SetCtlColors $SetupBtnCustomize ${SHANI_ACCENT_RGB} ${SHANI_BG_RGB}
  SendMessage $SetupBtnCustomize ${WM_SETFONT} $FontSmall 1
  ${NSD_OnClick} $SetupBtnCustomize OnToggleCustomizeClick

  ${NSD_CreateLabel} 132u 178u 146u 12u "Path: $INSTDIR"
  Pop $SetupHintLabel
  SetCtlColors $SetupHintLabel ${SHANI_MUTED_RGB} ${SHANI_BG_RGB}
  SendMessage $SetupHintLabel ${WM_SETFONT} $FontSmall 1

  ${NSD_CreateLabel} 284u 178u 34u 12u "Cancel"
  Pop $SetupBtnCancel
  SetCtlColors $SetupBtnCancel ${SHANI_MUTED_RGB} ${SHANI_BG_RGB}
  SendMessage $SetupBtnCancel ${WM_SETFONT} $FontSmall 1
  ${NSD_OnClick} $SetupBtnCancel OnSetupCancelClick

  nsDialogs::Show
FunctionEnd

Function OnToggleDesktopLabel
  ${NSD_GetState} $SetupChkDesktop $0
  ${If} $0 == ${BST_CHECKED}
    ${NSD_Uncheck} $SetupChkDesktop
  ${Else}
    ${NSD_Check} $SetupChkDesktop
  ${EndIf}
FunctionEnd

Function OnToggleStartMenuLabel
  ${NSD_GetState} $SetupChkStartMenu $0
  ${If} $0 == ${BST_CHECKED}
    ${NSD_Uncheck} $SetupChkStartMenu
  ${Else}
    ${NSD_Check} $SetupChkStartMenu
  ${EndIf}
FunctionEnd

Function OnToggleCustomizeClick
  ${If} $OptCustomizeOpen = 0
    StrCpy $OptCustomizeOpen 1
    ShowWindow $SetupPathBox ${SW_SHOW}
    ShowWindow $SetupBtnBrowse ${SW_SHOW}
    !if "${INSTALLMODE}" == "both"
      ShowWindow $SetupScopeBtn ${SW_SHOW}
    !endif
    ${NSD_SetText} $SetupBtnCustomize "Hide Custom Options"
  ${Else}
    StrCpy $OptCustomizeOpen 0
    ShowWindow $SetupPathBox ${SW_HIDE}
    ShowWindow $SetupBtnBrowse ${SW_HIDE}
    ShowWindow $SetupScopeBtn ${SW_HIDE}
    ${NSD_SetText} $SetupBtnCustomize "Custom Install Options >"
  ${EndIf}
FunctionEnd

Function OnBrowseDirClick
  ${NSD_GetText} $SetupPathBox $0
  nsDialogs::SelectFolderDialog "Choose ${PRODUCTNAME} Install Location" "$0"
  Pop $1
  ${If} $1 != error
  ${AndIf} $1 != ""
    StrCpy $INSTDIR "$1"
    ${NSD_SetText} $SetupPathBox "$INSTDIR"
    ${NSD_SetText} $SetupHintLabel "Path: $INSTDIR"
  ${EndIf}
FunctionEnd

Function OnToggleScopeClick
  !if "${INSTALLMODE}" == "both"
    ${If} $MultiUser.InstallMode == "AllUsers"
      StrCpy $MultiUser.InstallMode "CurrentUser"
      SetShellVarContext current
      StrCpy $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}"
      ${NSD_SetText} $SetupStatusLabel "Install mode: Current User ($INSTDIR)"
    ${Else}
      UserInfo::GetAccountType
      Pop $0
      ${If} $0 != "Admin"
        MessageBox MB_ICONINFORMATION "Administrator privileges are required to install for All Users. Keeping Current User install."
        Return
      ${EndIf}
      StrCpy $MultiUser.InstallMode "AllUsers"
      SetShellVarContext all
      ${If} ${RunningX64}
        StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
      ${Else}
        StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
      ${EndIf}
      ${NSD_SetText} $SetupStatusLabel "Install mode: All Users ($INSTDIR)"
    ${EndIf}
    ${NSD_SetText} $SetupPathBox "$INSTDIR"
    ${NSD_SetText} $SetupHintLabel "Path: $INSTDIR"
  !endif
FunctionEnd

Function OnInstallNowClick
  GetDlgItem $0 $HWNDPARENT 1
  EnableWindow $0 1
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
FunctionEnd

Function OnSetupCancelClick
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd

Function PageShaniSetupLeave
  ${NSD_GetState} $SetupChkDesktop $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $OptDesktopShortcut 1
  ${Else}
    StrCpy $OptDesktopShortcut 0
  ${EndIf}

  ${NSD_GetState} $SetupChkStartMenu $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $OptStartMenuShortcut 1
  ${Else}
    StrCpy $OptStartMenuShortcut 0
  ${EndIf}

  ${NSD_GetText} $SetupPathBox $0
  ${If} $0 != ""
    StrCpy $INSTDIR "$0"
  ${EndIf}

  ${If} $HeroImageHandle != 0
    System::Call 'gdi32::DeleteObject(p $HeroImageHandle)'
    StrCpy $HeroImageHandle 0
  ${EndIf}
  ${If} $InstallBtnImageHandle != 0
    System::Call 'gdi32::DeleteObject(p $InstallBtnImageHandle)'
    StrCpy $InstallBtnImageHandle 0
  ${EndIf}
FunctionEnd

; -------------------------------------------------------------------
; Page 2: Existing Installation Handler (Preserved from Tauri)
; -------------------------------------------------------------------
Var ReinstallPageCheck
Page custom PageReinstall PageLeaveReinstall

Function FindWixInstall
  StrCpy $R6 ""
  StrCpy $0 0
  wix_loop:
    EnumRegKey $1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall" $0
    StrCmp $1 "" wix_loop_done
    IntOp $0 $0 + 1
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "DisplayName"
    ReadRegStr $R1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "Publisher"
    StrCmp "$R0$R1" "${PRODUCTNAME}${MANUFACTURER}" 0 wix_loop
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "UninstallString"
    ${StrCase} $R1 $R0 "L"
    ${StrLoc} $R0 $R1 "msiexec" ">"
    StrCmp $R0 0 0 wix_loop_done
    StrCpy $R6 "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1"
  wix_loop_done:
FunctionEnd

Function PageReinstall
  Call FindWixInstall
  ${If} $R6 != ""
    StrCpy $WixMode 1
    Goto compare_version
  ${EndIf}

  ReadRegStr $R0 SHCTX "${UNINSTKEY}" ""
  ReadRegStr $R1 SHCTX "${UNINSTKEY}" "UninstallString"
  ${IfThen} "$R0$R1" == "" ${|} Abort ${|}

  compare_version:
  StrCpy $R4 "$(older)"
  ${If} $WixMode = 1
    ReadRegStr $R0 HKLM "$R6" "DisplayVersion"
  ${Else}
    ReadRegStr $R0 SHCTX "${UNINSTKEY}" "DisplayVersion"
  ${EndIf}
  ${IfThen} $R0 == "" ${|} StrCpy $R0 "$(unknown)" ${|}

  nsis_tauri_utils::SemverCompare "${VERSION}" $R0
  Pop $R0

  StrCpy $R5 "$(chooseHowToInstall)"
  ${IfThen} $R5 == "" ${|} StrCpy $R5 "$(choowHowToInstall)" ${|}

  ${If} $R0 = 0
    StrCpy $R1 "$(alreadyInstalledLong)"
    StrCpy $R2 "$(addOrReinstall)"
    StrCpy $R3 "$(uninstallApp)"
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$(chooseMaintenanceOption)"
  ${ElseIf} $R0 = 1
    StrCpy $R1 "$(olderOrUnknownVersionInstalled)"
    StrCpy $R2 "$(uninstallBeforeInstalling)"
    StrCpy $R3 "$(dontUninstall)"
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$R5"
  ${ElseIf} $R0 = -1
    StrCpy $R1 "$(newerVersionInstalled)"
    StrCpy $R2 "$(uninstallBeforeInstalling)"
    !if "${ALLOWDOWNGRADES}" == "true"
      StrCpy $R3 "$(dontUninstall)"
    !else
      StrCpy $R3 "$(dontUninstallDowngrade)"
    !endif
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$R5"
  ${Else}
    Abort
  ${EndIf}

  ${If} $PassiveMode = 1
    Call PageLeaveReinstall
  ${Else}
    Call ShowStandardChrome
    StrCpy $R6 "$R2"
    StrCpy $R7 "$R3"
    nsDialogs::Create 1018
    Pop $R4
    ${IfThen} $(^RTL) = 1 ${|} nsDialogs::SetRTL $(^RTL) ${|}
    SetCtlColors $R4 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}

    ${NSD_CreateLabel} 0 0 100% 28u $R1
    Pop $R1
    SetCtlColors $R1 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}

    ${NSD_CreateRadioButton} 20u 48u 12u 12u ""
    Pop $R2
    ${NSD_CreateLabel} 36u 49u 260u 14u "$R6"
    Pop $R8
    SetCtlColors $R8 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
    ${NSD_OnClick} $R2 PageReinstallUpdateSelection
    ${NSD_OnClick} $R8 PageReinstallSelectOpt1

    ${NSD_CreateRadioButton} 20u 68u 12u 12u ""
    Pop $R3
    ${NSD_CreateLabel} 36u 69u 260u 14u "$R7"
    Pop $R9
    SetCtlColors $R9 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
    !if "${ALLOWDOWNGRADES}" == "false"
      ${IfThen} $R0 = -1 ${|} EnableWindow $R3 0 ${|}
      ${IfThen} $R0 = -1 ${|} EnableWindow $R9 0 ${|}
    !endif
    ${NSD_OnClick} $R3 PageReinstallUpdateSelection
    ${NSD_OnClick} $R9 PageReinstallSelectOpt2

    ${If} $ReinstallPageCheck <> 2
      SendMessage $R2 ${BM_SETCHECK} ${BST_CHECKED} 0
    ${Else}
      SendMessage $R3 ${BM_SETCHECK} ${BST_CHECKED} 0
    ${EndIf}
    ${NSD_SetFocus} $R2
    nsDialogs::Show
  ${EndIf}
FunctionEnd

Function PageReinstallSelectOpt1
  SendMessage $R2 ${BM_SETCHECK} ${BST_CHECKED} 0
  SendMessage $R3 ${BM_SETCHECK} ${BST_UNCHECKED} 0
  StrCpy $ReinstallPageCheck 1
FunctionEnd

Function PageReinstallSelectOpt2
  SendMessage $R2 ${BM_SETCHECK} ${BST_UNCHECKED} 0
  SendMessage $R3 ${BM_SETCHECK} ${BST_CHECKED} 0
  StrCpy $ReinstallPageCheck 2
FunctionEnd

Function PageReinstallUpdateSelection
  ${NSD_GetState} $R2 $R1
  ${If} $R1 == ${BST_CHECKED}
    StrCpy $ReinstallPageCheck 1
  ${Else}
    StrCpy $ReinstallPageCheck 2
  ${EndIf}
FunctionEnd

Function PageLeaveReinstall
  ${NSD_GetState} $R2 $R1
  ${If} $WixMode = 1
    Goto reinst_uninstall
  ${EndIf}
  ${If} $UpdateMode = 1
    Goto reinst_done
  ${EndIf}

  ${If} $R0 = 0
    ${If} $R1 = 1
      Goto reinst_done
    ${Else}
      Goto reinst_uninstall
    ${EndIf}
  ${ElseIf} $R0 = 1
    ${If} $R1 = 1
      Goto reinst_uninstall
    ${Else}
      Goto reinst_done
    ${EndIf}
  ${ElseIf} $R0 = -1
    ${If} $R1 = 1
      Goto reinst_uninstall
    ${Else}
      Goto reinst_done
    ${EndIf}
  ${EndIf}

  reinst_uninstall:
    HideWindow
    ClearErrors
    ${If} $WixMode = 1
      ReadRegStr $R1 HKLM "$R6" "UninstallString"
      ExecWait '$R1' $0
    ${Else}
      ReadRegStr $4 SHCTX "${MANUPRODUCTKEY}" ""
      ReadRegStr $R1 SHCTX "${UNINSTKEY}" "UninstallString"
      ${IfThen} $UpdateMode = 1 ${|} StrCpy $R1 "$R1 /UPDATE" ${|}
      ${IfThen} $PassiveMode = 1 ${|} StrCpy $R1 "$R1 /P" ${|}
      StrCpy $R1 "$R1 _?=$4"
      ExecWait '$R1' $0
    ${EndIf}
    BringToFront
    ${IfThen} ${Errors} ${|} StrCpy $0 2 ${|}
    ${If} $0 <> 0
    ${OrIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      ${If} $WixMode = 1
      ${AndIf} $0 = 1602
        Abort
      ${EndIf}
      ${If} $0 = 1
        Abort
      ${EndIf}
      MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
      Abort
    ${EndIf}
    ${If} $WixMode = 0
    ${AndIf} $4 != ""
      Delete "$4\uninstall.exe"
      RMDir "$4"
    ${EndIf}
  reinst_done:
FunctionEnd

; -------------------------------------------------------------------
; Page 3: Start Menu Placeholder (Required by MUI_STARTMENU macros)
; -------------------------------------------------------------------
!if "${STARTMENUFOLDER}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE Skip
  !define MUI_STARTMENUPAGE_DEFAULTFOLDER "${STARTMENUFOLDER}"
!else
  !define MUI_PAGE_CUSTOMFUNCTION_PRE Skip
!endif
!insertmacro MUI_PAGE_STARTMENU Application $AppStartMenuFolder

; -------------------------------------------------------------------
; Page 4: Installing Files (Styled Dark + Crimson Progress Bar)
; -------------------------------------------------------------------
!define MUI_PAGE_CUSTOMFUNCTION_PRE InstFilesPre
!define MUI_PAGE_CUSTOMFUNCTION_SHOW InstFilesShow
!insertmacro MUI_PAGE_INSTFILES

Function InstFilesPre
  Call ShowStandardChrome
FunctionEnd

Function InstFilesShow
  !insertmacro MUI_HEADER_TEXT "Installing ${PRODUCTNAME}" "Extracting application files and configuring your streaming environment..."
  FindWindow $1 "#32770" "" $HWNDPARENT
  SetCtlColors $1 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}

  GetDlgItem $0 $1 1006
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  SendMessage $0 ${WM_SETFONT} $FontSub 1

  ; Crimson Progress Bar on Dark Track
  GetDlgItem $0 $1 1004
  System::Call 'uxtheme::SetWindowTheme(p r0, w "", w "")'
  SendMessage $0 ${PBM_SETBARCOLOR} 0 ${SHANI_ACCENT_BGR}
  SendMessage $0 ${PBM_SETBKCOLOR} 0 ${SHANI_TRACK_BGR}

  ; Dark Details ListView
  GetDlgItem $0 $1 1016
  SendMessage $0 ${LVM_SETBKCOLOR} 0 ${SHANI_CARD_BGR}
  SendMessage $0 ${LVM_SETTEXTBKCOLOR} 0 ${SHANI_CARD_BGR}
  SendMessage $0 ${LVM_SETTEXTCOLOR} 0 ${SHANI_TEXT_BGR}

  GetDlgItem $0 $1 1027
  ShowWindow $0 ${SW_HIDE}
FunctionEnd

; -------------------------------------------------------------------
; Page 5: Sleek Finish Page ("LAUNCH SHANIFLIX")
; -------------------------------------------------------------------
Page custom PageShaniFinish PageShaniFinishLeave

Function PageShaniFinish
  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    Abort
  ${EndIf}

  Call HideStandardChrome

  nsDialogs::Create 1044
  Pop $FinishDialog
  ${If} $FinishDialog == error
    Abort
  ${EndIf}
  ${IfThen} $(^RTL) = 1 ${|} nsDialogs::SetRTL $(^RTL) ${|}
  SetCtlColors $FinishDialog ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}

  ; Top Hero Banner
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${SS_BITMAP}|${SS_REALSIZECONTROL} 0 0 0 100% 78u ""
  Pop $FinishHeroBmp
  !if "${SIDEBARIMAGE}" != ""
    System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\shani_hero.bmp", i 0, i 0, i 0, i 0x0010) p .s'
    Pop $HeroImageHandle
    ${If} $HeroImageHandle != 0
      SendMessage $FinishHeroBmp 0x0172 0 $HeroImageHandle
    ${EndIf}
  !endif

  ${NSD_CreateLabel} 24u 88u 284u 16u "${PRODUCTNAME} v${VERSION} Installed Successfully"
  Pop $0
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  SendMessage $0 ${WM_SETFONT} $FontTitle 1

  ${NSD_CreateLabel} 24u 107u 284u 22u "Installed to: $INSTDIR$\r$\nReady to stream movies, TV series, and anime with zero ads."
  Pop $0
  SetCtlColors $0 ${SHANI_MUTED_RGB} ${SHANI_BG_RGB}
  SendMessage $0 ${WM_SETFONT} $FontSmall 1

  ; Crimson LAUNCH SHANIFLIX Button
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${SS_BITMAP}|${SS_REALSIZECONTROL}|${SS_NOTIFY} 0 96u 136u 140u 28u ""
  Pop $FinishBtnLaunch
  !if "${UNINSTALLERHEADERIMAGE}" != ""
    System::Call 'user32::LoadImage(p 0, t "$PLUGINSDIR\shani_launch.bmp", i 0, i 0, i 0, i 0x0010) p .s'
    Pop $LaunchBtnImageHandle
    ${If} $LaunchBtnImageHandle != 0
      SendMessage $FinishBtnLaunch 0x0172 0 $LaunchBtnImageHandle
    ${EndIf}
  !endif
  ${NSD_OnClick} $FinishBtnLaunch OnFinishLaunchClick

  ${NSD_CreateLabel} 148u 174u 36u 12u "Close"
  Pop $FinishBtnClose
  SetCtlColors $FinishBtnClose ${SHANI_MUTED_RGB} ${SHANI_BG_RGB}
  SendMessage $FinishBtnClose ${WM_SETFONT} $FontSmall 1
  ${NSD_OnClick} $FinishBtnClose OnFinishCloseClick

  nsDialogs::Show
FunctionEnd

Function OnFinishLaunchClick
  nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
  GetDlgItem $0 $HWNDPARENT 1
  EnableWindow $0 1
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
FunctionEnd

Function OnFinishCloseClick
  GetDlgItem $0 $HWNDPARENT 1
  EnableWindow $0 1
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
FunctionEnd

Function PageShaniFinishLeave
  ${If} $HeroImageHandle != 0
    System::Call 'gdi32::DeleteObject(p $HeroImageHandle)'
    StrCpy $HeroImageHandle 0
  ${EndIf}
  ${If} $LaunchBtnImageHandle != 0
    System::Call 'gdi32::DeleteObject(p $LaunchBtnImageHandle)'
    StrCpy $LaunchBtnImageHandle 0
  ${EndIf}
FunctionEnd

; -------------------------------------------------------------------
; Uninstaller Pages
; -------------------------------------------------------------------
Var DeleteAppDataCheckbox
Var DeleteAppDataCheckboxState
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.ConfirmShow
Function un.ConfirmShow
  FindWindow $1 "#32770" "" $HWNDPARENT
  SetCtlColors $1 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}

  GetDlgItem $0 $1 1006
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  GetDlgItem $0 $1 1201
  SetCtlColors $0 ${SHANI_MUTED_RGB} ${SHANI_BG_RGB}
  GetDlgItem $0 $1 1202
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_CARD_RGB}

  System::Call "user32::GetDpiForWindow(p r1) i .r2"
  ${If} $(^RTL) = 1
    StrCpy $3 "${__NSD_CheckBox_EXSTYLE} | ${WS_EX_LAYOUTRTL}"
    IntOp $4 50 * $2
  ${Else}
    StrCpy $3 "${__NSD_CheckBox_EXSTYLE}"
    IntOp $4 0 * $2
  ${EndIf}
  IntOp $5 100 * $2
  IntOp $6 400 * $2
  IntOp $7 25 * $2
  IntOp $4 $4 / 96
  IntOp $5 $5 / 96
  IntOp $6 $6 / 96
  IntOp $7 $7 / 96
  System::Call 'user32::CreateWindowEx(i r3, w "${__NSD_CheckBox_CLASS}", w "$(deleteAppData)", i ${__NSD_CheckBox_STYLE}, i r4, i r5, i r6, i r7, p r1, i0, i0, i0) i .s'
  Pop $DeleteAppDataCheckbox
  System::Call 'uxtheme::SetWindowTheme(p $DeleteAppDataCheckbox, w "", w "")'
  SetCtlColors $DeleteAppDataCheckbox ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  SendMessage $HWNDPARENT ${WM_GETFONT} 0 0 $1
  SendMessage $DeleteAppDataCheckbox ${WM_SETFONT} $1 1
FunctionEnd

!define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.ConfirmLeave
Function un.ConfirmLeave
  SendMessage $DeleteAppDataCheckbox ${BM_GETCHECK} 0 0 $DeleteAppDataCheckboxState
FunctionEnd

Function un.InstFilesShow
  FindWindow $1 "#32770" "" $HWNDPARENT
  SetCtlColors $1 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  GetDlgItem $0 $1 1006
  SetCtlColors $0 ${SHANI_TEXT_RGB} ${SHANI_BG_RGB}
  GetDlgItem $0 $1 1004
  System::Call 'uxtheme::SetWindowTheme(p r0, w "", w "")'
  SendMessage $0 ${PBM_SETBARCOLOR} 0 ${SHANI_ACCENT_BGR}
  SendMessage $0 ${PBM_SETBKCOLOR} 0 ${SHANI_TRACK_BGR}
  GetDlgItem $0 $1 1016
  SendMessage $0 ${LVM_SETBKCOLOR} 0 ${SHANI_CARD_BGR}
  SendMessage $0 ${LVM_SETTEXTBKCOLOR} 0 ${SHANI_CARD_BGR}
  SendMessage $0 ${LVM_SETTEXTCOLOR} 0 ${SHANI_TEXT_BGR}
  GetDlgItem $0 $1 1027
  ShowWindow $0 ${SW_HIDE}
FunctionEnd

!define MUI_PAGE_CUSTOMFUNCTION_PRE un.SkipIfPassive
!insertmacro MUI_UNPAGE_CONFIRM
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.InstFilesShow
!insertmacro MUI_UNPAGE_INSTFILES

; Languages
{{#each languages}}
!insertmacro MUI_LANGUAGE "{{this}}"
LangString choowHowToInstall 0 ""
{{/each}}
!insertmacro MUI_RESERVEFILE_LANGDLL
{{#each language_files}}
  !include "{{this}}"
{{/each}}

; -------------------------------------------------------------------
; Init & Helper Functions
; -------------------------------------------------------------------
Function .onInit
  InitPluginsDir
  !if "${SIDEBARIMAGE}" != ""
    File "/oname=$PLUGINSDIR\shani_hero.bmp" "${SIDEBARIMAGE}"
  !endif
  !if "${HEADERIMAGE}" != ""
    File "/oname=$PLUGINSDIR\shani_install.bmp" "${HEADERIMAGE}"
  !endif
  !if "${UNINSTALLERHEADERIMAGE}" != ""
    File "/oname=$PLUGINSDIR\shani_launch.bmp" "${UNINSTALLERHEADERIMAGE}"
  !endif

  StrCpy $OptDesktopShortcut 1
  StrCpy $OptStartMenuShortcut 1
  StrCpy $OptCustomizeOpen 0
  StrCpy $HeroImageHandle 0
  StrCpy $InstallBtnImageHandle 0
  StrCpy $LaunchBtnImageHandle 0

  ${GetOptions} $CMDLINE "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}
  ${GetOptions} $CMDLINE "/NS" $NoShortcutMode
  ${IfNot} ${Errors}
    StrCpy $NoShortcutMode 1
  ${EndIf}
  ${GetOptions} $CMDLINE "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  !if "${DISPLAYLANGUAGESELECTOR}" == "true"
    !insertmacro MUI_LANGDLL_DISPLAY
  !endif

  !insertmacro SetContext

  ${If} $INSTDIR == "${PLACEHOLDER_INSTALL_DIR}"
    !if "${INSTALLMODE}" == "perMachine"
      ${If} ${RunningX64}
        !if "${ARCH}" == "x64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else if "${ARCH}" == "arm64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else
          StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
        !endif
      ${Else}
        StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
      ${EndIf}
    !else if "${INSTALLMODE}" == "currentUser"
      StrCpy $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}"
    !endif
    Call RestorePreviousInstallLocation
  ${EndIf}

  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_INIT
  !endif

  !if "${ALLOWDOWNGRADES}" == "false"
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    Call FindWixInstall
    ${If} $R6 != ""
      ReadRegStr $R0 HKLM "$R6" "DisplayVersion"
    ${Else}
      ReadRegStr $R0 SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${EndIf}
    nsis_tauri_utils::SemverCompare "${VERSION}" $R0
    Pop $R0
    ${If} $R0 = -1
      ${If} ${Silent}
        System::Call 'kernel32::AttachConsole(i -1)i.r0'
        ${If} $0 <> 0
          System::Call 'kernel32::GetStdHandle(i -11)i.r0'
          System::call 'kernel32::SetConsoleTextAttribute(i r0, i 0x0004)'
          FileWrite $0 "$(silentDowngrades)"
        ${EndIf}
      ${Else}
        MessageBox MB_ICONSTOP "$(silentDowngrades)"
      ${EndIf}
      Abort
    ${EndIf}
  ${EndIf}
  !endif
FunctionEnd

Section WebView2
  ${If} ${RunningX64}
    ReadRegStr $4 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${Else}
    ReadRegStr $4 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}
  ${If} $4 == ""
    ReadRegStr $4 HKCU "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}
  ${If} $4 == ""
    ${If} $UpdateMode <> 1
      !if "${INSTALLWEBVIEW2MODE}" == "downloadBootstrapper"
        Delete "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        DetailPrint "$(webview2Downloading)"
        NSISdl::download "https://go.microsoft.com/fwlink/p/?LinkId=2124703" "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Pop $0
        ${If} $0 == "success"
          DetailPrint "$(webview2DownloadSuccess)"
        ${Else}
          DetailPrint "$(webview2DownloadError)"
          Abort "$(webview2AbortError)"
        ${EndIf}
        StrCpy $6 "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Goto install_webview2
      !endif
      !if "${INSTALLWEBVIEW2MODE}" == "embedBootstrapper"
        Delete "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        File "/oname=$TEMP\MicrosoftEdgeWebview2Setup.exe" "${WEBVIEW2BOOTSTRAPPERPATH}"
        DetailPrint "$(installingWebview2)"
        StrCpy $6 "$TEMP\MicrosoftEdgeWebview2Setup.exe"
        Goto install_webview2
      !endif
      !if "${INSTALLWEBVIEW2MODE}" == "offlineInstaller"
        Delete "$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe"
        File "/oname=$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe" "${WEBVIEW2INSTALLERPATH}"
        DetailPrint "$(installingWebview2)"
        StrCpy $6 "$TEMP\MicrosoftEdgeWebView2RuntimeInstaller.exe"
        Goto install_webview2
      !endif
      Goto webview2_done
      install_webview2:
        DetailPrint "$(installingWebview2)"
        ExecWait "$6 ${WEBVIEW2INSTALLERARGS} /install" $1
        ${If} $1 = 0
          DetailPrint "$(webview2InstallSuccess)"
        ${Else}
          DetailPrint "$(webview2InstallError)"
          Abort "$(webview2AbortError)"
        ${EndIf}
      webview2_done:
    ${EndIf}
  ${Else}
    !if "${MINIMUMWEBVIEW2VERSION}" != ""
      ${VersionCompare} "${MINIMUMWEBVIEW2VERSION}" "$4" $R0
      ${If} $R0 = 1
        update_webview:
          DetailPrint "$(installingWebview2)"
          ${If} ${RunningX64}
            ReadRegStr $R1 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate" "path"
          ${Else}
            ReadRegStr $R1 HKLM "SOFTWARE\Microsoft\EdgeUpdate" "path"
          ${EndIf}
          ${If} $R1 == ""
            ReadRegStr $R1 HKCU "SOFTWARE\Microsoft\EdgeUpdate" "path"
          ${EndIf}
          ${If} $R1 != ""
            ExecWait `"$R1" /install appguid=${WEBVIEW2APPGUID}&needsadmin=true` $1
            ${If} $1 = 0
              DetailPrint "$(webview2InstallSuccess)"
            ${Else}
              MessageBox MB_ICONEXCLAMATION|MB_ABORTRETRYIGNORE "$(webview2InstallError)" IDIGNORE ignore IDRETRY update_webview
              Quit
              ignore:
            ${EndIf}
          ${EndIf}
      ${EndIf}
    !endif
  ${EndIf}
SectionEnd

Section Install
  SetOutPath $INSTDIR

  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  File "${MAINBINARYSRCPATH}"

  {{#each resources_dirs}}
    CreateDirectory "$INSTDIR\\{{this}}"
  {{/each}}
  {{#each resources}}
    File /a "/oname={{this.[1]}}" "{{no-escape @key}}"
  {{/each}}
  {{#each binaries}}
    File /a "/oname={{this}}" "{{no-escape @key}}"
  {{/each}}

  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
       !insertmacro APP_ASSOCIATE "{{ext}}" "{{or association.name ext}}" "{{association-description association.description ext}}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0" "Open with ${PRODUCTNAME}" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
    {{/each}}
  {{/each}}

  {{#each deep_link_protocols as |protocol| ~}}
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "URL Protocol" ""
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}" "" "URL:${BUNDLEID} protocol"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
    WriteRegStr SHCTX "Software\Classes\\{{protocol}}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  {{/each}}

  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr SHCTX "${MANUPRODUCTKEY}" "" $INSTDIR

  !if "${INSTALLMODE}" == "both"
    WriteRegStr SHCTX "${UNINSTKEY}" $MultiUser.InstallMode 1
  !endif

  ReadRegStr $OldMainBinaryName SHCTX "${UNINSTKEY}" "MainBinaryName"
  ${If} $OldMainBinaryName != ""
  ${AndIf} $OldMainBinaryName != "${MAINBINARYNAME}.exe"
    Delete "$INSTDIR\$OldMainBinaryName"
  ${EndIf}
  WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName" "${MAINBINARYNAME}.exe"

  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr SHCTX "${UNINSTKEY}" "Publisher" "${MANUFACTURER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation" "$\"$INSTDIR$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoModify" "1"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoRepair" "1"
  ${GetSize} "$INSTDIR" "/M=uninstall.exe /S=0K /G=0" $0 $1 $2
  IntOp $0 $0 + ${ESTIMATEDSIZE}
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$0"

  !if "${HOMEPAGE}" != ""
    WriteRegStr SHCTX "${UNINSTKEY}" "URLInfoAbout" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "URLUpdateInfo" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "HelpLink" "${HOMEPAGE}"
  !endif

  ${If} $OptStartMenuShortcut = 1
  ${OrIf} $PassiveMode = 1
  ${OrIf} ${Silent}
    !insertmacro MUI_STARTMENU_WRITE_BEGIN Application
      Call CreateOrUpdateStartMenuShortcut
    !insertmacro MUI_STARTMENU_WRITE_END
  ${EndIf}

  ${If} $OptDesktopShortcut = 1
  ${OrIf} $PassiveMode = 1
  ${OrIf} ${Silent}
    Call CreateOrUpdateDesktopShortcut
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif

  ; Auto-advance cleanly from progress bar straight to ShaniFlix Finish screen
  SetAutoClose true
SectionEnd

Function .onInstSuccess
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    ${GetOptions} $CMDLINE "/R" $R0
    ${IfNot} ${Errors}
      ${GetOptions} $CMDLINE "/ARGS" $R0
      nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" "$R0"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro SetContext
  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_UNINIT
  !endif
  !insertmacro MUI_UNGETLANGUAGE
  ${GetOptions} $CMDLINE "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}
  ${GetOptions} $CMDLINE "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}
FunctionEnd

Section Uninstall
  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  Delete "$INSTDIR\${MAINBINARYNAME}.exe"

  {{#each resources}}
    Delete "$INSTDIR\\{{this.[1]}}"
  {{/each}}
  {{#each binaries}}
    Delete "$INSTDIR\\{{this}}"
  {{/each}}

  {{#each file_associations as |association| ~}}
    {{#each association.ext as |ext| ~}}
      !insertmacro APP_UNASSOCIATE "{{ext}}" "{{or association.name ext}}"
    {{/each}}
  {{/each}}

  {{#each deep_link_protocols as |protocol| ~}}
    ReadRegStr $R7 SHCTX "Software\Classes\\{{protocol}}\shell\open\command" ""
    ${If} $R7 == "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
      DeleteRegKey SHCTX "Software\Classes\\{{protocol}}"
    ${EndIf}
  {{/each}}

  Delete "$INSTDIR\uninstall.exe"
  {{#each resources_ancestors}}
  RMDir /REBOOTOK "$INSTDIR\\{{this}}"
  {{/each}}
  RMDir "$INSTDIR"

  ${If} $UpdateMode <> 1
    !insertmacro DeleteAppUserModelId
    !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}
    !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$DESKTOP\${PRODUCTNAME}.lnk"
      Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}

  !if "${INSTALLMODE}" == "both"
    DeleteRegKey SHCTX "${UNINSTKEY}"
  !else if "${INSTALLMODE}" == "perMachine"
    DeleteRegKey HKLM "${UNINSTKEY}"
  !else
    DeleteRegKey HKCU "${UNINSTKEY}"
  !endif

  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}

  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty SHCTX "${MANUKEY}"
    DeleteRegValue HKCU "${MANUPRODUCTKEY}" "Installer Language"
    DeleteRegKey /ifempty HKCU "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty HKCU "${MANUKEY}"
    SetShellVarContext current
    RmDir /r "$APPDATA\${BUNDLEID}"
    RmDir /r "$LOCALAPPDATA\${BUNDLEID}"
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTUNINSTALL
    !insertmacro NSIS_HOOK_POSTUNINSTALL
  !endif

  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    SetAutoClose true
  ${EndIf}
SectionEnd

Function RestorePreviousInstallLocation
  ReadRegStr $4 SHCTX "${MANUPRODUCTKEY}" ""
  StrCmp $4 "" +2 0
    StrCpy $INSTDIR $4
FunctionEnd

Function Skip
  Abort
FunctionEnd

Function SkipIfPassive
  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}
FunctionEnd

Function un.SkipIfPassive
  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}
FunctionEnd

Function CreateOrUpdateStartMenuShortcut
  StrCpy $R0 0
  !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    StrCpy $R0 1
  ${EndIf}
  !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    StrCpy $R0 1
  ${EndIf}
  ${If} $R0 = 1
    Return
  ${EndIf}
  ${If} $WixMode = 0
    ${If} $UpdateMode = 1
    ${OrIf} $NoShortcutMode = 1
      Return
    ${EndIf}
  ${EndIf}
  !if "${STARTMENUFOLDER}" != ""
    CreateDirectory "$SMPROGRAMS\$AppStartMenuFolder"
    CreateShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
  !else
    CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  !endif
FunctionEnd

Function CreateOrUpdateDesktopShortcut
  !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Return
  ${EndIf}
  ${If} $WixMode = 0
    ${If} $UpdateMode = 1
    ${OrIf} $NoShortcutMode = 1
      Return
    ${EndIf}
  ${EndIf}
  CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
FunctionEnd

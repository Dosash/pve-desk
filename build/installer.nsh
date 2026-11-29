; electron-builder's default check can stop processes by image name or path
; prefix. Perform the checks below at the selected install/uninstall location.
!macro customCheckAppRunning
!macroend

; $R2 is the full executable path. OPEN_EXISTING never creates or truncates it.
; A running Windows executable cannot be opened for writing.
!macro checkExecutableAvailable
  StrCpy $R3 0
  ${Do}
    System::Call 'kernel32::CreateFileW(w R2, i 0x40000000, i 7, p 0, i 3, i 0, p 0) p .r0 ?e'
    Pop $1
    ${If} $0 <> -1
      System::Call 'kernel32::CloseHandle(p r0)'
      ${Break}
    ${EndIf}
    ${If} $1 == 2
    ${OrIf} $1 == 3
      ${Break}
    ${EndIf}
    ; A freshly installed file may still have a short-lived sharing lock.
    ${If} $1 = 32
    ${AndIf} $R3 < 10
      IntOp $R3 $R3 + 1
      Sleep 200
      ${Continue}
    ${EndIf}
    StrCpy $R3 0
    DetailPrint "$(pveFileBusy)"
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(pveFileBusy)" /SD IDCANCEL IDRETRY +3
    SetErrorLevel $1
    Quit
  ${Loop}
!macroend

!macro checkPreviousUninstaller HIVE
  ReadRegStr $0 ${HIVE} "${UNINSTALL_REGISTRY_KEY}" UninstallString
  !ifdef UNINSTALL_REGISTRY_KEY_2
    ${If} $0 == ""
      ReadRegStr $0 ${HIVE} "${UNINSTALL_REGISTRY_KEY_2}" UninstallString
    ${EndIf}
  !endif
  ${If} $0 != ""
    ReadRegStr $R2 ${HIVE} "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${If} $R2 != ""
      StrCpy $R2 "$R2\${APP_EXECUTABLE_FILENAME}"
      !insertmacro checkExecutableAvailable
    ${EndIf}
    ; The builder invokes the previously registered uninstaller on upgrade.
    ; Older binaries perform their own global process check. Only let them
    ; run after the read-only lookup confirms there are no matching images.
    ReadRegDWORD $0 ${HIVE} "${INSTALL_REGISTRY_KEY}" PathScopedUninstall
    ${If} $0 <> 1
      nsProcess::_FindProcess "${APP_EXECUTABLE_FILENAME}"
      Pop $0
      ${If} $0 != 603
        DetailPrint "$(pveLegacyUninstall)"
        MessageBox MB_OK|MB_ICONEXCLAMATION "$(pveLegacyUninstall)" /SD IDOK
        SetErrorLevel 32
        Quit
      ${EndIf}
    ${EndIf}
  ${EndIf}
!macroend

!macro customHeader
  LangString pveFileBusy 1033 "Windows cannot open $R2 for writing (error $1). Close the installed copy if it is running and retry."
  LangString pveFileBusy 1049 "Windows не может открыть $R2 для записи (ошибка $1). Если установленная копия запущена, закройте её и повторите попытку."
  LangString pveFileBusy 1031 "Windows kann $R2 nicht zum Schreiben öffnen (Fehler $1). Schließen Sie die installierte Anwendung, falls sie läuft, und versuchen Sie es erneut."
  LangString pveFileBusy 3082 "Windows no puede abrir $R2 para escritura (error $1). Cierre la copia instalada si está en ejecución y vuelva a intentarlo."
  LangString pveFileBusy 2052 "Windows 无法打开 $R2 进行写入（错误 $1）。如果已安装的应用正在运行，请将其关闭后重试。"
  !ifndef BUILD_UNINSTALLER
    LangString pveLegacyUninstall 1033 "The previous uninstaller can close other copies of ${PRODUCT_NAME}. Close all running copies before upgrading. Process check result: $0."
    LangString pveLegacyUninstall 1049 "Прежний деинсталлятор может закрыть другие копии ${PRODUCT_NAME}. Перед обновлением закройте все запущенные копии. Результат проверки процессов: $0."
    LangString pveLegacyUninstall 1031 "Das bisherige Deinstallationsprogramm kann andere Instanzen von ${PRODUCT_NAME} schließen. Beenden Sie vor dem Update alle Instanzen. Ergebnis der Prozessprüfung: $0."
    LangString pveLegacyUninstall 3082 "El desinstalador anterior puede cerrar otras copias de ${PRODUCT_NAME}. Cierre todas las copias antes de actualizar. Resultado de la comprobación de procesos: $0."
    LangString pveLegacyUninstall 2052 "旧版卸载程序可能会关闭 ${PRODUCT_NAME} 的其他实例。升级前请关闭所有运行中的实例。进程检查结果：$0。"

    ; Runs before electron-builder's install section, including in the elevated
    ; inner instance where the built-in process-check hook would be skipped.
    Section -CheckInstallation
      ${IfNot} ${Silent}
      ${OrIf} $hasPerMachineInstallation == 0
      ${OrIf} ${UAC_IsAdmin}
        StrCpy $R2 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
        !insertmacro checkExecutableAvailable
        !insertmacro checkPreviousUninstaller SHELL_CONTEXT
        ${If} $installMode == "all"
          !insertmacro checkPreviousUninstaller HKCU
        ${EndIf}
      ${EndIf}
    SectionEnd
  !endif
!macroend

!macro customUnInstall
  ; Called after multi-user/elevation handling, before any files or registry
  ; entries are removed in either interactive or silent mode.
  StrCpy $R2 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  !insertmacro checkExecutableAvailable
!macroend

!macro customInstall
  ; This marker belongs only to the installed copy. The ZIP uses its own profile.
  FileOpen $0 "$INSTDIR\resources\installer-language" w
  FileWrite $0 "$LANGUAGE"
  FileClose $0
  WriteRegDWORD SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" PathScopedUninstall 1
!macroend

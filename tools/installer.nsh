; 설치 프로그램에 덧붙이는 부분 (package.json › build.nsis.include — electron-builder의 NSIS 틀에 끼워진다)
; 앱이 스스로 업데이트할 때(--updated)는 아무것도 묻지 않는다: 원래 깔려 있던 자리에 설치하고(진행 막대만 보임) 앱을 다시 켠다.
; 틀 그대로 두면 업데이트할 때도 "모든 사용자 / 나만" 화면과 마침 화면에서 멈춰, 누르기 전까지 설치되지 않는다.
; 처음 설치할 때의 화면은 그대로다. .github/workflows/update-test.yml이 Windows에서 확인한다.

!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    ${if} ${isUpdated}
      ${if} $hasPerMachineInstallation == "1"
        StrCpy $isForceMachineInstall "1"
        ${if} $hasPerUserInstallation == "1"
          ; 둘 다 깔려 있으면 "나만" 쪽부터 — 그쪽이 이미 이 버전이면 업데이트를 부른 것은 "모든 사용자" 쪽이다
          ReadRegStr $0 HKCU "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
          ${if} $0 != "${VERSION}"
            StrCpy $isForceMachineInstall "0"
          ${endif}
        ${endif}
      ${endif}
      ${if} $isForceMachineInstall == "0"
        StrCpy $isForceCurrentInstall "1"
      ${endif}
    ${endif}
  !endif
!macroend

!macro customFinishPage
  Function StartApp
    ${if} ${isUpdated}
      StrCpy $1 "--updated"
    ${else}
      StrCpy $1 ""
    ${endif}
    ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  FunctionEnd

  Function finishPagePre
    ${if} ${isUpdated}
      HideWindow
      Call StartApp
      SetErrorLevel 0
      Quit
    ${endif}
  FunctionEnd

  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !define MUI_PAGE_CUSTOMFUNCTION_PRE finishPagePre
  !insertmacro MUI_PAGE_FINISH
!macroend

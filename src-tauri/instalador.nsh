; Que ponerse al día con el instalador de Windows no pueda borrar los datos de kywai (27 dic 2026).
;
; Abierto a mano con kywai ya instalada, proponía «Desinstalar antes de instalar», y el desinstalador ofrece la casilla
; «Eliminar los datos de aplicación»: al equipo le borró todo lo de kywai en su PC al actualizar.

; Se inserta aquí, y no arriba, porque necesita las variables que la plantilla de Tauri declara antes.
!macro NSIS_HOOK_PREFINISHPAGE
  ; Con otra versión instalada se escribe encima, como hace «Actualizar ahora», sin llamar al desinstalador que ya tenía
  ; la persona (las versiones hasta la 2.496.0 no traen lo de abajo). Con la misma versión sigue pudiéndose desinstalar.
  Function kywaiPonerAlDia
    ReadRegStr $0 SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${If} $0 != ""
    ${AndIf} $0 != "${VERSION}"
      StrCpy $UpdateMode 1
    ${EndIf}
  FunctionEnd
  !define MUI_CUSTOMFUNCTION_GUIINIT kywaiPonerAlDia
!macroend

!macro NSIS_HOOK_PREINSTALL
  ; Ya pasada esa pregunta: que los accesos directos se creen como siempre al instalar a mano.
  ${IfNot} ${Silent}
    StrCpy $UpdateMode 0
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Desinstalar de verdad se ejecuta desde una copia en la carpeta temporal. Si se ejecuta desde la propia carpeta de
  ; kywai es que lo lanza un instalador (`_?=`): va a poner otra versión, y los datos no se borran aunque se marque.
  ${If} $EXEDIR == $INSTDIR
    StrCpy $DeleteAppDataCheckboxState 0
  ${EndIf}
!macroend

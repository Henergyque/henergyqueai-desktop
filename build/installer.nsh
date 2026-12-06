; Le clic droit « Envoyer à HenergyqueAI » sur tout fichier, pour l'utilisateur
; courant seulement (pas besoin des droits administrateur), retiré à la
; désinstallation.
!macro customInstall
  WriteRegStr HKCU "Software\Classes\*\shell\HenergyqueAI" "" "Envoyer à HenergyqueAI"
  WriteRegStr HKCU "Software\Classes\*\shell\HenergyqueAI" "Icon" "$INSTDIR\HenergyqueAI.exe"
  WriteRegStr HKCU "Software\Classes\*\shell\HenergyqueAI" "MultiSelectModel" "Player"
  WriteRegStr HKCU "Software\Classes\*\shell\HenergyqueAI\command" "" '"$INSTDIR\HenergyqueAI.exe" "--envoyer" "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\*\shell\HenergyqueAI"
!macroend

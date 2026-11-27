!macro customInstall
  ; This marker belongs only to the installed copy. The ZIP uses its own profile.
  FileOpen $0 "$INSTDIR\resources\installer-language" w
  FileWrite $0 "$LANGUAGE"
  FileClose $0
!macroend

; electron-builder guarda una copia del instalador para su actualizador, que esta app no usa: serían 100 MB de más.
!macro customInstall
  RMDir /r "$LOCALAPPDATA\fedeado-updater"
!macroend

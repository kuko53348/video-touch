# Android emulator (Pixel_10a)

- AVDs ya existen en `~/.android/avd` (Pixel_10a, Medium_Tablet); el binario del
  emulador está en `<SDK>/emulator/emulator` y el SDK en
  `~/Library/Android/sdk`. Sin display en este entorno: lanzar con
  `-no-window -gpu swiftshader_indirect -no-audio -no-boot-anim`, `ANDROID_HOME`
  apuntando al SDK, adb de `<SDK>/platform-tools`.
- El APK de debug (`android/app/build/outputs/apk/debug/app-debug.apk`) se
  recompila al tocar el código y ya incluye el `www`; el de `apk_signed/` está
  desactualizado hasta rebuild.
- `capacitor.config.json` fija `androidScheme: https`: el WebView carga del
  servidor local en `https://localhost/...` (peticiones en logcat a ese host),
  así que un 404 de `config.json` es esperado offline.

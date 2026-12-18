# Memory index

Persistent notes for the AI agent working on `video-touch`. One line per entry.
Read this at the start of every session; open the files it points at.

- [Current status](notes/current-status.md) — what is built now, what is verified, what is next: the handover between AIs
- [Project baseline](notes/baseline.md) — template, flet-box version, verified commands
- [Input as a pill](notes/input-pill.md) — iconLeft/iconRight, why bgColor on Input draws a square behind the pill, centered hero
- [Container centering](notes/container-centering.md) — fixed-height Containers hug children at the top unless alignItems/justifyContent center them (pill chips)
- [Adaptive sidebar](notes/adaptive-sidebar.md) — video-touch shell: leftNavBar + bottomBar, Scaffold switches at lg
- [Pro downloader plan](notes/pro-downloader-plan.md) — 4 phases for the full downloader; phase 1 (queue/capture) + listas/hilos/pausa done, formats next
- [Web HD choice replay](notes/web-hd-choice-replay.md) — web HD downloads must keep `ytPair`/`ytFormatId` in `choiceOfEntry` or fetch(undefined) → 404
- [App icon and README](notes/app-icon.md) — `npm run app:icons` draws the yellow download-disc icon; `assets/logo.png` stays a transparent mark; real metadata + Pages URL live in `index.html`/`fletbox.config.json`
- [Android emulator (Pixel_10a)](notes/android-emulator.md) — AVDs en ~/.android/avd; sin display: -no-window -gpu swiftshader_indirect; adb del SDK; debug APK incluye el www, el de apk_signed está desactualizado
- [Android native plugin bridge](notes/android-native-bridge.md) — `Capacitor.Plugins.*.addListener()` returns `{ remove }` synchronously on Android; never chain `.then` on it (crashed Android boot)
- [Search history](notes/search-history.md) — hero moves above results; session-only history behind one FAB + full modal
- [Destructive removal](notes/destructive-removal.md) — confirm file deletion; `removeEntry` cancels active transfers first
- [Lightweight build](notes/lightweight-build.md) — APK is NewPipe + yt-dlp without FFmpeg: 27 MB; HD via mux, no MP3 on native
- [Video player source](notes/video-player-source.md) — YouTube serves no muxed streams: play picture + sound as two synced elements, never an HLS manifest or an audio-only fallback
- [YouTube extraction 2026](notes/youtube-extraction-2026.md) — 403 and LOGIN_REQUIRED are expected: every consumer needs a second source and the error text must reach the screen
- [Playback diagnostics](notes/playback-diagnostics.md) — media failures in `vt.playback-log.v1`, copied from the video menu, for reporting broken streams
- [Android CDP debug](notes/android-cdp-debug.md) — mark the release buildType debuggable to inspect the APK's WebView over adb, then remove the flag

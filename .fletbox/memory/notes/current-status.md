# Status

**Doing:** Video Touch (Snaptube-style downloader) phase 2 + multi-site code-complete and compiling; on-device E2E pending a USB-connected phone. Home is one centered hero (brand, subtitle, one pill `Input` with `iconLeft:'download'` + `iconRight:'search'`), no label, no paste button, no outer box.

**Done and verified:**
- Separate app in this directory (package com.fletbox.video.touch), linked to the local framework checkout. Single-input Home: tabs on top (Buscar/YouTube/Música/Más), brand in the middle, one pill field (link or search, circular button decides), paste button, shared-link intake, genre chips, trending host.
- Native path (framework template + this app): NewPipe info/search/trending, downloadUrl with parallel queue in JS (percent/speed/ETA, cancel deletes partial, retry), publish to public Downloads/VideoTouch, sharedText intent (MainActivity + ACTION_SEND manifest), DownloadService foreground notification, mux() HD merge (video-only MP4 + M4A audio via MediaMuxer), multi-service info (YouTube/SoundCloud/Bandcamp/PeerTube/MediaCCC).
- Web path (no plugin): Piped/Invidious adapters with instance rotation (api.piped.private.coffee first — probed working 2026-12-15), filtered to real audio/video files (no LBRY/HLS), browser download via fetch reader + blob, session playback. HD options hidden on web (no muxer).
- Multi-site path: yt-dlp-android 0.18.1 (library+ffmpeg, Maven Central) in the framework template — ytInfo (formats normalized to the same shape, ytFormatId preserved) and ytDownload (-f selector, +merge to MP4, progress by folder-size polling, cancel via destroyProcessById). ytDownload now also takes `audioFormat`/`audioQuality` and runs `-x --audio-format mp3 --audio-quality 320K` with the bundled ffmpeg, so the app offers real MP3 at 320/128 kbps with an estimated size (native only; web keeps the original streams). App analyze() falls back NewPipe → yt-dlp; startDownload/retry route MP3 through ytDownload. App minSdk 24 + extractNativeLibs + abiFilters arm64-v8a/armeabi-v7a.
- Gates: app verify clean (1 justified HAND_WRITTEN_DOM warning for the download anchor); framework verify + npm test green; assembleDebug BUILD SUCCESSFUL (105 MB debug APK with Python+ffmpeg libs; release can split by ABI); browser E2E analyze of a real YouTube link via the web path (title/thumb/360p option; that instance returns no audio/adaptive streams today, so only 360p was offered).

**Not done / half-done:** on-device analyze→download→publish→play (phone absent from adb at last check); HD mux and yt-dlp runtime behaviour (compile-verified only); signed release (owner sets the FLETBOX_* env himself).

**Next:** connect the phone, install the debug APK, run analyze (audio + HD) → download (screen off) → publish → play, plus one TikTok/Instagram link through ytInfo; then the signed release.

**Blocked:** on-device verification needs the phone reconnected over USB/adb.

- Web engine + video flow: `scripts/engine.mjs` (`npm run engine`, yt-dlp CLI, /api/health|search|info|related|download|mp3|merge) is the web path (Piped stays fallback). Cards open `/video/:id` (Video widget via engine merge, back FAB over the player); the row's download button opens the "Descargar vídeo como" BottomSheet (no header bar, Música/Vídeo groups, every format, primary Descargar). Video page action bar = wide primary pill + headphones (audio-first sheet) + Menu (copiar/compartir/abrir); "Más sugerencias" from YouTube's RD<id> mix via `/api/related` (shared `ui/videoRow.js`). Brand is the yellow accent via `applyAccentPreference('yellow')` in app.js (no hex in screens; yellow dark accent = #facc15, onPrimary dark). Playlists return `{kind:'playlist'}` (web engine / native ytPlaylist) and list every entry in Home.

- Home keeps its visit at module level (`homeState` in `HomeScreen.js`): input text, results, playlist, genre results and tab survive going into `/video/:id` and back, because Scaffold rebuilds the screen on every route change.
- Música tab lists 28 genre chips (Salsa…Latin); the download sheet shows a size on every row (site byte count, else bitrate × duration as `~`); merge/MP3 downloads poll the engine's `/api/job` for a real 0–90% preparation bar. Biblioteca has per-item menus (convert to audio, Bóveda, share, delete).

- Ajustes appearance now really applies and persists: the framework keeps icon pack / Navigation bar / Tab bar / App bar in `src/utils/uiPrefs.js` (localStorage `fletbox-ui`, mirrored on `<body data-…>`), the chrome widgets repaint live on change, and the drawer/sidebar read the same nav theme. Video Touch's Ajustes gets this through `SettingsScreen` with no extra wiring.

**Phase 1 of the pro downloader (2026-12-17):** queue scheduler (concurrency/priority/auto-retry/speed limit/queue pause), download settings at `/descargas/ajustes`, clipboard capture in Home — browser-verified; see [pro-downloader-plan](pro-downloader-plan.md) for the remaining phases.

**Updated:** 2026-12-16 · Ajustes appearance picks (icons/nav/tab/app bar) apply live and persist across reloads; 2026-12-15 · Home state persistence + 28 genre chips; sizes on all formats; engine prepare progress; Biblioteca menus.

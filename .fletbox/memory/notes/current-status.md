# Status

# Session 2026-12-18 · tarde (latest: read this first)
## Session 2026-12-18 · final (reproductor)

- Player: the app's own player first (single element when muxed, split sync otherwise) with the headphones disc mode; YouTube's embed only as last resort (playable() failure, or a code-4 video error - immediate, no renewal wait). Verified on the phone: normal video plays picture+sound in sync, disc mode works, long show falls back to the embed.
- Suggestions: info() shared between player and list, title+artist searches in parallel, painted per chunk, up to 100 (55-58 rows in ~1.5 s; the RD mix tops up slowly).
- Downloader: reconstructed after an accidental git checkout (the www bundle is the only backup - never checkout a file with session work).
- Pending: nothing blocking; the owner asked for these to be committed (latest df5e28a).
## Session 2026-12-18 · noche (sugerencias)

- Suggestions: related() now shares one NewPipe info() with the player (promise cache), paints each source as it arrives (info ~1 s → 20, search ~0.6 s → +20, radio mix ~28 s → 573 entries), cap 100; VideoScreen asks 100 and repaints incrementally.
- The RD radio mix is the only source that reaches 80-100, and it takes ~28-33 s on the phone; the first 20-40 rows show in 1-3 s.
- Phone install blocked: MIUI cancels adb installs (INSTALL_FAILED_USER_RESTRICTED) until "Instalar vía USB" is enabled; the app was uninstalled from the phone per the owner's choice, so it must be installed again.

**Done (web verified on localhost:9090 + engine :8787):**
- Player: ONE media element when the stream is muxed (web merge, muxed NewPipe) - the two-element split asked the same merge URL twice and the second never played. Split stays for native video-only + audio.
- Slider echoes programmatic `update({ value })` through `onPress`: the clock repaint was seeking the audio ~4x/s (72 seeks in 15 s measured). `paintClock` guards its paints with `paintingSeek`. Never update a Slider whose `onPress` seeks.
- Picture drift: correct only past 1 s and at most once per 4 s (a seek discards the buffer: eager correction IS the stutter); the ended→rejoin loop is bounded.
- Verified in the browser: single-element play (1 s per second, 0 seeks), audio-only round trip (disc spins, sound keeps going, picture back), split-stream simulation (two merge URLs): 0 seeks/stalls, drift steady at 0.1 s.

**Warning:** `git checkout -- src/data/downloader.js` discarded the session's uncommitted downloader work. Rebuilt from `www/src/app.js` (the built bundle) guided by `scripts/tests/downloader-formats.test.js` - all tests green again. Never checkout a file that holds session work; the www bundle is the only backup.

**Pending:** native split test on the phone (adb c6d3c34d61a3 was disconnected; the debug APK is rebuilt with everything). Remove `debuggable true` from android/app/build.gradle before the signed release.

---

# Earlier session 2026-12-18

**Doing:** the video page of the APK on the owner's phone (Redmi Note 11, adb serial c6d3c34d61a3), driven over CDP (`debuggable true` is STILL set in `android/app/build.gradle` release → **remove it and rebuild the signed APK before delivering**).

**Works now (verified on the phone):**
- Fixed video page: player + title + action bar stay, only the suggestions scroll; YouTube-shaped skeleton (16:9 player, 160x90 rows).
- Suggestions come from NewPipe's `info().related` → 1–2 s (was 15–30 s via the yt-dlp radio mix). yt-dlp stays as the fallback.
- Playback: YouTube serves no muxed streams, so the page plays picture + sound as two synced elements (hidden `Audio` follows the `Video`); MP4/M4A is ranked before WebM/Opus; HLS manifests are never handed to the player.
- Audio-only mode (headphones, module-level so it survives changing songs): spinning vinyl disc built from the cover (grooves + label + spindle hole), blurred cover behind it, long custom bar (play, clock, Slider seek) with no bg of its own. Tap disc = play/pause.
- Autoplay preference in Ajustes (`src/data/playerPrefs.js`, off by default); the player's error line names the stream, the media error and the network state, then tries one yt-dlp + FFmpeg prepared MP4.
- Download formats: NewPipe streams now expose `ytFormatId` (itag); pairs with direct URLs merge natively, HLS goes through yt-dlp; `scripts/tests/downloader-formats.test.js` proves audio / muxed / pair / MP3 routing (25/25 green).

**Known limits:** YouTube answers LOGIN_REQUIRED or 403 per video/IP; the bundled yt-dlp (2025.11.12) gets 403 on some videos, so the prepared-MP4 rescue and MP3 do not always work.

**Next:** check the audio-mode paint (a screenshot showed the disc missing once; the DOM probe could not confirm because the page changed under it), rerun the four-format device test (it never completed: reinstalls killed it mid-run), then remove the debuggable flag, rebuild the signed APK and update this note.

**Older state (kept for context):** Video Touch (Snaptube-style downloader) phase 2. Home is one centered hero (brand, subtitle, one pill `Input` with `iconLeft:'download'` + `iconRight:'search'`), no label, no paste button, no outer box.

**Done and verified:**
- Separate app in this directory (package com.fletbox.video.touch), linked to the local framework checkout. Single-input Home: tabs on top (Buscar/YouTube/Música/Más), brand in the middle, one pill field (link or search, circular button decides), paste button, shared-link intake, genre chips, trending host.
- Native path (framework template + this app): NewPipe info/search/trending, downloadUrl with parallel queue in JS (percent/speed/ETA, cancel deletes partial, retry), publish to public Downloads/VideoTouch, sharedText intent (MainActivity + ACTION_SEND manifest), DownloadService foreground notification, mux() HD merge (video-only MP4 + M4A audio via MediaMuxer), multi-service info (YouTube/SoundCloud/Bandcamp/PeerTube/MediaCCC).
- Web path (no plugin): Piped/Invidious adapters with instance rotation (api.piped.private.coffee first — probed working 2026-12-15), filtered to real audio/video files (no LBRY/HLS), browser download via fetch reader + blob, session playback. HD options hidden on web (no muxer).
- Native engine: NewPipe Extractor (YouTube, SoundCloud, Bandcamp, PeerTube, MediaCCC) + yt-dlp via youtubedl-android:library, **without** the FFmpeg artifact (2026-12-17). Release APK 27 MB, arm64-v8a only (8.9 MB NewPipe-only; 61 MB with FFmpeg). ytInfo/ytPlaylist/ytDownload cover other sites; HD pairs merge through the native mux() (MediaMuxer), and there is no native MP3 conversion. The web path still runs the full yt-dlp CLI through scripts/engine.mjs. See [Lightweight build](lightweight-build.md).
- Gates: app verify clean (1 justified HAND_WRITTEN_DOM warning for the download anchor); npm test 21/21; assembleRelease BUILD SUCCESSFUL (27 MB release APK); browser E2E analyze of a real YouTube link via the web path (title/thumb/360p option).

**Not done / half-done:** on-device analyze→download→publish→play (phone absent from adb at last check); HD mux on a real device (compile-verified only); signed release (owner sets the FLETBOX_* env himself).

**Next:** connect the phone, install the debug APK, run analyze → download → publish → play (HD through mux), then the signed release.

**Blocked:** on-device verification needs the phone reconnected over USB/adb.

- Web engine + video flow: `scripts/engine.mjs` (`npm run engine`, yt-dlp CLI, /api/health|search|info|related|download|mp3|merge) is the web path (Piped stays fallback). Cards open `/video/:id` (Video widget via engine merge, back FAB over the player); the row's download button opens the "Descargar vídeo como" BottomSheet (no header bar, Música/Vídeo groups, every format, primary Descargar). Video page action bar = wide primary pill + headphones (audio-first sheet) + Menu (copiar/compartir/abrir); "Más sugerencias" from YouTube's RD<id> mix via `/api/related` (shared `ui/videoRow.js`). Brand is the yellow accent via `applyAccentPreference('yellow')` in app.js (no hex in screens; yellow dark accent = #facc15, onPrimary dark). Playlists return `{kind:'playlist'}` (web engine) and list every entry in Home.

- Home keeps its visit at module level (`homeState` in `HomeScreen.js`): input text, results, playlist, genre results and tab survive going into `/video/:id` and back, because Scaffold rebuilds the screen on every route change. The empty hero centers title/subtitle/input; after searching it moves above the results scroller. History is session-only and unbounded; one search FAB opens the full replayable/clearable modal. See [Search history](search-history.md).
- `src/ui/mediaCards.js`: channel/playlist covers that open the shared right `Drawer` with their videos (loaded once, cached); no accordion. Home imports it, and the playlist view reuses `openEntriesDrawer`.
- Playlist view has «Ver vídeos»: the shared right drawer lists every entry numbered; tapping one closes the drawer and opens the video.
- Search sources: the YouTube tab is gone. Below the field, a sideways row (Todo, Canales, Listas, Google, TikTok, Facebook, Instagram) drives the search: Canales/Listas ask NewPipe for those kinds (Java `search` takes a `type`; a playlist opens in-app and a channel expands its first videos in-app via `ChannelInfo` + its Videos tab), and the site tabs open that site's own search in the in-app browser (new tab on the web). Web has no channel/playlist search, so it says so.
- Música tab has no input: genres are a sideways chip row plus five sideways chart rows (Top mundial, Latino, Pop, Rock, Reggaetón) that load lazily on first open; the download sheet shows a size on every row (site byte count, else bitrate × duration as `~`); merge/MP3 downloads poll the engine's `/api/job` for a real 0–90% preparation bar. Biblioteca has per-item menus; deletion asks for confirmation, and only the confirm action removes the entry. See [Destructive removal](destructive-removal.md).

- Ajustes appearance now really applies and persists: the framework keeps icon pack / Navigation bar / Tab bar / App bar in `src/utils/uiPrefs.js` (localStorage `fletbox-ui`, mirrored on `<body data-…>`), the chrome widgets repaint live on change, and the drawer/sidebar read the same nav theme. Video Touch's Ajustes gets this through `SettingsScreen` with no extra wiring.

**Phase 1 of the pro downloader (2026-12-17):** queue scheduler (concurrency/priority/auto-retry/speed limit/queue pause), download settings at `/descargas/ajustes`, clipboard capture in Home — browser-verified; see [pro-downloader-plan](pro-downloader-plan.md) for the remaining phases.

**Lists + threads + pause (2026-12-17):** lists are remembered in `vt.playlists.v1` and shown at `/listas` (from Más → Listas) with Ver / Descargar todo / Quitar; bulk download runs with as many threads as «Hilos de descarga» (1–8, default 3; settings and Home chip); a running list can be paused (held transfers and queued retries stay put), continued and stopped; the list header shows progress + threads. Browser-verified with the 182-video list. Web HD downloads fixed (replayed `ytPair` for HD entries). See [Web HD choice replay](web-hd-choice-replay.md).

**Updated:** 2026-12-17 · «Búsquedas recientes» is now one button that opens the full-history modal (accordion of chips removed). Native engine is NewPipe + yt-dlp without FFmpeg (27 MB APK, arm64-v8a; HD via mux, no MP3 on native) and the input/search work integrated from the feature branches (link extraction, playlist routing, publish state, delete confirmation) with `npm test` 21/21 and `npm run verify` green. Earlier: Android boot fix; README + own app icon + Spanish metadata/Pages URL; lists view + whole-list download with threads/pause; Ajustes appearance persistence; Home state persistence; sizes on all formats; engine prepare progress; Biblioteca menus.

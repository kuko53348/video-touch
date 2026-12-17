# Pro downloader — phased plan (2026-12-17)

The owner asked for «todas las funcionalidades de un descargador pro» and confirmed the whole list by phases.

**Phase 1 (done): queue + link capture.**
- `data/downloadPrefs.js` — `vt.downloadPrefs.v1`: concurrency 1–8 (default 3; choices 1, 2, 3, 4, 6, 8), speed limit kbps (web reader only), autoRetry 0–3 (default 2), clipboardWatch.
- `data/downloader.js` scheduler: `startDownload` enqueues (`queued`), `pump()` starts up to the concurrency limit in order of `priority` desc then `addedAt` asc; failures re-queue with backoff (`retryAt`, `attempts`) while the budget lasts; `retry` is in-place, plus `retryAll`, `downloadNow`, `moveInQueue`, `queueStatus`, `pauseQueue`/`resumeQueue`; `pauseAll`/`resumeAll` now also stop/restart the queue; queue persisted (`queuePaused`, queued entries resume 800 ms after boot); web reader throttles via `holdToLimit`.
- `data/linkGrabber.js` — `extractLinks` (URLs inside share text, dedupe, trailing punctuation, bare id), `readClipboard`, `clipboardInbox` opt-in watcher (2.5 s poll, stops on first denial, offers link once); Home shows a banner «Enlace copiado · Usar / Descartar».
- `screens/DownloadSettingsScreen.js` at `/descargas/ajustes`; Descargas controls have «Ajustes de descargas», «Pausar todo / Continuar todo», «Reintentar fallidas»; queued rows have «Primero / Subir / Bajar».

**Why / gotchas:** a shared Icon/… node is fine here, but the queue entry must store everything needed to run (`baseName`, `streamUrl`, `hdVideoUrl/hdAudioUrl`, `ytPair`, `attempts`, `priority`) because a retry is the same entry, not a new download. The browser tool's `fill` appends to a non-empty Input — clear the field through the input setter + `input` event before typing again.

**Lists work item (2026-12-17, done):** `/listas` screen (`screens/PlaylistsScreen.js`) via Más → Listas; `data/playlists.js` (`vt.playlists.v1`, newest 20, remembers a playlist when opened in Home). `data/playlistQueue.js` runs a whole list with workers = min(`concurrencyNow()`, list length): analyze → `defaultChoiceOf` → `startDownload`, pause (pause active transfers and hold queued ones), resume, cancel; status card shows done/total, hilos, failed and Pausar/Continuar/Detener + Ver descargas. `downloadPrefs` concurrency choices now [1,2,3,4,6,8] and the settings section is «Hilos de descarga». `downloader.pauseDownload` also holds a `queued` entry (`status:'paused', heldFromQueue:true`); `resumeDownload` puts it back in the queue; `failedEntry` keeps a paused entry held instead of re-queuing it behind the pause; `launch`/`retry`/`retryAll` clear `heldFromQueue`.

**Phase 2 (next):** formats + subtitles — audio M4A/MP3/OPUS/FLAC/WAV, video MP4/MKV/WEBM with/without audio, subtitles only (VTT/SRT + language), thumbnail only, time-range cut; playlist selective range/skip-downloaded; resume after reconnect.
**Phase 3:** storage manager (total size, delete by quality/age, destination folder, filename template), history/stats, real vault PIN.
**Phase 4:** engine update yt-dlp / supported-sites list / diagnostics / cookies, background scheduling (WiFi-only, hourly), notifications with cancel.

**Open issue seen in testing:** with 6 concurrent merges via the engine, `/api/merge` sometimes answers HTTP 500 (yt-dlp/ffmpeg contention); auto-retry covers it, but check the engine's temp-dir/job handling before leaning on high thread counts.

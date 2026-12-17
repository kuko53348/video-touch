# Web HD choice replay (2026-12-17)

- `choiceOfEntry` in `data/downloader.js` rebuilt an `hd` entry from `hdVideoUrl`/`hdAudioUrl` alone, dropping `ytPair`. On the web that left `webDownload` with no URL (the browser cannot merge two streams), so `fetch(undefined)` hit the static server and every retry failed with `http 404`.
- **Why:** HD entries carry both representations: the split native URLs (native mux path) and `ytPair` (yt-dlp selector, web `/api/merge`). The HD branch must keep `ytPair`/`ytFormatId` so the web engine runs the same merge the sheet previewed.
- **How to apply:** when touching queue entry fields or `choiceOfEntry`, keep `ytPair`/`ytFormatId` on hd choices; browser fetches must never fall back to `undefined`. Verified with 182-video list downloading 720p via `/api/merge`.

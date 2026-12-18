---
name: lightweight-build
description: APK ships NewPipe + yt-dlp without FFmpeg (27 MB); HD merges via native mux
metadata:
  type: decision
---

The native APK carries NewPipe Extractor plus `youtubedl-android:library` (yt-dlp + Python) and **not** the `:ffmpeg` artifact. `abiFilters` is `arm64-v8a` only. Measured release APK: 27 MB (8.9 MB NewPipe-only, 61 MB with FFmpeg, 102 MB with FFmpeg and both ABIs).

**Why:** the owner wanted the multi-site extraction back but chose to skip FFmpeg's ~34 MB after seeing the breakdown. Python accounts for ~14 MB of the APK.

**How to apply:** `ytInfo`/`ytPlaylist`/`ytDownload` in `NewPipePlugin.java` are the yt-dlp half; `ytDownload` rejects `audioFormat` (no MP3 without FFmpeg) and never receives a `+` merge selector. HD pairs are downloaded as two streams and merged by the native `mux()` (MediaMuxer). A yt-dlp job runs in its own process, so those entries are not pausable. NewPipe answers first; yt-dlp is the fallback for other sites and lists. The web path (`scripts/engine.mjs`) still uses the full yt-dlp CLI.

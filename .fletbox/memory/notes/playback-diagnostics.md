# Playback diagnostics

- What: media failures are stored in localStorage `vt.playback-log.v1` (40 max) by `src/data/playbackLog.js`: video id, element, stream/itag label, media error code+message, network/ready state, URL host (never the signed URL) and what the app did (recover/embed). The video page's menu (⋮) has «Copiar diagnóstico» to paste it into a chat.
- Why: YouTube refuses streams intermittently per device/IP (error 4, "Format error") and the reason disappears with the page; the owner asked to be able to send it for a future fix (2026-12-18).
- How to apply: when a video «no se reproduce», ask the owner for the copied log first; it says whether it was the embed fallback, a codec refusal (error 4) or a network read error (code 2).

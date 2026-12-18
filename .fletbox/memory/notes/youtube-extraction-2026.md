# YouTube extraction is flaky: expect 403 and LOGIN_REQUIRED

- What: on the same phone, one extraction answered fresh streams, another returned `LOGIN_REQUIRED` (`Sign in to confirm you're not a bot`) from NewPipe while yt-dlp still listed formats, and some stream URLs answered `http 403` when downloaded minutes later. `info()` now exposes `related` (the suggestions from the same page), `ytFormatId` (the itag = yt-dlp's format id) and the real YouTube error instead of the last service's `URL not accepted`.
- Why: every failure looks like a different bug in the UI («algunos videos reproducen otros no»), but it is the same extractor being rate-limited per IP and per URL lifetime.
- How to apply: keep every consumer with a second source (NewPipe → yt-dlp → prepared MP4), never swallow the reason (the error text is the only diagnostic on a release APK), and prefer progressive files over manifests.

## Fallback al cliente android (2026-12-18)

- Motor web (`scripts/engine.mjs`): si una ejecución de yt-dlp con una URL de
  YouTube falla, se repite una vez con `--extractor-args youtube:player_client=android`.
  Es lo único que devolvió URLs directas en esta máquina (sin runtime deno ni
  scripts EJS el cliente web falla en el reto de firma: 403 / «Requested format
  is not available»). Verificado: `/api/merge` 200 con un MP4 real, `/api/info`,
  `/api/related` y playlists 200.
- Plugin Android (`NewPipePlugin.ytInfo`): mismo reintento; `getInfo(request)`
  acepta un `YoutubeDLRequest` con opciones. Verificado en el emulador vía CDP:
  la página del vídeo carga `<video>` (readyState 4, 426×240) + `<audio>` oculto,
  y ambos avanzan juntos al dar play.
- La página `/feed/trending` de YouTube ya no existe (redirige a la home):
  «Tendencias ahora» en web queda vacío y cae a las instancias públicas.

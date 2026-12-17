# App icon and README (2026-12-17)

- Icon source: `scripts/build-app-icons.mjs` draws one inline SVG (yellow download disc + touch rings on `#18181b` / `#facc15`) and sharp renders it. `npm run app:icons` writes `assets/icon.svg`, `assets/logo.png` and `src/assets/icon-{192,512}{,-maskable}.png`.
- `assets/logo.png` must stay the **transparent mark only**: `sync-android-icons.mjs` flattens it for legacy launcher and splash and masks it for the adaptive foreground; an opaque tile there turns into a small square inside Android's circle mask. Maskable PWA icons are full-bleed at 0.82 scale so the rings stay inside Chromium's 80% safe circle.
- `index.html` uses real Spanish metadata, `lang="es"` and `fletbox.config.json` points `update.url` at `https://kuko53348.github.io/video-touch/`. The Pages build makes og/twitter URLs absolute; the live site updates on every push to `master`.
- After changing the icon: `npm run app:icons && npm run android:icons` (Android label is `Video Touch` in `strings.xml` and `capacitor.config.json`).

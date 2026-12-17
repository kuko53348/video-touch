<div align="center">

<img src="src/assets/icon-512.png" width="112" height="112" alt="Icono de Video Touch">

# Video Touch

**Descargador de vídeos y música para web y móvil.** Pega un enlace, elige formato y descarga; o abre una lista y bájala entera con varios hilos, con pausa y continuación.

[**Probar la app online →**](https://kuko53348.github.io/video-touch/)

</div>

## Qué es

Video Touch es una app de descargas al estilo Snaptube, hecha desde cero con [Flet-Box](https://github.com/kuko53348/flet-box) (JavaScript puro, sin framework de UI ajeno). Funciona como PWA instalable en el navegador y como app nativa con Capacitor en Android (iOS preconfigurado).

Interfaz oscura con acento amarillo, pensada para llegar de un enlace o una búsqueda a una descarga en pocos toques.

## Funciones

### Buscar y ver

- Inicio con un único campo: pega un enlace o escribe una búsqueda; el botón decide qué hacer.
- Pestañas **Inicio · YouTube · Música · Más** y barra lateral en pantallas grandes.
- 28 géneros en chips, tendencias y sugerencias; el estado de la búsqueda se conserva al volver de una ficha.
- Página de vídeo: reproductor arriba, botón amarillo «Descargar», botón de auriculares (solo audio), menú y «Más sugerencias».
- Reproductor integrado para lo descargado.
- Biblioteca: lo descargado se organiza en Música y Vídeos, con calidad, duración y tamaño.

### Descargar

- Selector de formatos por grupos (Música / Vídeo), con tamaños y todos los formatos disponibles; por defecto 720p si existe (o el mejor disponible).
- Cola real con hilos configurables (1, 2, 3, 4, 6 u 8; 3 por defecto), prioridad y reintentos automáticos (0–3).
- Progreso, velocidad y tiempo restante en directo; pausar, reanudar y cancelar por descarga, y pausar toda la cola.
- Límite de velocidad opcional (1 MB/s, 3 MB/s, 10 MB/s) en la descarga web.
- Captura de enlaces copiados al portapapeles, opcional y desactivada por defecto; se detiene sola si se deniega el permiso.
- En Android: descarga nativa con notificación y servicio en primer plano, unión de vídeo + audio en HD (mux) y publicación en la carpeta pública Descargas.

### Listas

- Las listas abiertas desde un enlace se recuerdan (hasta 20) y aparecen en **Más → Listas** (`/listas`).
- Cada lista se puede volver a abrir, descargar completa o quitar.
- La descarga de la lista usa el número de hilos configurado, muestra su progreso (`Descargando 12/182 · 6 hilos · título`) y se puede **Pausar**, **Continuar** o **Detener**.
- Una descarga que falla mientras la lista está en pausa se queda en pausa; al continuar, los reintentos vuelven a la cola.

### Ajustes

- **Descargas → Ajustes de descargas**: hilos, límite de velocidad, reintentos y captura del portapapeles.
- **Ajustes**: idioma, fondo, apariencia (iconos, navegación, barra) y acento; los cambios se aplican al momento y se recuerdan entre sesiones.

## Desarrollo

Requisitos: Node.js 20.9 o superior, Python 3 (para `npm run dev`) y `yt-dlp` + `ffmpeg` si vas a usar el motor local.

```bash
npm install
npm run dev      # sirve el código fuente en http://localhost:8000
```

### Motor local (desarrollo web)

El navegador no puede ejecutar `yt-dlp`, así que el repo incluye un motor Node en `scripts/engine.mjs` que resuelve búsqueda, enlaces, formatos, MP3 y uniones HD:

```bash
npm run engine   # http://127.0.0.1:8787 (PORT y YTDLP configurables por entorno)
```

- Usa el `yt-dlp` y el `ffmpeg` instalados en la máquina.
- Endpoints: `/api/health`, `/api/search`, `/api/info`, `/api/related`, `/api/download`, `/api/mp3`, `/api/merge` y `/api/job` (CORS abierto, solo para localhost).
- La app intenta primero el motor local y, si no está disponible, cae a instancias públicas de Piped/Invidious para YouTube. La web publicada en GitHub Pages no tiene motor local, así que ahí se usa ese modo de respaldo.

### Verificación y build

```bash
npm run verify   # parsea los módulos y pasa los gates de API, tipos, UI y estructura
npm run build    # genera el bundle estático en www/ (single app.js)
```

`npm run verify` debe terminar con **0 errores**; el único aviso aceptado es `HAND_WRITTEN_DOM` en `src/data/downloader.js` (la lectura por streaming del lector web necesita un `fetch` + `ReadableStream`).

### Iconos

Los iconos se generan desde el dibujo SVG de `scripts/build-app-icons.mjs` con `sharp`:

```bash
npm run app:icons       # assets/icon.svg, assets/logo.png y src/assets/icon-* (PWA)
npm run android:icons   # mipmaps, icono adaptativo y splash de Android desde assets/logo.png
```

El icono es propio: un botón de descarga amarillo (el acento de la app) con flecha oscura y ondas de toque sobre fondo `#18181b`. No usa recursos de terceros.

### Android e iOS

El proyecto Android (Capacitor) está en `android/`; el código nativo (plugin NewPipe y servicio de descarga) está en `native/android/`.

```bash
npm run android:sync    # build web + cap sync + iconos y splash
npm run android:open    # abrir en Android Studio
npm run android:run     # ejecutar en dispositivo/emulador
flet-box build android  # compilar APK debug
npm run android:sign    # APK release firmado (credenciales en variables de entorno)
```

iOS está preconfigurado pero aún sin inicializar en este repo: `npm run ios:init` crea el proyecto (requiere macOS, Xcode y CocoaPods) y `flet-box build ios` lo compila.

## Estado

- **Web:** funcional y desplegada en GitHub Pages: búsqueda, formatos, cola con hilos, listas completas con pausa, biblioteca y ajustes.
- **Android:** proyecto y código nativo incluidos; el APK debug compila. Pendiente la prueba de extremo a extremo en un dispositivo real (descargas nativas, notificación, mux HD, publicación y portapapeles nativo).
- **iOS:** preconfigurado; sin inicializar ni probar.
- **Próximas fases del descargador:** más formatos (OPUS, FLAC, WAV, MKV/WEBM…), subtítulos VTT/SRT, recorte por tiempo, descarga selectiva de listas (rango y saltar ya descargados), gestor de almacenamiento, historial y estadísticas, bóveda con PIN, actualización del motor y descargas en segundo plano.

## Estructura

```text
video-touch/
├── src/
│   ├── app.js                 arranque, rutas y navegación (pestañas + barra lateral)
│   ├── screens/               Inicio, Vídeo, Reproductor, Descargas, Ajustes de descargas, Listas, Biblioteca y Ajustes
│   ├── data/                  cola y descargas, cola de listas, listas guardadas, preferencias, captura de enlaces, nativo
│   ├── ui/                    selector de formatos, fila de vídeo, sidebar, componentes y animación de descarga
│   ├── core/                  appInfo, i18n, uiPrefs
│   ├── database/              temas y fondos
│   └── assets/                iconos PWA y fuentes
├── scripts/                   engine.mjs, build-app-icons.mjs, sync-android-icons.mjs, sync-ios-assets.mjs y gates
├── native/android/            plugin NewPipe y DownloadService (Java)
├── android/                   proyecto Capacitor Android
├── assets/                    icon.svg y logo.png
├── index.html · manifest.json · service-worker.js · capacitor.config.json · fletbox.config.json
└── .github/workflows/         deploy a GitHub Pages y builds nativos manuales
```

## Despliegue

Cada push a `master` ejecuta `.github/workflows/build.yml`, construye `www/` y lo publica en GitHub Pages:

**https://kuko53348.github.io/video-touch/**

Los builds nativos son manuales desde Actions → **Build video-touch — native (manual)**.

## Créditos

Hecho con [Flet-Box](https://github.com/kuko53348/flet-box). La interfaz, el icono y el código son propios; el proyecto se inspira en el flujo de Snaptube sin usar sus recursos ni su código.

## Licencia

MIT

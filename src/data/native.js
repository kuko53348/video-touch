// data/native.js — the Capacitor side of the APK, mirroring Box Music's
// bridge: the NewPipe plugin does extraction and downloading natively, the
// web layer only chooses formats and shows progress.

/** The Capacitor global, or null in a plain browser. */
const capacitor = () =>
  (typeof window !== 'undefined' ? /** @type {any} */ (window).Capacitor : null) || null;

export const nativePlugin = (name) => capacitor()?.Plugins?.[name] || null;

/** NewPipe extraction/download plugin, or null outside the APK. */
export const newPipe = () => nativePlugin('NewPipe');

/** A local file path -> URL the WebView can play (convertFileSrc). */
export const fileSrc = (path) => {
  if (!path) return path;
  if (/^(https?|content|data|blob):/i.test(path)) return path;
  return capacitor()?.convertFileSrc?. (path) || path;
};

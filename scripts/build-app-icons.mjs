// Draws the Video Touch icon once and writes every copy the app serves:
// the PWA icons, the favicon/splash source (src/assets) and assets/logo.png,
// which the Android/iOS scripts turn into launcher, adaptive and splash art.
//
//   node scripts/build-app-icons.mjs
//
// The mark is the app's own download button: a yellow disc (the brand accent,
// #facc15) on the dark surface (#18181b), with a dark download arrow and
// touch-ripple rings around it. Regenerate after editing the drawing below.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsDir = path.join(projectRoot, "assets");
const webAssetsDir = path.join(projectRoot, "src", "assets");

const BRAND_DARK = "#18181b";
const ACCENT = "#facc15";

const defs = (id) => `
  <defs>
    <linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a2a30"/>
      <stop offset="0.55" stop-color="#1b1b1f"/>
      <stop offset="1" stop-color="#0f0f11"/>
    </linearGradient>
    <linearGradient id="${id}gold" x1="0.15" y1="0.08" x2="0.88" y2="0.96">
      <stop offset="0" stop-color="#ffe066"/>
      <stop offset="0.45" stop-color="${ACCENT}"/>
      <stop offset="1" stop-color="#dfa500"/>
    </linearGradient>
    <radialGradient id="${id}glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${ACCENT}" stop-opacity="0.26"/>
      <stop offset="0.55" stop-color="${ACCENT}" stop-opacity="0.09"/>
      <stop offset="1" stop-color="${ACCENT}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}sheen" cx="0.32" cy="0.22" r="0.75">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.36"/>
      <stop offset="0.42" stop-color="#ffffff" stop-opacity="0.06"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>`;

// The mark on its own, transparent background (used for assets/logo.png).
const mark = (id, { glow = true } = {}) => `
  ${glow ? `<circle cx="512" cy="512" r="400" fill="url(#${id}glow)"/>` : ""}
  <circle cx="512" cy="512" r="384" fill="none" stroke="${ACCENT}" stroke-opacity="0.26" stroke-width="16"/>
  <circle cx="512" cy="512" r="432" fill="none" stroke="${ACCENT}" stroke-opacity="0.11" stroke-width="12"/>
  <circle cx="512" cy="518" r="306" fill="#000000" opacity="0.45"/>
  <circle cx="512" cy="512" r="300" fill="url(#${id}gold)"/>
  <circle cx="512" cy="512" r="300" fill="url(#${id}sheen)"/>
  <g fill="none" stroke="${BRAND_DARK}" stroke-width="84" stroke-linecap="round" stroke-linejoin="round">
    <path d="M512 366 V 566"/>
    <path d="M398 498 L 512 612 L 626 498"/>
    <path d="M376 692 H 648"/>
  </g>`;

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${defs("vt")}${body}</svg>`;

// "any" icon: rounded app tile, transparent outside the corners.
const tileSvg = svg(`
  <rect width="1024" height="1024" rx="224" fill="url(#vtbg)"/>
  ${mark("vt")}`);

// Maskable icon: full-bleed background and the mark kept inside the central
// 80% safe circle (Chromium's maskable spec shrinks it automatically).
const maskableSvg = svg(`
  <rect width="1024" height="1024" fill="url(#vtbg)"/>
  <g transform="translate(512 512) scale(0.82) translate(-512 -512)">${mark("vt")}</g>`);

// Mark alone: Android/iOS scripts flatten or mask it themselves onto the
// brand surface, so it carries no tile or background.
const logoSvg = svg(mark("vt", { glow: false }));

const render = async(source, size) => {
  const pipeline = sharp(Buffer.from(source));
  return (size && size !== 1024 ? pipeline.resize(size, size, { kernel: "lanczos3" }) : pipeline)
    .png()
    .toBuffer();
};

await mkdir(assetsDir, { recursive: true });
await mkdir(webAssetsDir, { recursive: true });

await writeFile(path.join(assetsDir, "icon.svg"), tileSvg);
await writeFile(path.join(assetsDir, "logo.png"), await render(logoSvg, 1024));
await writeFile(path.join(webAssetsDir, "icon-512.png"), await render(tileSvg, 512));
await writeFile(path.join(webAssetsDir, "icon-192.png"), await render(tileSvg, 192));
await writeFile(path.join(webAssetsDir, "icon-512-maskable.png"), await render(maskableSvg, 512));
await writeFile(path.join(webAssetsDir, "icon-192-maskable.png"), await render(maskableSvg, 192));

console.log("Icons written: assets/icon.svg, assets/logo.png, src/assets/icon-{192,512}{,-maskable}.png");

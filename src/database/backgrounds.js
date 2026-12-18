// database/backgrounds.js
// The app's background presets: one gradient per id, kept in reactive state so
// the shell repaints when the Settings screen changes it. On top of it, the
// doodle wallpaper behind everything.
import { useState, Storage } from 'flet-box';

export const BACKGROUNDS = [
    { id: 'default', label: 'Default' },
    { id: 'ocean', label: 'Ocean' },
    { id: 'sunset', label: 'Sunset' },
    { id: 'forest', label: 'Forest' }
];

const GRADIENTS = {
    default: '',
    ocean: 'linear-gradient(160deg, #0b2545 0%, #13315c 55%, #08101c 100%)',
    sunset: 'linear-gradient(160deg, #3b0d1a 0%, #7a1f3d 55%, #14060b 100%)',
    forest: 'linear-gradient(160deg, #0b2a1d 0%, #14532d 55%, #06130c 100%)'
};

// ── The wallpaper ─────────────────────────────────────────────────────────
// A chat-app doodle: small outline icons of what this app is about, scattered
// and tilted, tiled behind every screen. Mid slate at a low alpha reads the
// same on the light page and on the dark one, so it needs no theme switch -
// it is texture, not a color the reader should notice.

const DOODLE_COLOR = 'rgba(148, 163, 184, 0.10)';

// Each icon is drawn around its own center (0,0), roughly 14x14.
const DOODLE_ICONS = {
    play: '<path d="M-4 -5.5 L5.5 0 L-4 5.5 Z"/>',
    music: '<path d="M2.5 -6.5 v9.5"/><circle cx="-0.8" cy="4.6" r="2.8"/><path d="M2.5 -6.5 c2 0 3.6 0.9 4.4 2.2"/>',
    headphones:
        '<path d="M-6 1.5 a6 6 0 0 1 12 0"/><rect x="-7.5" y="1" width="3.2" height="5.2" rx="1.4"/><rect x="4.3" y="1" width="3.2" height="5.2" rx="1.4"/>',
    download: '<path d="M0 -6.5 v8"/><path d="M-4 -1 l4 3.8 4 -3.8"/><path d="M-5.5 6 h11"/>',
    video: '<rect x="-7" y="-4.2" width="9.5" height="8.4" rx="2"/><path d="M2.5 -1.2 l4.5 -2.8 v8 l-4.5 -2.8"/>',
    disc: '<circle r="6.2"/><circle r="1.7"/>',
    heart: '<path d="M0 5.2 C-7.4 1 -7.2 -5.2 -3.2 -5.2 C-1.2 -5.2 0 -3.6 0 -3.6 C0 -3.6 1.2 -5.2 3.2 -5.2 C7.2 -5.2 7.4 1 0 5.2 Z"/>',
    star: '<path d="M0 -6.2 L1.9 -1.9 L6.2 -1.9 L2.7 0.8 L3.9 5.2 L0 2.7 L-3.9 5.2 L-2.7 0.8 L-6.2 -1.9 L-1.9 -1.9 Z"/>',
    eq: '<path d="M-5 4.5 v-5"/><path d="M-2 4.5 v-9"/><path d="M1 4.5 v-3.5"/><path d="M4 4.5 v-7.5"/>',
    mic: '<rect x="-2.6" y="-6.5" width="5.2" height="8.5" rx="2.6"/><path d="M-5 0 a5 5 0 0 0 10 0"/><path d="M0 5 v2.2"/>',
    queue: '<path d="M-6 -3.5 h10"/><path d="M-6 0 h10"/><path d="M-6 3.5 h6"/><circle cx="5" cy="3.5" r="1.3"/>',
    plus: '<path d="M-4.5 0 h9"/><path d="M0 -4.5 v9"/>',
    bell: '<path d="M-4.5 3.2 h9 l-1.2 -2.2 v-2 a3.3 3.3 0 0 0 -6.6 0 v2 z"/><path d="M-1.4 6 a1.6 1.6 0 0 0 2.8 0"/>',
    camera: '<rect x="-6.5" y="-3.8" width="13" height="8.6" rx="2"/><circle cy="0.5" r="2.7"/><path d="M-2.2 -3.8 l1.1 -1.7 h2.2 l1.1 1.7"/>',
    bolt: '<path d="M1 -6.5 L-4 0.5 h3.8 L-1 6.5 L4 -0.5 h-3.8 Z"/>',
    dots: '<circle cx="-4" cy="0" r="1"/><circle cx="0" cy="0" r="1"/><circle cx="4" cy="0" r="1"/>'
};

const DOODLE_TILE = 640;
const DOODLE_CELLS = 5;

// A deterministic scatter (a fixed seed, so the wallpaper is the same on
// every launch): one icon per cell of a grid, jittered, tilted and scaled up.
// Big and faint on purpose - it is texture behind the content, not a set of
// controls the reader could try to press.
let doodleSeed = 7;
const doodleRandom = () => {
    doodleSeed = (doodleSeed * 16807) % 2147483647;
    return doodleSeed / 2147483647;
};
const DOODLE_NAMES = Object.keys(DOODLE_ICONS);
const DOODLE_LAYOUT = [];
for (let row = 0; row < DOODLE_CELLS; row++) {
    for (let column = 0; column < DOODLE_CELLS; column++) {
        const cell = DOODLE_TILE / DOODLE_CELLS;
        DOODLE_LAYOUT.push([
            DOODLE_NAMES[Math.floor(doodleRandom() * DOODLE_NAMES.length)],
            Math.round(column * cell + cell / 2 + (doodleRandom() - 0.5) * cell * 0.55),
            Math.round(row * cell + cell / 2 + (doodleRandom() - 0.5) * cell * 0.55),
            Math.round((doodleRandom() - 0.5) * 60),
            + (2.4 + doodleRandom() * 1.2).toFixed(2)
        ]);
    }
}

const doodleSvg = () =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${DOODLE_TILE}" height="${DOODLE_TILE}" viewBox="0 0 ${DOODLE_TILE} ${DOODLE_TILE}">${DOODLE_LAYOUT.map(
        ([name, x, y, rotate, scale]) =>
            `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})" fill="none" stroke="${DOODLE_COLOR}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${DOODLE_ICONS[name]}</g>`
    ).join('')}</svg>`;

/** The doodle as a CSS `background-image` value, tiled by `backgroundPatternSize`. */
export const backgroundPattern = () => `url("data:image/svg+xml,${encodeURIComponent(doodleSvg())}")`;
export const backgroundPatternSize = () => `${DOODLE_TILE}px ${DOODLE_TILE}px`;

const stored = Storage.getData('background') || 'default';
const [background, setBackgroundState] = useState('template-background', stored);
const [gradient, setGradientState] = useState('template-background-gradient', GRADIENTS[stored] || '');

export const currentBackground = () => background;
export const backgroundGradient = () => gradient;

export const changeBackground = (id) => {
    Storage.saveData('background', id);
    setBackgroundState(id);
    setGradientState(GRADIENTS[id] || '');
};

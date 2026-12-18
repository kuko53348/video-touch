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
// The neon icon sheet behind every screen: it is what the reader sees far
// away behind the content, so it only has to be texture - the screens keep
// their own opaque surfaces on top of it.
// Baked into the asset on purpose: 5% alpha and an 8px blur, so the
// wallpaper never competes with the text (generated once with sharp:
// blur(8).ensureAlpha(0.05), downscaled to 768px wide and palette-compressed).
export const backgroundPattern = () => 'url(./src/assets/wallpaper.png)';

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

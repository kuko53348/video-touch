// database/backgrounds.js
// The app's background system: a gradient per preset (the shell repaints when
// the reader changes it in Settings), the "cover" one tinted by the video that
// is open, and the wallpaper doodle behind everything.
import { useState, Storage, getTheme } from 'flet-box';

export const BACKGROUNDS = [
    { id: 'cover', label: 'Carátula' },
    { id: 'default', label: 'Default' },
    { id: 'ocean', label: 'Ocean' },
    { id: 'sunset', label: 'Sunset' },
    { id: 'forest', label: 'Forest' },
    { id: 'black', label: 'Negro' }
];

const GRADIENTS = {
    default: '',
    ocean: 'linear-gradient(160deg, #0b2545 0%, #13315c 55%, #08101c 100%)',
    sunset: 'linear-gradient(160deg, #3b0d1a 0%, #7a1f3d 55%, #14060b 100%)',
    forest: 'linear-gradient(160deg, #0b2a1d 0%, #14532d 55%, #06130c 100%)',
    black: '#000000'
};

// ── The wallpaper ─────────────────────────────────────────────────────────
// The neon icon sheet behind every screen: it is what the reader sees far
// away behind the content, so it only has to be texture - the screens keep
// their own opaque surfaces on top of it. Two baked assets, one per mode
// (generated with sharp at 5% alpha and a blur): the colored sheet is
// invisible on the dark page and muddy on the light one, so light gets its
// own inverted, gray version. It is read when the shell is built, and the
// shell reloads when the mode changes (see app.js).
// The mode is read from the saved preference (and the system), not from
// getTheme(): the shell is built before applyPalette runs, so getTheme()
// still answers the default there.
const currentMode = () => {
    try {
        const saved = localStorage.getItem('fletbox-theme');
        if (saved) return saved;
        return window.matchMedia?. ('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } catch {
        return 'dark';
    }
};
export const backgroundPattern = () =>
    currentMode() === 'light' ? 'url(./src/assets/wallpaper-light.png)' : 'url(./src/assets/wallpaper.png)';

// ── The "cover" background ────────────────────────────────────────────────
// Tinted by whatever the reader has open: the video's own artwork, darkened
// so text stays readable on top. It repaints when a video opens, so the shell
// asks for the current value through the reactive state below.
const COVER_TINT = 'linear-gradient(180deg, rgba(9, 9, 11, 0.45) 0%, rgba(9, 9, 11, 0.92) 78%)';
const coverGradient = (url) => (url ? `${COVER_TINT}, url("${url}") center / cover no-repeat` : '');

const stored = Storage.getData('background') || 'default';
const [background, setBackgroundState] = useState('template-background', stored);
const [coverUrl, setCoverState] = useState('template-background-cover', '');
const [gradient, setGradientState] = useState(
    'template-background-gradient',
    stored === 'cover' ? coverGradient(Storage.getData('background-cover') || '') : GRADIENTS[stored] || ''
);

export const currentBackground = () => background;
export const backgroundGradient = () => gradient;

/** The video page calls this when it opens a video: the cover background follows it. */
export const setBackgroundCover = (url) => {
    const clean = String(url || '');
    if (!clean || clean === coverUrl) return;
    Storage.saveData('background-cover', clean);
    setCoverState(clean);
    if (background === 'cover') setGradientState(coverGradient(clean));
};

export const changeBackground = (id) => {
    Storage.saveData('background', id);
    setBackgroundState(id);
    setGradientState(id === 'cover' ? coverGradient(coverUrl || Storage.getData('background-cover') || '') : GRADIENTS[id] || '');
};

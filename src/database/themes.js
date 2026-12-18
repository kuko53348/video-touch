// database/themes.js
// The one place this app changes its colors.
//
// Every widget reads its colors from the framework's tokens (colors.text,
// colors.primary, colors.border...), so a value changed here changes buttons,
// text, inputs, dialogs and every surface at once - no screen has to be
// touched. The yellow brand itself comes from the accent layer in app.js
// (applyAccentPreference); these tokens are everything around it.
import { palettes, registerPalette, getData, saveData, getTheme, applyPalette } from 'flet-box';

// Color theme: one entry per token, starting at the framework's own value.
// Replace a value with a color to change it, or delete a line to keep the
// framework's. Any other token of the palette can be added the same way: this
// object is merged over palettes.light / dark.
const themed = (base) => ({
    // Brand: buttons, active tab, links, focus ring
    primary: base.primary,
    onPrimary: base.onPrimary,
    secondary: base.secondary,
    onSecondary: base.onSecondary,
    // Text
    text: base.text,
    textSecondary: base.textSecondary,
    textDisabled: base.textDisabled,
    // Surfaces: the page, panels, cards and controls
    background: base.background,
    surface: base.surface,
    card: base.card,
    border: base.border,
    divider: base.divider,
    // Feedback: status only, never decoration
    success: base.success,
    warning: base.warning,
    danger: base.danger,
    error: base.error,
});

// One color theme per mode: a value that reads on white rarely reads on the
// dark page, so they are edited separately.
export const colorTheme = {
    light: themed(palettes.light),
    dark: themed(palettes.dark),
};

export const lightColors = { ...palettes.light, ...colorTheme.light };
export const darkColors = { ...palettes.dark, ...colorTheme.dark };

// Registered under the framework's own palette names: setTheme('light') and
// the system preference both open with these colors.
registerPalette('light', lightColors);
registerPalette('dark', darkColors);

// ── Per-token overrides (Ajustes → Colores) ────────────────────────────────
// What the color modal writes: token -> color, per mode, stored so it
// survives a restart. The base is kept aside because re-registering over the
// live palette would make every change permanent (an override could never be
// undone).
const BASE = { light: { ...lightColors }, dark: { ...darkColors } };
const OVERRIDES_KEY = 'vt.color-theme.v1';

export const COLOR_TOKENS = [
    'primary',
    'onPrimary',
    'text',
    'textSecondary',
    'background',
    'surface',
    'card',
    'border',
    'success',
    'warning',
    'danger',
    'focusRing',
];

export const COLOR_TOKEN_LABELS = {
    primary: 'Marca',
    onPrimary: 'Sobre marca',
    text: 'Texto',
    textSecondary: 'Texto suave',
    background: 'Fondo',
    surface: 'Panel',
    card: 'Tarjeta',
    border: 'Borde',
    success: 'Éxito',
    warning: 'Aviso',
    danger: 'Peligro',
    focusRing: 'Foco',
};

const readOverrides = () => {
    try {
        return getData(OVERRIDES_KEY) || {};
    } catch {
        return {};
    }
};

const paintOverrides = () => {
    const overrides = readOverrides();
    for (const mode of ['light', 'dark']) {
        registerPalette(mode, { ...BASE[mode], ...(overrides[mode] || {}) });
    }
    applyPalette(getTheme());
};

/** The color a token shows right now (override, else the base). */
export const colorValue = (token, mode = getTheme()) =>
    (readOverrides()[mode] || {})[token] || (BASE[mode] || BASE.light)[token] || '#000000';

/** The colors offered for any token: the palette's families and neutrals. */
export const colorSwatches = (mode = getTheme()) => {
    const base = BASE[mode] || BASE.light;
    const names = [
        'primary',
        'secondary',
        'success',
        'warning',
        'danger',
        'info',
        'focusRing',
        'text',
        'textSecondary',
        'background',
        'surface',
        'card',
        'border',
        'gray200',
        'gray400',
        'gray600',
        'gray800',
    ];
    return [...new Set(names.map((name) => base[name]).filter(Boolean))];
};

export const setColorToken = (token, value) => {
    const mode = getTheme();
    const overrides = readOverrides();
    overrides[mode] = { ...(overrides[mode] || {}), [token]: value };
    saveData(OVERRIDES_KEY, overrides);
    paintOverrides();
};

export const resetColorTheme = () => {
    saveData(OVERRIDES_KEY, {});
    paintOverrides();
};

// Saved overrides apply from the first paint, without flashing the base.
const saved = readOverrides();
for (const mode of ['light', 'dark']) {
    registerPalette(mode, { ...BASE[mode], ...(saved[mode] || {}) });
}

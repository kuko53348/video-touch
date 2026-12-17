// core/uiPrefs.js
// Shell preferences (sidebar pin, rail position): Ajustes edits them and the
// navigation reads them. Chrome, not content.
import { getData, saveData } from 'flet-box';

const KEY = 'app.ui.v1';
const DEFAULTS = { sidebarPinned: true, railPosition: 'center' };

const listeners = new Set();
let state = { ...DEFAULTS };
try {
    Object.assign(state, getData(KEY) || {});
} catch {
    // Storage unavailable (private mode): defaults for this session.
}

export const uiPrefs = {
    get: () => state,

    set(patch) {
        state = { ...state, ...patch };
        try {
            saveData(KEY, state);
        } catch {
            // Storage unavailable: this session keeps the change.
        }
        for (const listener of [...listeners]) listener(state);
    },

    subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete (listener);
    }
};

/** The pin as the shell reads it: anything but an explicit false is pinned. */
export const sidebarPinnedNow = () => uiPrefs.get().sidebarPinned !== false;

/** @returns {'top' | 'center' | 'bottom'} The rail position, defaulting to center. */
export const currentRailPosition = () => {
    switch (uiPrefs.get().railPosition) {
        case 'top':
            return 'top';
        case 'bottom':
            return 'bottom';
        default:
            return 'center';
    }
};

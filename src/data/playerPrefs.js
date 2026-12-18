// data/playerPrefs.js — how the player behaves, kept apart from the
// download queue's own settings. Off by default: a video that starts by
// itself, with sound, is the last thing a reader wants on a phone.
import { getData, saveData } from 'flet-box';

const KEY = 'vt.playerPrefs.v1';

const readStored = () => {
    try {
        return getData(KEY) || {};
    } catch {
        // Storage unavailable (private mode): the defaults hold this session.
        return {};
    }
};

const stored = readStored();
let state = { autoplay: Boolean(stored.autoplay) };
const listeners = new Set();

export const playerPrefs = {
    get: () => ({ ...state }),

    subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete (listener);
    },

    set(patch = {}) {
        state = {
            autoplay: patch.autoplay === undefined ? state.autoplay : Boolean(patch.autoplay)
        };
        try {
            saveData(KEY, state);
        } catch {
            // Storage unavailable: the value holds for this session.
        }
        for (const listener of [...listeners]) listener({ ...state });
        return { ...state };
    }
};

/** Whether a video may start playing by itself. */
export const autoplayOn = () => state.autoplay;

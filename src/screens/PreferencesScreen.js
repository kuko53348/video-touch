// screens/PreferencesScreen.js
// The app manager: the framework's Settings screen, wired to this app's
// language, background and shell presets. Each app trims it with its own rows.
import { SettingsScreen as FletBoxSettings, Column, Container, Row, Text, Switch, colors } from 'flet-box';
import { APP_NAME, APP_VERSION, APP_REPO, FRAMEWORK_REPO } from '../core/appInfo.js';
import { LANGUAGES, currentLanguage, changeLanguage } from '../core/i18n.js';
import { BACKGROUNDS, currentBackground, changeBackground } from '../database/backgrounds.js';
import { uiPrefs, sidebarPinnedNow, currentRailPosition } from '../core/uiPrefs.js';
import { playerPrefs, autoplayOn } from '../data/playerPrefs.js';

// The framework's Settings screen owns the shell; the rows below it are this
// app's own (how the video page plays).
const playbackRows = () =>
    Container({
        width: '100%',
        gap: 4,
        paddingLeft: 16,
        paddingRight: 16,
        paddingBottom: 24,
        children: [
            Switch({
                label: 'Reproducir automáticamente',
                value: autoplayOn(),
                activeColor: colors.primary,
                onPress: (value) => playerPrefs.set({ autoplay: value })
            }),
            Text({
                text: 'El vídeo empieza solo al abrir la página.',
                size: 14,
                color: colors.textSecondary,
                lineHeight: 1.5
            })
        ]
    });

export const PreferencesScreen = () =>
    Column({
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
        gap: 0,
        children: [
            FletBoxSettings({
    appName: APP_NAME,
    appVersion: APP_VERSION,
    appRepo: APP_REPO,
    frameworkRepo: FRAMEWORK_REPO,
    // Languages: the choice is stored and the app reads it through t().
    languages: LANGUAGES,
    language: currentLanguage().valueOf(),
    onLanguage: (id) => {
        changeLanguage(id);
        // Labels are built at render time: one reload repaints the shell.
        location.reload();
    },
    // Theme is the framework's own; the background is this app's gradient.
    backgrounds: BACKGROUNDS,
    background: currentBackground().valueOf(),
    onBackground: (id) => changeBackground(id),
    // Shell sidebar prefs (the same store the sidebar reads).
    sidebarPinned: sidebarPinnedNow(),
    onSidebarPinned: (pinned) => uiPrefs.set({ sidebarPinned: pinned }),
            railPosition: currentRailPosition(),
            onRailPosition: (id) => uiPrefs.set({ railPosition: id })
            }),
            playbackRows()
        ]
    });

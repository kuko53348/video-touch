// screens/PreferencesScreen.js
// The app manager: the framework's Settings screen, wired to this app's
// language, background and shell presets, plus this app's own rows (playback
// and the color editor).
import {
    SettingsScreen as FletBoxSettings,
    Column,
    Container,
    Text,
    Switch,
    Button,
    Modal,
    ThemeSystem,
    colors
} from 'flet-box';
import { APP_NAME, APP_VERSION, APP_REPO, APP_COMMUNITY, APP_LICENSE, FRAMEWORK_REPO } from '../core/appInfo.js';
import { LANGUAGES, currentLanguage, changeLanguage } from '../core/i18n.js';
import { BACKGROUNDS, currentBackground, changeBackground } from '../database/backgrounds.js';
import { uiPrefs, sidebarPinnedNow, currentRailPosition } from '../core/uiPrefs.js';
import { playerPrefs, autoplayOn } from '../data/playerPrefs.js';

// The color editor is the framework's own panel (brightness, contrast, the
// accent families and a custom color), opened in a modal from this screen.
const buildColorEditor = () => {
    let modal = null;
    modal = Modal({
        title: 'Colores',
        ariaLabel: 'Colores',
        content: Column({ width: '100%', gap: 12, children: [ThemeSystem({})] }),
        actions: [Button({ text: 'Listo', onPress: () => modal?.close() })],
        width: '92vw',
        maxWidth: 520,
        maxHeight: '80vh',
        padding: 16,
        borderRadius: 16,
        closeOnOverlayClick: true,
        closeOnEsc: true,
        showCloseButton: true
    });
    return modal;
};

export const PreferencesScreen = () => {
    const colorModal = buildColorEditor();
    const root = Column({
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
                // The community group row and the license in About.
                communityUrl: APP_COMMUNITY,
                license: APP_LICENSE,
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
            // This app's own rows: the colors and how the video page plays.
            Container({
                width: '100%',
                gap: 8,
                paddingLeft: 16,
                paddingRight: 16,
                paddingBottom: 24,
                children: [
                    Button({
                        text: 'Colores',
                        icon: 'palette',
                        variant: 'outlined',
                        color: colors.text,
                        borderColor: colors.border,
                        height: 48,
                        fullWidth: true,
                        onPress: () => colorModal.open()
                    }),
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
            })
        ]
    });
    root.onUnmount(() => colorModal.destroy());
    return root;
};

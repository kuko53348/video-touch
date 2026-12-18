// app.js — Video Touch: paste a link, pick a format, download it, keep it
// in your library. The native half (extraction + download) is the NewPipe
// plugin; this shell is routing and chrome only.
import { runApp, Scaffold, Row, Container, Text, Icon, goTo, getCurrentPath, getTheme, getAccent, getAccentSurfaces, getUiPref, subscribeUiPrefs, colors, ensureErrorReporter, applyAccentPreference, atLeast, subscribe, subscribeTheme } from 'flet-box';
// Registers this app's design tokens. Without it every screen paints
// with the framework's own palette, and the file that looks like the design
// system is decoration.
import './database/themes.js';
import { APP_NAME, APP_VERSION, APP_REPO, FRAMEWORK_REPO } from './core/appInfo.js';
import { backgroundGradient, backgroundPattern } from './database/backgrounds.js';
import { PreferencesScreen } from './screens/PreferencesScreen.js';
import { Sidebar, sidebarWidth } from './ui/Sidebar.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { DownloadsScreen } from './screens/DownloadsScreen.js';
import { DownloadSettingsScreen } from './screens/DownloadSettingsScreen.js';
import { clipboardInbox } from './data/linkGrabber.js';
import { LibraryScreen } from './screens/LibraryScreen.js';
import { PlayerScreen } from './screens/PlayerScreen.js';
import { PlaylistsScreen } from './screens/PlaylistsScreen.js';
import { VideoScreen } from './screens/VideoScreen.js';

// Fill appInfo.js with the repositories this project lives in: the error
// report offers this app's tracker and FletBox's own.
ensureErrorReporter({
    githubRepo: APP_REPO,
    frameworkRepo: FRAMEWORK_REPO,
    appName: APP_NAME,
    appVersion: APP_VERSION
});

// The app's brand is the yellow family (the accent mechanism, not a hex:
// `colors.primary` / `colors.onPrimary` carry it everywhere). A reader who
// already picked another accent in Settings keeps their choice.
applyAccentPreference('yellow');

const TABS = [
    {
        icon: 'home',
        label: 'Inicio',
        route: '/',
        match: (path) => path === '/' || path.startsWith('/listas')
    },
    { icon: 'download', label: 'Descargas', route: '/descargas', match: (path) => path.startsWith('/descargas') },
    { icon: 'library', label: 'Biblioteca', route: '/biblioteca', match: (path) => path.startsWith('/biblioteca') || path.startsWith('/ver') },
    { icon: 'settings', label: 'Ajustes', route: '/ajustes', match: (path) => path.startsWith('/ajustes') },
];

const BottomNav = () => {
    const path = getCurrentPath() || '/';
    const bar = Row({
        id: 'bottom-nav',
        width: '100%',
        bgColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        // Scaffold only pads the bottom when it has no bar of its own: this
        // custom bar carries the home-indicator inset itself. The row has no
        // fixed height, so the padding adds below the tabs instead of
        // squeezing them.
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        flexShrink: 0,
        transition: 'background-color 200ms ease, border-radius 200ms ease, margin 200ms ease',
        children: TABS.map((tab) => {
            const active = tab.match(path);
            return Container({
                id: tab.route === '/descargas' ? 'nav-downloads' : undefined,
                flex: 1,
                paddingTop: 8,
                paddingBottom: 8,
                gap: 4,
                alignItems: 'center',
                cursor: 'pointer',
                'aria-label': tab.label,
                onPress: () => goTo(tab.route),
                children: [
                    Icon({ name: tab.icon, size: 22, color: active ? colors.primary : colors.textSecondary }),
                    Text({ text: tab.label, size: 12, weight: active ? '700' : '500', color: active ? colors.primary : colors.textSecondary }),
                ],
            });
        }),
    });
    // The bar wears the "Tab bar" preset from Ajustes (the same preference the
    // framework's BottomNavigation reads): solid is edge to edge, every other
    // preset is an inset pill with its own surface.
    const paintTheme = () => {
        const preset = {
            solid: { bgColor: colors.surface, borderRadius: 0, borderColor: colors.border, inset: 0 },
            glass: { bgColor: colors.glass, borderRadius: 24, borderColor: colors.glassBorder, inset: 8, backdropFilter: 'blur(16px)' },
            neon: { bgColor: colors.surface, borderRadius: 999, borderColor: colors.primary, inset: 8, boxShadow: `0 0 18px ${colors.primary}` },
            'neon-wave': { bgColor: colors.surface, borderRadius: 999, borderColor: colors.primary, inset: 8, boxShadow: `0 0 18px ${colors.primary}` },
            floating: { bgColor: colors.card, borderRadius: 999, borderColor: colors.border, inset: 8, boxShadow: `0 8px 24px ${colors.shadow}` },
            bounce: { bgColor: colors.surface, borderRadius: 24, borderColor: colors.border, inset: 8 },
            spotlight: { bgColor: colors.card, borderRadius: 999, borderColor: colors.border, inset: 8, boxShadow: `0 -8px 24px ${colors.primary}` },
        }[getUiPref('bartheme') || 'solid'] || {};
        bar.update({
            bgColor: preset.bgColor,
            borderRadius: preset.borderRadius,
            borderColor: preset.borderColor,
            backdropFilter: preset.backdropFilter,
            boxShadow: preset.boxShadow,
            marginLeft: preset.inset,
            marginRight: preset.inset,
            // A themed pill is inset: the width gives back exactly what the
            // margins add, so it never overflows and the corners never sit on
            // the screen edge.
            width: preset.inset ? `calc(100% - ${preset.inset * 2}px)` : '100%',
            // Breathing room on the sides in every preset: the tabs are
            // never glued to the screen edge.
            paddingLeft: 16,
            paddingRight: 16,
            // The gesture inset is margin BELOW a themed pill, not padding
            // inside it: inside, the pill's background ran to the screen edge
            // and it looked glued to the bottom.
            // The gap is OUTSIDE the pill (margin): inside as padding, the
            // border stayed on the screen edge with empty space above the
            // labels instead of below the bar.
            // No sliver of empty space between the labels and the pill's own
            // bottom edge: the tabs define the height.
            paddingBottom: 0,
            marginBottom: preset.inset
                ? 'calc(12px + env(safe-area-inset-bottom, 0px))'
                : 'env(safe-area-inset-bottom, 0px)',
        });
    };
    paintTheme();
    const unsubscribeTheme = subscribeUiPrefs((_, key) => {
        if (key === 'bartheme') paintTheme();
    });
    bar.onUnmount(() => unsubscribeTheme());
    return bar;
};

const app = Scaffold({
    // The background preset the Settings screen writes, bound reactively.
    gradient: backgroundGradient(),
    // The wallpaper behind every screen, stretched to cover the viewport.
    bgImage: backgroundPattern(),
    bgRepeat: 'no-repeat',
    bgSize: 'cover',
    bgPosition: 'center',
    routes: {
        '/': HomeScreen,
        '/descargas/ajustes': DownloadSettingsScreen,
        '/descargas': DownloadsScreen,
        '/listas': PlaylistsScreen,
        '/biblioteca': LibraryScreen,
        '/ver/:id': PlayerScreen,
        '/video/:id': VideoScreen,
        '/ajustes': PreferencesScreen
    },
    bottomBar: () => BottomNav(),
    // The same destinations as the bottom bar, in a CollapsibleSideBar.
    // Scaffold switches between the bottom tabs and sidebar at `md`.
    leftNavBar: () => Sidebar({ items: TABS }),
    leftNavBarWidth: sidebarWidth()
});

// On phones Scaffold's adaptive callback returns false, but its route/theme
// repaint can reveal the still-reserved sidebar slot. Hide it after each repaint.
const syncMobileSidebar = () => {
    if (!atLeast('md')) app.updateLeftNavBar(false);
};
const unsubscribeSidebarRoute = subscribe(syncMobileSidebar);
const unsubscribeSidebarTheme = subscribeTheme(syncMobileSidebar);
// Widgets paint their colors once, at creation: a live theme switch (mode,
// accent or contrast) leaves half the app in the old one. Reloading is the
// honest repaint. The session marker keeps the last signature, so the boot
// itself can never trigger a reload loop.
const themeSignature = () => [getTheme(), getAccent() || '', getAccentSurfaces() ? 'surfaces' : ''].join(':');
let lastThemeSignature = themeSignature();
const unsubscribeThemeReload = subscribeTheme(() => {
    try {
        const signature = themeSignature();
        if (signature === lastThemeSignature) return;
        lastThemeSignature = signature;
        if (sessionStorage.getItem('vt.theme-mode') === signature) return;
        sessionStorage.setItem('vt.theme-mode', signature);
        location.reload();
    } catch {
        // No storage: keep the half-painted app rather than reload forever.
    }
});
app.onUnmount(() => {
    unsubscribeSidebarRoute();
    unsubscribeSidebarTheme();
});
syncMobileSidebar();
runApp(app, 'root');

// The clipboard monitor is opt-in (Descargas → Ajustes de descargas): this
// call only starts it when that preference is already on.
clipboardInbox.sync();

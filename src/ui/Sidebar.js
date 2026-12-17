/* src/ui/Sidebar.js
   Shell left navigation: CollapsibleSideBar with the same tabs as the bottom bar.
   The brand mark is the app icon: it stays in the rail, and the app name joins
   it when the panel expands.
*/
import {
    CollapsibleSideBar,
    Row,
    Text,
    Icon,
    Container,
    colors,
    goTo,
    getCurrentPath,
    subscribe
} from 'flet-box';
import { uiPrefs, sidebarPinnedNow, currentRailPosition } from '../core/uiPrefs.js';

export const SIDEBAR_EXPANDED = 240;
export const SIDEBAR_COLLAPSED = 72;

/** Width the shell must give the sidebar for its current pin. */
export const sidebarWidth = () => (sidebarPinnedNow() ? SIDEBAR_EXPANDED : SIDEBAR_COLLAPSED);

/** App destinations (same as the bottom bar tabs). */
const defaultItems = [
    { icon: 'home', label: 'Inicio', route: '/' },
    { icon: 'download', label: 'Descargas', route: '/descargas' },
    { icon: 'library', label: 'Biblioteca', route: '/biblioteca' },
    { icon: 'settings', label: 'Ajustes', route: '/ajustes' }
];

/** Check if an item matches the current route. */
const isActive = (item, path) => (typeof item.match === 'function' ? item.match(path) : item.route === path);

/** Build a row for a destination. */
const makeRow = (item) => {
    const icon = Icon({ name: item.icon, size: 22, color: colors.textSecondary });
    const label = Text({ text: item.label, size: 14, weight: '500', color: colors.textSecondary, lineClamp: 1 });
    const row = Row({
        width: '100%', height: 44, gap: 12,
        paddingLeft: 12, paddingRight: 12, borderRadius: 999,
        alignItems: 'center', cursor: 'pointer',
        'aria-label': item.label,
        onPress: () => goTo(item.route),
        children: [icon, label]
    });
    return { item, row, icon, label };
};

export const Sidebar = ({ items = [] } = {}) => {
    const menuItems = items.length ? items : defaultItems;
    const currentRoute = getCurrentPath();
    const entries = menuItems.map(makeRow);
    // One mark, two headers: the rail keeps only the icon, the expanded panel
    // puts the app name beside it. The glyph is the app's, not a tab's. Each
    // header gets its own Icon element: a shared node would be moved out of the
    // expanded header the first time the rail paints.
    const brandMark = () => Container({
        width: 32, height: 32, alignItems: 'center', justifyContent: 'center',
        children: [Icon({ name: 'play_circle', size: 24, color: colors.primary, 'aria-label': 'Video Touch' })]
    });
    const sidebar = CollapsibleSideBar({
        id: 'video-touch-sidebar',
        header: Row({
            width: '100%', gap: 12, paddingLeft: 16, alignItems: 'center',
            children: [brandMark(), Text({ text: 'Video Touch', size: 16, weight: '700', color: colors.text, lineClamp: 1 })]
        }),
        collapsedHeader: Row({ width: '100%', paddingLeft: 16, alignItems: 'center', children: [brandMark()] }),
        widthExpanded: SIDEBAR_EXPANDED,
        widthCollapsed: SIDEBAR_COLLAPSED,
        railGroups: [{ items: entries.map((entry) => entry.row), position: 'center' }],
        pinned: sidebarPinnedNow(),
        railPosition: currentRailPosition(),
        railBgColor: colors.surface,
        onPinChange: (pinned) => uiPrefs.set({ sidebarPinned: pinned }),
        onExpansionChange: () => sync()
    });

    const layout = (narrow) => {
        entries.forEach(({ row, label }) => {
            row.update({ width: narrow ? 44 : '100%', justifyContent: narrow ? 'center' : 'flex-start',
                paddingLeft: narrow ? 0 : 12, paddingRight: narrow ? 0 : 12, gap: narrow ? 0 : 12 });
            label.update({ visible: !narrow });
        });
    };
    const paintPanel = () => {
        const expanded = (sidebar.getExpansion?. () || 'rail') !== 'rail';
        sidebar.update({ bgColor: expanded ? colors.surface : 'transparent',
            borderRight: expanded ? `1px solid ${colors.border}` : 'none' });
    };
    const sync = () => { layout((sidebar.getExpansion?. () || 'rail') === 'rail'); paintPanel(); };
    const observer = new ResizeObserver(() => { if (sidebar.getBoundingClientRect().width > 0) sync(); });
    observer.observe(sidebar);

    entries.forEach(({ item, row, icon, label }) => {
        const active = isActive(item, currentRoute);
        row.update({ bgColor: active ? colors.surface : 'transparent' });
        icon.update({ color: active ? colors.primary : colors.textSecondary });
        label.update({ color: active ? colors.primary : colors.textSecondary, weight: active ? '700' : '500' });
    });
    const paint = (path) => {
        entries.forEach(({ item, row, icon, label }) => {
            const active = isActive(item, path);
            row.update({ bgColor: active ? colors.surface : 'transparent' });
            icon.update({ color: active ? colors.primary : colors.textSecondary });
            label.update({ color: active ? colors.primary : colors.textSecondary, weight: active ? '700' : '500' });
        });
    };
    paint(currentRoute);
    const unsubscribe = subscribe(() => paint(getCurrentPath() || '/'));

    // Follow shell prefs (Pin sidebar / Rail position) live.
    const offPrefs = uiPrefs.subscribe(() => {
        if (sidebar.isPinned?. () !== sidebarPinnedNow()) {
            sidebar.setPinned(sidebarPinnedNow());
        }
        sidebar.setRailPosition(currentRailPosition());
        sync();
    });
    sidebar.onUnmount(() => { observer.disconnect(); offPrefs(); });
    return sidebar;
};

/* end Sidebar */

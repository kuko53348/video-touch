// ui/mediaCards.js
// Covers for a channel or a playlist. Pressing one opens the right drawer
// with its videos (loaded once, then cached). Inside the drawer a long press
// starts selecting: several videos can go to the format sheet and the
// download queue in one batch.
import { Column, Row, Container, Text, Icon, Image, Button, Drawer, colors } from 'flet-box';
import { downloader } from '../data/downloader.js';

let drawer = null;
let drawerTitle = null;
let drawerBody = null;
let drawerFooter = null;

let currentTitle = '';
let currentEntries = [];
let selection = new Set();
let selectMode = false;
let ignoreNextPress = false;
let onOpenVideoRef = null;
let onDownloadRef = null;
let onBatchRef = null;

const ensureDrawer = () => {
  if (drawer) return;
  drawerTitle = Text({ text: 'Vídeos', size: 18, weight: '700', color: colors.text, padding: 16 });
  drawerBody = Column({ width: '100%', gap: 4 });
  drawerFooter = Column({ width: '100%', gap: 8, padding: 8 });
  drawer = Drawer({
    position: 'right',
    width: 320,
    header: drawerTitle,
    body: [drawerBody],
    footer: drawerFooter,
  });
};

const hint = (text, color = colors.textSecondary) =>
  Text({ text, size: 12, color, paddingLeft: 16, paddingTop: 8 });

const keyOf = (entry, index) => String(entry.id || entry.url || entry.title || index);

// Long press without touching the DOM: the framework hands us the pointer
// events, so a timer decides when a press became a hold.
const longPressProps = (onLong, ms = 500) => {
  let timer = null;
  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  const start = () => {
    clear();
    timer = setTimeout(() => {
      timer = null;
      ignoreNextPress = true;
      onLong();
    }, ms);
  };
  return {
    onTouchStart: start,
    onTouchEnd: clear,
    onTouchMove: clear,
    onMouseDown: start,
    onMouseUp: clear,
    onMouseLeave: clear,
  };
};

const paintFooter = () => {
  if (!selectMode) {
    drawerFooter.update({ children: [] });
    return;
  }
  drawerFooter.update({
    children: [
      Text({ text: `${selection.size} seleccionados`, size: 12, color: colors.textSecondary }),
      Row({
        width: '100%',
        gap: 8,
        children: [
          Button({
            text: 'Cancelar',
            variant: 'outlined',
            color: colors.textSecondary,
            borderColor: colors.border,
            height: 40,
            flex: 1,
            onPress: () => {
              selectMode = false;
              selection = new Set();
              paintDrawer();
            },
          }),
          Button({
            text: 'Descargar',
            icon: 'download',
            variant: 'filled',
            bgColor: colors.primary,
            color: colors.onPrimary,
            height: 40,
            flex: 1,
            disabled: !selection.size,
            onPress: () => {
              const picked = currentEntries.filter((entry, index) => selection.has(keyOf(entry, index)));
              // The selection stays: the same videos can be sent again with
              // another format, and the drawer shows what was chosen.
              onBatchRef?. (picked);
            },
          }),
        ],
      }),
    ],
  });
};

const paintDrawer = () => {
  drawerTitle.update({ text: selectMode ? `${selection.size} seleccionados` : currentTitle || 'Vídeos' });
  drawerBody.update({
    children: currentEntries.length
      ? currentEntries.map((entry, index) => {
          const key = keyOf(entry, index);
          const picked = selection.has(key);
          return Row({
            width: '100%',
            gap: 8,
            alignItems: 'center',
            paddingLeft: 16,
            paddingRight: 8,
            paddingTop: 8,
            paddingBottom: 8,
            cursor: 'pointer',
            ...longPressProps(() => {
              selectMode = true;
              selection.add(key);
              paintDrawer();
            }),
            onPress: () => {
              if (ignoreNextPress) {
                ignoreNextPress = false;
                return;
              }
              if (!selectMode) return;
              if (picked) selection.delete (key);
              else selection.add(key);
              paintDrawer();
            },
            children: [
              Container({
                width: 64,
                height: 36,
                borderRadius: 8,
                overflow: 'hidden',
                bgColor: colors.surface,
                flexShrink: 0,
                children: entry.thumbnail
                  ? [Image({ src: entry.thumbnail, alt: '', width: '100%', height: '100%', fit: 'cover' })]
                  : [Icon({ name: 'play_arrow', size: 16, color: colors.textSecondary })],
              }),
              Text({
                text: entry.title || `Vídeo ${index + 1}`,
                size: 12,
                color: colors.text,
                flex: 1,
                lineClamp: 2,
              }),
              selectMode
                ? Container({
                    width: 40,
                    height: 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    'aria-label': `${picked ? 'Quitar' : 'Añadir'} ${entry.title || `vídeo ${index + 1}`} de la selección`,
                    onPress: () => {
                      if (picked) selection.delete (key);
                      else selection.add(key);
                      paintDrawer();
                    },
                    children: [
                      Icon({
                        name: picked ? 'check_circle' : 'radio_button_unchecked',
                        size: 24,
                        color: picked ? colors.primary : colors.textDisabled,
                      }),
                    ],
                  })
                : null,
              // Playing stays available while selecting: the checkbox only
              // replaces the download icon.
              Container({
                width: 40,
                height: 40,
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                'aria-label': `Ver ${entry.title || `vídeo ${index + 1}`}`,
                onPress: () => {
                  drawer.close();
                  onOpenVideoRef?. (entry);
                },
                children: [Icon({ name: 'play_arrow', size: 20, color: colors.primary })],
              }),
              selectMode
                ? null
                : Container({
                    width: 40,
                    height: 40,
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    'aria-label': `Descargar ${entry.title || `vídeo ${index + 1}`}`,
                    // The drawer stays open on purpose: the format sheet opens
                    // above it (zIndex) so the choice can be made without
                    // losing the list.
                    onPress: () => onDownloadRef?. (entry),
                    children: [Icon({ name: 'download', size: 20, color: colors.textSecondary })],
                  }),
            ].filter(Boolean),
          });
        })
      : [hint('No se encontraron vídeos.')],
  });
  paintFooter();
};

/**
 * Opens the shared right drawer with a title and a list of videos.
 * @param {string} title
 * @param {any[]} entries
 * @param {{ onOpenVideo?: (entry: any) => void, onDownload?: (entry: any) => void,
 *   onBatch?: (entries: any[]) => void, loading?: boolean, error?: string }} [options]
 */
export const openEntriesDrawer = (
  title,
  entries,
  { onOpenVideo, onDownload, onBatch, loading = false, error = '' } = {},
) => {
  ensureDrawer();
  if (loading || (title && title !== currentTitle)) {
    currentTitle = title || 'Vídeos';
    selection = new Set();
    selectMode = false;
  }
  if (title) currentTitle = title;
  if (onOpenVideo) onOpenVideoRef = onOpenVideo;
  if (onDownload) onDownloadRef = onDownload;
  if (onBatch) onBatchRef = onBatch;
  if (loading) {
    drawerTitle.update({ text: currentTitle });
    drawerBody.update({ children: [hint('Abriendo…')] });
    drawerFooter.update({ children: [] });
  } else if (error) {
    drawerTitle.update({ text: currentTitle });
    drawerBody.update({ children: [hint(error, colors.dangerStrong)] });
    drawerFooter.update({ children: [] });
  } else {
    currentEntries = entries || [];
    paintDrawer();
  }
  drawer.open();
};

const entriesCache = new Map();

/**
 * @param {string} key
 * @param {string} title
 * @param {() => Promise<any[]>} load
 * @param {{ onOpenVideo?: (entry: any) => void, onDownload?: (entry: any) => void,
 *   onBatch?: (entries: any[]) => void }} [options]
 */
const loadAndOpen = (key, title, load, { onOpenVideo, onDownload, onBatch } = {}) => {
  const cached = entriesCache.get(key);
  if (cached) {
    openEntriesDrawer(title, cached, { onOpenVideo, onDownload, onBatch });
    return;
  }
  openEntriesDrawer(title, [], { loading: true, onOpenVideo, onDownload, onBatch });
  load()
    .then((entries) => {
      entriesCache.set(key, entries);
      openEntriesDrawer(title, entries, { onOpenVideo, onDownload, onBatch });
    })
    .catch ((error) => {
      openEntriesDrawer(title, [], { error: String(error?.message || error), onOpenVideo, onDownload, onBatch });
    });
};

const coverRow = ({ cover, rounded = false, title, subtitle, ariaLabel, onPress }) =>
  Row({
    width: '100%',
    gap: 12,
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 16,
    paddingRight: 16,
    cursor: 'pointer',
    'aria-label': ariaLabel,
    onPress,
    children: [
      Container({
        width: 48,
        height: 48,
        borderRadius: rounded ? 999 : 12,
        overflow: 'hidden',
        bgColor: colors.surface,
        flexShrink: 0,
        children: cover
          ? [Image({ src: cover, alt: '', width: '100%', height: '100%', fit: 'cover' })]
          : [Icon({ name: rounded ? 'person' : 'playlist_play', size: 22, color: colors.textSecondary })],
      }),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: title, size: 14, weight: '600', color: colors.text, lineClamp: 1 }),
          Text({ text: subtitle, size: 12, color: colors.textSecondary, lineClamp: 1 }),
        ],
      }),
      Icon({ name: 'chevron_right', size: 22, color: colors.textSecondary }),
    ],
  });

/** A channel: avatar, subscriber count; pressing opens its videos in the drawer.
 * @param {any} item
 * @param {{ onOpenVideo?: (entry: any) => void, onDownload?: (entry: any) => void,
 *   onBatch?: (entries: any[]) => void }} [options]
 */
export const channelCard = (item, { onOpenVideo, onDownload, onBatch } = {}) => {
  const subscribers = Number(item.subscribers);
  return coverRow({
    cover: item.thumbnail,
    rounded: true,
    title: item.title || 'Canal',
    subtitle: [subscribers > 0 ? `${subscribers.toLocaleString('es')} suscriptores` : '', item.artist]
      .filter(Boolean)
      .join(' · '),
    ariaLabel: `${item.title || 'Canal'}${subscribers > 0 ? `, ${subscribers} suscriptores` : ''}`,
    onPress: () =>
      loadAndOpen(
        `channel:${item.url}`,
        item.title || 'Canal',
        () => downloader.channel(item.url).then((info) => info?.entries || []),
        { onOpenVideo, onDownload, onBatch },
      ),
  });
};

/** A playlist: cover, count; pressing opens its videos in the drawer.
 * @param {any} item
 * @param {{ onOpenVideo?: (entry: any) => void, onDownload?: (entry: any) => void,
 *   onBatch?: (entries: any[]) => void }} [options]
 */
export const playlistCard = (item, { onOpenVideo, onDownload, onBatch } = {}) =>
  coverRow({
    cover: item.thumbnail,
    title: item.title || 'Lista',
    subtitle: [item.artist, item.itemCount ? `${item.itemCount} vídeos` : null].filter(Boolean).join(' · '),
    ariaLabel: `${item.title || 'Lista'}${item.itemCount ? `, ${item.itemCount} vídeos` : ''}`,
    onPress: () =>
      loadAndOpen(
        `playlist:${item.url}`,
        item.title || 'Lista',
        () => downloader.analyze(item.url).then((result) => result?.playlist?.entries || []),
        { onOpenVideo, onDownload, onBatch },
      ),
  });

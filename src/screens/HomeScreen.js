// screens/HomeScreen.js — paste a link (or get one shared into the app),
// search, and pick a format. One purpose: leave this screen with a download
// started in the Descargas tab.
import { Column, Row, Container, Text, Icon, Input, Button, Chip, goTo, colors } from 'flet-box';
import { downloader, parseYouTubeId } from '../data/downloader.js';
import { playlistQueue } from '../data/playlistQueue.js';
import { playlists } from '../data/playlists.js';
import { concurrencyNow } from '../data/downloadPrefs.js';
import { newPipe } from '../data/native.js';
import { setPreview } from '../data/preview.js';
import { openFormatSheet } from '../ui/formatSheet.js';
import { clipboardInbox, extractLinks } from '../data/linkGrabber.js';
import { videoRow } from '../ui/videoRow.js';
import { sectionTitle, tab, pill } from '../ui/components.js';
const genreOptions = [
  'Salsa', 'Bachata', 'Merengue', 'Reggaetón', 'Rock', 'Pop',
  'Hip-Hop', 'R&B', 'Reggae', 'Jazz', 'Blues', 'Metal',
  'Punk', 'Indie', 'Country', 'Clásica', 'Cristiana', 'Infantil', 'K-Pop', 'Latin'
];

// Scaffold builds a fresh screen on every route change, so going into a video
// and coming back would otherwise wipe the search someone just did. Keeping
// the last Home state at module level restores the input, the results and the
// active tab exactly as they were.
const homeState = {
  urlText: '',
  playlist: null,
  errorText: '',
  searchItems: [],
  trendingItems: [],
  musicaItems: [],
  mode: 'buscar',
};

export const HomeScreen = () => {
  let urlText = homeState.urlText;
  let playlist = homeState.playlist;
  let busy = false;
  let errorText = homeState.errorText;
  // A neutral line after a batch: "3 en cola · 1 no se pudo analizar".
  let noticeText = '';
  let searchItems = homeState.searchItems;
  let trendingItems = homeState.trendingItems;
  let musicaItems = homeState.musicaItems;
  let mode = homeState.mode;

  const TABS = [
    { id: 'buscar', label: 'Buscar' },
    { id: 'youtube', label: 'YouTube' },
    { id: 'musica', label: 'Música' },
    { id: 'mas', label: 'Más' },
  ];

  function paintMode() {
    homeState.mode = mode;
    tabsRowHost.update({
      children: TABS.map((item) =>
        tab(item.label, mode === item.id, () => {
          mode = item.id;
          paintMode();
        }),
      ),
    });
    heroHost.update({ visible: mode !== 'mas' });
    searchHost.update({ visible: mode !== 'mas' });
    trendingHost.update({ visible: mode === 'youtube' });
    musicaHost.update({ visible: mode === 'musica' });
    masHost.update({ visible: mode === 'mas' });
    paintHeroArea();
  }

  const statusHost = Column({ width: '100%', gap: 8 });
  // A link the clipboard monitor caught while the app was open: offered, not
  // applied — the person decides with «Usar», and a dismissal is remembered.
  const clipboardHost = Container({ width: '100%', paddingLeft: 16, paddingRight: 16 });
  const paintClipboard = () => {
    const link = clipboardInbox.get();
    const show = Boolean(link) && link !== String(urlText || '').trim();
    clipboardHost.update({
      visible: show,
      children: show
        ? [
            Row({
              width: '100%',
              gap: 8,
              padding: 12,
              borderRadius: 12,
              bgColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              children: [
                Icon({ name: 'content_paste', size: 20, color: colors.primary }),
                Text({ text: `Enlace copiado: ${link}`, size: 12, color: colors.textSecondary, flex: 1, lineClamp: 1 }),
                Chip({
                  label: 'Usar',
                  icon: 'check',
                  variant: 'filled',
                  color: colors.onPrimary,
                  bgColor: colors.primary,
                  onPress: () => {
                    urlText = link;
                    homeState.urlText = link;
                    urlField.setValue?. (link);
                    clipboardInbox.dismiss();
                    void analyze(link);
                  },
                }),
                Chip({
                  label: 'Descartar',
                  icon: 'close',
                  variant: 'outlined',
                  color: colors.textSecondary,
                  onPress: () => clipboardInbox.dismiss(),
                }),
              ],
            }),
          ]
        : [],
    });
  };
  const unsubscribeClipboard = clipboardInbox.subscribe(() => {
    if (clipboardHost.isConnected) paintClipboard();
  });
  clipboardInbox.sync();
  const playlistHost = Column({ width: '100%', gap: 4 });
  const searchHost = Column({ width: '100%', gap: 4 });
  const trendingHost = Column({ width: '100%', gap: 4 });
  const tabsRowHost = Row({ width: 'max-content', gap: 24, paddingLeft: 16, paddingRight: 16, paddingTop: 16 });
  const tabsHost = Container({ width: '100%', overflowX: 'auto', children: [tabsRowHost] });
  const heroHost = Column({ width: '100%', maxWidth: 480, alignSelf: 'center', gap: 16, paddingLeft: 16, paddingRight: 16, alignItems: 'center' });
  const heroArea = Container({ width: '100%', flexGrow: 1, justifyContent: 'center', alignItems: 'center', children: [heroHost] });

  // The hero lives in the middle of an empty screen and moves up the moment
  // something appears under it (results, trending, a genre list).
  const paintHeroArea = () => {
    let hasBelow = Boolean(playlist) || busy || Boolean(errorText);
    if (mode === 'buscar') hasBelow = hasBelow || searchItems.length > 0;
    else if (mode === 'youtube') hasBelow = hasBelow || searchItems.length > 0 || trendingItems.length > 0;
    else if (mode === 'musica') hasBelow = hasBelow || musicaItems.length > 0;
    heroArea.update({ flexGrow: hasBelow ? 0 : 1 });
  };

  const musicaResultsHost = Column({ width: '100%', gap: 4 });
  const musicaHost = Column({ width: '100%', gap: 12 });
  const masHost = Column({ width: '100%', gap: 4 });

  const paintStatus = () => {
    if (busy) {
      statusHost.update({
        children: [
          Row({
            gap: 8,
            paddingLeft: 16,
            alignItems: 'center',
            children: [
              Icon({ name: 'progress_activity', size: 20, color: colors.primary }),
              Text({ text: 'Analizando el enlace…', size: 14, color: colors.textSecondary }),
            ],
          }),
        ],
      });
    } else if (errorText) {
      statusHost.update({
        children: [
          Container({
            width: '100%',
            padding: 12,
            borderRadius: 12,
            bgColor: colors.errorBg,
            children: [Text({ text: errorText, size: 14, color: colors.dangerStrong, lineHeight: 1.5 })],
          }),
        ],
      });
    } else if (noticeText) {
      statusHost.update({
        children: [
          Container({
            width: '100%',
            padding: 12,
            borderRadius: 12,
            bgColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            children: [Text({ text: noticeText, size: 14, color: colors.textSecondary, lineHeight: 1.5 })],
          }),
        ],
      });
    } else {
      statusHost.update({ children: [] });
    }
    paintHeroArea();
  };

  const openVideo = (item) => {
    setPreview(item);
    goTo(`/video/${item.id || 'video'}`);
  };

  // A card opens the video page; its download button asks for formats.
  const resultRow = (item) =>
    videoRow(item, {
      onOpen: openVideo,
      onDownload: (picked) => analyze(picked.url || picked.id),
    });

  const paintSearch = () => {
    homeState.searchItems = searchItems;
    paintMode();
    searchHost.update({ children: searchItems.map((item) => resultRow(item)) });
  };

  const paintTrending = (items) => {
    trendingItems = items;
    homeState.trendingItems = items;
    trendingHost.update({
      children: items.length ? [sectionTitle('Tendencias ahora'), ...items.map((item) => resultRow(item))] : [],
    });
    paintHeroArea();
  };

  const playlistActionHost = Column({ width: '100%', paddingLeft: 16, paddingRight: 16, paddingTop: 8, gap: 8 });

  const paintPlaylistAction = () => {
    if (!playlist) {
      playlistActionHost.update({ children: [] });
      return;
    }
    const status = playlistQueue.status();
    if (status.active) {
      const threadsLabel = status.threads > 1 ? ` · ${status.threads} hilos` : '';
      const failedLabel = status.failed ? ` · ${status.failed} fallidos` : '';
      playlistActionHost.update({
        children: [
          Row({
            width: '100%',
            gap: 8,
            alignItems: 'center',
            children: [
              Icon({ name: status.paused ? 'pause_circle' : 'progress_activity', size: 20, color: colors.primary }),
              Text({
                text: `${status.paused ? 'En pausa' : 'Descargando'} ${status.done}/${status.total}${threadsLabel}${failedLabel}${status.currentTitle ? ` · ${status.currentTitle}` : ''}`,
                size: 14,
                color: colors.textSecondary,
                flex: 1,
                lineClamp: 1,
              }),
            ],
          }),
          Row({
            width: '100%',
            gap: 8,
            wrap: 'wrap',
            alignItems: 'center',
            children: [
              status.paused
                ? Button({
                    text: 'Continuar',
                    icon: 'play_arrow',
                    variant: 'outlined',
                    color: colors.primary,
                    borderColor: colors.border,
                    height: 40,
                    borderRadius: 999,
                    onPress: () => playlistQueue.resume(),
                  })
                : Button({
                    text: 'Pausar',
                    icon: 'pause',
                    variant: 'outlined',
                    color: colors.text,
                    borderColor: colors.border,
                    height: 40,
                    borderRadius: 999,
                    onPress: () => playlistQueue.pause(),
                  }),
              Button({
                text: 'Detener',
                icon: 'stop',
                variant: 'outlined',
                color: colors.text,
                borderColor: colors.border,
                height: 40,
                borderRadius: 999,
                onPress: () => playlistQueue.cancel(),
              }),
            ],
          }),
        ],
      });
      return;
    }
    playlistActionHost.update({
      children: [
        Row({
          width: '100%',
          gap: 8,
          wrap: 'wrap',
          alignItems: 'center',
          children: [
            Button({
              text: status.done > 0 ? `Descargar todo otra vez (${status.total})` : 'Descargar todo',
              icon: 'download',
              variant: 'filled',
              bgColor: colors.primary,
              color: colors.onPrimary,
              height: 40,
              borderRadius: 999,
              onPress: () => void playlistQueue.start(playlist.entries),
            }),
            Chip({
              label: `${concurrencyNow()} ${concurrencyNow() === 1 ? 'hilo' : 'hilos'}`,
              icon: 'tune',
              variant: 'outlined',
              color: colors.textSecondary,
              borderColor: colors.border,
              onPress: () => goTo('/descargas/ajustes'),
            }),
          ],
        }),
      ],
    });
  };

  const unsubscribePlaylist = playlistQueue.subscribe(() => {
    if (playlistActionHost.isConnected) paintPlaylistAction();
  });

  const paintPlaylist = (list) => {
    playlist = list;
    homeState.playlist = list;
    playlistHost.update({ visible: true,
      children: [
        sectionTitle(list.title || 'Lista'),
        Text({
          text: `${list.itemCount || list.entries.length} vídeos`,
          size: 14,
          color: colors.textSecondary,
          paddingLeft: 16,
          paddingRight: 16,
        }),
        playlistActionHost,
        ...list.entries.map((entry) =>
          resultRow({
            ...entry,
            url: entry.url || (entry.id ? `https://www.youtube.com/watch?v=${entry.id}` : ''),
          }),
        ),
      ],
    });
    paintPlaylistAction();
    paintHeroArea();
  };

  // A link is analysed into one of two things: a single video (its formats
  // open in the "Descargar vídeo como" sheet) or a playlist (every entry is
  // listed so each one can be played or downloaded).
  const analyze = async(input) => {
    if (busy) return;
    busy = true;
    errorText = '';
    noticeText = '';
    homeState.errorText = '';
    playlist = null;
    homeState.playlist = null;
    playlistHost.update({ visible: false, children: [] });
    paintStatus();
    let result = null;
    try {
      result = await downloader.analyze(input);
    } catch (error) {
      errorText = String(error?.message || error);
    }
    homeState.errorText = errorText;
    busy = false;
    paintStatus();
    if (!result) return;
    if (result.playlist) {
      playlists.remember(result.playlist);
      paintPlaylist(result.playlist);
      return;
    }
    openFormatSheet(result);
  };

  // Every link in the box, in order: full URLs (even inside a share message)
  // and bare YouTube ids. Two or more queue a batch instead of a sheet.
  const linksIn = (text) => extractLinks(text);

  // The format a batch takes without asking: the best muxed video, then HD,
  // then the best audio, then MP3.
  const defaultChoiceOf = (result) =>
    result?.videoOptions?.[0] || result?.hdOptions?.[0] || result?.audioOptions?.[0] || result?.mp3Options?.[0] || null;

  const queueBatch = async(links) => {
    if (busy) return;
    busy = true;
    errorText = '';
    noticeText = '';
    paintStatus();
    let queued = 0;
    let skipped = 0;
    for (const link of links) {
      try {
        const result = await downloader.analyze(link);
        const choice = result?.playlist ? null : defaultChoiceOf(result);
        if (!choice) {
          skipped += 1;
          continue;
        }
        downloader.startDownload(result, choice);
        queued += 1;
      } catch {
        skipped += 1;
      }
    }
    busy = false;
    noticeText = skipped
      ? queued + ' en cola · ' + skipped + ' no se pudieron analizar.'
      : queued + ' descargas en cola.';
    paintStatus();
  };

  const runSearch = async(query) => {
    if (busy || !String(query || '').trim()) return;
    busy = true;
    errorText = '';
    noticeText = '';
    homeState.errorText = '';
    paintStatus();
    try {
      searchItems = await downloader.searchVideos(query);
    } catch (error) {
      searchItems = [];
      errorText = String(error?.message || error);
    }
    homeState.searchItems = searchItems;
    homeState.errorText = errorText;
    busy = false;
    paintStatus();
    paintSearch();
  };

  const urlField = Input({
    placeholder: 'Pega un enlace o busca un vídeo…',
    value: homeState.urlText,
    iconLeft: 'download',
    iconRight: 'search',
    iconColor: colors.textSecondary,
    onIconPress: () => submitHero(),
    size: 'large',
    fullWidth: true,
    variant: 'outlined',
    borderRadius: 999,
    onEnter: (value) => {
      urlText = value;
      homeState.urlText = value;
      submitHero();
    },
    onChange: (value) => {
      urlText = value;
      homeState.urlText = value;
      if (clipboardHost.isConnected) paintClipboard();
    },
  });

  // One single input for everything: a link gets analysed, anything else
  // gets searched — the circular button decides on its own.
  const submitHero = () => {
    const text = String(urlText || '').trim();
    if (!text || busy) return;
    const links = linksIn(text);
    if (links.length > 1) void queueBatch(links);
    else if (links.length === 1) void analyze(links[0]);
    else if (parseYouTubeId(text)) void analyze(text);
    else void runSearch(text);
  };

  // Browse video sites inside the app (APK): the browser hands back the page
  // URL and the media file it actually loaded, analyzed like a pasted link
  // (the media URL wins: an embedded player is often not extractable).
  const browseWeb = async() => {
    if (busy) return;
    try {
      const picked = await downloader.openBrowser(urlText || 'https://www.youtube.com');
      const url = picked?.media || picked?.url;
      if (!url) return;
      urlText = url;
      homeState.urlText = url;
      urlField.setValue?. (url);
      void analyze(url);
    } catch (error) {
      // Closing the browser is not a failure.
      if (/cancel/i.test(String(error?.message || ''))) return;
      errorText = String(error?.message || error);
      homeState.errorText = errorText;
      paintStatus();
    }
  };

  // The hero: the brand, one line of what the app does, and the pill — the
  // same shape as the reference app's home.
  heroHost.update({
    children: [
      Text({ text: 'Video Touch', size: 40, weight: '700', color: colors.primary, align: 'center' }),
      Text({
        text: 'Descarga música y vídeos para verlos sin conexión.',
        size: 14,
        color: colors.textSecondary,
        align: 'center',
        lineHeight: 1.5,
      }),
      urlField,
      // The APK can browse video sites in-app and bring the page URL back;
      // on the web there is no WebView to capture it, so the chip is not shown
      // (pasting the link in the field above does the same job there).
      newPipe()?.openBrowser
        ? Chip({
            label: 'Navegar por webs de vídeo',
            icon: 'travel_explore',
            variant: 'outlined',
            color: colors.primary,
            onPress: () => void browseWeb(),
          })
        : null,
    ].filter(Boolean),
  });

  const runMusica = async(genre) => {
    if (busy) return;
    busy = true;
    errorText = '';
    homeState.errorText = '';
    paintStatus();
    try {
      const items = await downloader.searchVideos(genre);
      musicaItems = items;
      homeState.musicaItems = items;
      musicaResultsHost.update({ children: items.map((item) => resultRow(item)) });
      paintHeroArea();
    } catch (error) {
      errorText = String(error?.message || error);
      homeState.errorText = errorText;
    }
    busy = false;
    paintStatus();
  };

  musicaHost.update({
    children: [
      sectionTitle('Música por género'),
      Row({
        width: '100%',
        // No extra gap: the Chip wrapper already carries the 40-unit tap
        // target, so any gap here only stretches the section taller.
        gap: 0,
        paddingLeft: 16,
        paddingRight: 16,
        wrap: 'wrap',
        children: [
          'Salsa',
          'Reguetón',
          'Pop',
          'Rock',
          'Electrónica',
          'Baladas',
          'Rap',
          'Vallenato',
          'Bachata',
          'Merengue',
          'Cumbia',
          'Bolero',
          'Flamenco',
          'Trap',
          'Hip-Hop',
          'R&B',
          'Reggae',
          'Jazz',
          'Blues',
          'Metal',
          'Punk',
          'Indie',
          'Country',
          'Clásica',
          'Cristiana',
          'Infantil',
          'K-Pop',
          'Latin',
        ].map((genre) =>
          pill(genre, false, () => runMusica(genre), 'music_note'),
        ),
      }),
      musicaResultsHost,

  const genreDropdown = Dropdown({
    label: 'Género',
    options: genreOptions,
    onPress: (value) => {
      runMusica(typeof value === "string" ? value : (value?.label ?? value?.value ?? ''));
    },
  })
    ],
  });

  const masRow = (icon, label, route) =>
    Container({
      width: '100%',
      paddingTop: 12,
      paddingBottom: 12,
      paddingLeft: 16,
      paddingRight: 16,
      cursor: 'pointer',
      'aria-label': label,
      onPress: () => goTo(route),
      children: [
        Row({
          gap: 12,
          alignItems: 'center',
          children: [
            Icon({ name: icon, size: 24, color: colors.primary }),
            Text({ text: label, size: 16, weight: '500', color: colors.text, flex: 1 }),
            Icon({ name: 'chevron_right', size: 20, color: colors.textSecondary }),
          ],
        }),
      ],
    });

  masHost.update({
    children: [
      masRow('download', 'Descargas', '/descargas'),
      masRow('playlist_play', 'Listas', '/listas'),
      masRow('library', 'Biblioteca', '/biblioteca'),
      masRow('settings', 'Ajustes', '/ajustes'),
    ],
  });

  // Restore the previous visit (coming back from a video or another tab):
  // the same input text, results, playlist and active tab. A list opened
  // from the "Listas" screen wins over whatever playlist was here before.
  const pendingPlaylist = playlists.takePending();
  if (pendingPlaylist) {
    paintPlaylist(pendingPlaylist);
  } else if (playlist) {
    paintPlaylist(playlist);
  }
  if (trendingItems.length) paintTrending(trendingItems);
  if (musicaItems.length) musicaResultsHost.update({ children: musicaItems.map((item) => resultRow(item)) });
  paintMode();
  if (searchItems.length) paintSearch();
  if (errorText) paintStatus();

  const root = Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    gap: 16,
    children: [
      tabsHost,
      heroArea,
      clipboardHost,
      statusHost,
      playlistHost,
      searchHost,
      trendingHost,
      musicaHost,
      masHost,
    ],
  });

  // Shared into the app ("Share → Video Touch") or already waiting when the
  // APK was opened from another app: analyse it straight away.
  const plugin = newPipe();
  let sharedHandle = null;
  if (plugin) {
    const useShared = (result) => {
      const text = result?.text;
      if (text) {
        urlText = text;
        homeState.urlText = text;
        urlField.setValue?. (text);
        void analyze(text);
      }
    };
    const pendingShared = plugin.getSharedText?. ();
    if (pendingShared && typeof pendingShared.then === 'function') {
      pendingShared.then(useShared).catch (() => {});
    } else {
      useShared(pendingShared);
    }
    // Capacitor Android's plugin JS returns { remove } synchronously while
    // the registerPlugin proxy returns a Promise; accept both shapes.
    const handle = plugin.addListener?. ('sharedText', useShared);
    if (handle && typeof handle.then === 'function') {
      handle
        .then((resolved) => {
          sharedHandle = resolved;
        })
        .catch (() => {});
    } else {
      sharedHandle = handle || null;
    }
  }
  downloader
    .trending()
    .then((items) => {
      if (items.length) paintTrending(items);
    })
    .catch (() => {});

  root.onUnmount = () => {
    sharedHandle?.remove?. ();
    unsubscribeClipboard?. ();
    homeState.urlText = urlText;
    homeState.playlist = playlist;
    homeState.errorText = errorText;
    homeState.searchItems = searchItems;
    homeState.trendingItems = trendingItems;
    homeState.musicaItems = musicaItems;
    homeState.mode = mode;
    unsubscribePlaylist?. ();
  };

  return root;
};

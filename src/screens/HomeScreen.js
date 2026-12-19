// screens/HomeScreen.js — paste a link (or get one shared into the app),
// search, and pick a format. One purpose: leave this screen with a download
// started in the Descargas tab.
import { Column, Row, Container, Stack, FloatingActionButton, Text, Icon, Image, Input, Button, Chip, Modal, goTo, colors } from 'flet-box';
import { downloader, parseYouTubeId } from '../data/downloader.js';
import { playlistQueue } from '../data/playlistQueue.js';
import { playlists } from '../data/playlists.js';
import { concurrencyNow } from '../data/downloadPrefs.js';
import { newPipe } from '../data/native.js';
import { setPreview } from '../data/preview.js';
import { clearSearchHistory, recordSearch, selectSearch } from '../data/searchHistory.js';
import { openFormatSheet, audioChoicesOf, videoChoicesOf, defaultChoiceOf as pickDefaultChoice } from '../ui/formatSheet.js';
import { clipboardInbox, extractLinks } from '../data/linkGrabber.js';
import { videoRow } from '../ui/videoRow.js';
import { channelCard, playlistCard, openEntriesDrawer } from '../ui/mediaCards.js';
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
  searchHistory: [],
  hasSearched: false,
  trendingItems: [],
  musicaItems: [],
  mode: 'buscar',
};

export const HomeScreen = () => {
  let urlText = homeState.urlText;
  let playlist = homeState.playlist;
  let busy = false;
  let errorText = homeState.errorText;
  let hasSearched = homeState.hasSearched;
  // A neutral line after a batch: "3 en cola · 1 no se pudo analizar".
  let noticeText = '';
  let clipboardVisible = false;
  let searchItems = homeState.searchItems;
  let trendingItems = homeState.trendingItems;
  let musicaItems = homeState.musicaItems;
  let mode = homeState.mode;
  if (mode === 'youtube') mode = 'buscar';
  let paintHomeLayout = () => {};
  let loadMusicLists = () => {};
  let paintSourceTabs = () => {};

  const TABS = [
    { id: 'buscar', label: 'Buscar' },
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
    // The hero belongs to Buscar: Música has its own lists and Más its menu.
    heroHost.update({ visible: mode === 'buscar' });
    urlField.update({ visible: mode !== 'musica' });
    searchHost.update({ visible: mode !== 'mas' });
    paintSearchHistory();
    paintSourceTabs();
    trendingHost.update({ visible: mode === 'youtube' });
    if (mode === 'musica') loadMusicLists();
    musicaHost.update({ visible: mode === 'musica' });
    masHost.update({ visible: mode === 'mas' });
    paintHomeLayout();
  }

  const statusHost = Column({ width: '100%', gap: 8 });
  // A link the clipboard monitor caught while the app was open: offered, not
  // applied — the person decides with «Usar», and a dismissal is remembered.
  const clipboardHost = Container({ width: '100%', paddingLeft: 16, paddingRight: 16 });
  const paintClipboard = () => {
    const link = clipboardInbox.get();
    const show = Boolean(link) && link !== String(urlText || '').trim();
    clipboardVisible = show;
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
    paintHomeLayout();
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
  // paddingTop also when the brand folds: the field must not stick to the tabs.
  const heroHost = Column({ width: '100%', maxWidth: 480, alignSelf: 'center', gap: 16, paddingTop: 8, paddingLeft: 16, paddingRight: 16, alignItems: 'center' });
  // flexShrink 0: when the keyboard or a short screen squeezes the body, the
  // results scroller gives way, never the brand and the field.
  const heroArea = Container({ width: '100%', alignItems: 'center', overflow: 'visible', flexShrink: 0, children: [heroHost] });
  const historyListHost = Column({ width: '100%', gap: 8 });
  const clearHistoryButton = Button({
    text: 'Borrar historial',
    variant: 'text',
    color: colors.textSecondary,
    height: 40,
    onPress: () => {
      const cleared = clearSearchHistory({
        query: urlText,
        history: homeState.searchHistory,
      });
      homeState.searchHistory = cleared.history;
      paintSearchHistory();
    },
  });
  const historyModal = Modal({
    title: 'Historial de búsqueda',
    ariaLabel: 'Historial de búsqueda',
    content: historyListHost,
    actions: [clearHistoryButton],
    width: '90vw',
    minWidth: 0,
    maxWidth: 480,
    maxHeight: '80vh',
    padding: 16,
    borderRadius: 16,
    elevation: 3,
    closeOnOverlayClick: true,
    closeOnEsc: true,
    showCloseButton: true,
  });
  const historyFab = FloatingActionButton({
    id: 'home-search-history',
    icon: 'search',
    // Small on purpose: it is a shortcut to the history, not the screen's
    // main action (the input already is). Explicit sizes, not `mini`: the
    // default FAB was still 64px on the phone.
    width: 48,
    height: 48,
    iconSize: 22,
    backgroundColor: colors.primary,
    foregroundColor: colors.onPrimary,
    position: 'absolute',
    bottom: 24,
    right: 16,
    zIndex: 2,
    visible: false,
    'aria-label': 'Búsquedas recientes',
    onPress: () => historyModal.open(),
  });

  const paintSearchHistory = () => {
    const history = homeState.searchHistory;
    const visible = history.length > 0;
    const showHistory = visible && (mode === 'buscar' || mode === 'youtube');
    historyFab.update({ visible: showHistory });
    clearHistoryButton.update({ visible });
    historyListHost.update({
      children: visible
        ? history.map((query) =>
            Container({
              width: '100%',
              height: 48,
              paddingLeft: 8,
              paddingRight: 8,
              borderRadius: 8,
              bgColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              cursor: 'pointer',
              'aria-label': `Buscar de nuevo: ${query}`,
              onPress: () => rerunHistorySearch(query, true),
              children: [
                Row({
                  width: '100%',
                  gap: 8,
                  alignItems: 'center',
                  children: [
                    Icon({ name: 'history', size: 18, color: colors.textSecondary }),
                    Text({ text: query, size: 14, color: colors.text, flex: 1, lineClamp: 1 }),
                    Icon({ name: 'search', size: 18, color: colors.textSecondary }),
                  ],
                }),
              ],
            }),
          )
        : [Text({ text: 'No hay búsquedas recientes.', size: 14, color: colors.textSecondary })],
    });
  };

  const musicaResultsHost = Column({ width: '100%', gap: 4 });
  const musicaHost = Column({ width: '100%', gap: 12 });
  const masHost = Column({ width: '100%', gap: 4 });

  const paintStatus = () => {
    if (busy) {
      statusHost.update({
        visible: true,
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
        visible: true,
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
        visible: true,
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
      // Hidden, not just empty: an empty host still pays its gap above the list.
      statusHost.update({ visible: false, children: [] });
    }
    paintHomeLayout();
  };

  const openVideo = (item) => {
    setPreview(item);
    goTo(`/video/${item.id || 'video'}`);
  };

  // The drawer's download icon opens the format sheet above the drawer
  // (zIndex) without closing it; a batch opens the sheet once for the first
  // entry and repeats the chosen format on the rest.
  const openEntrySheet = async(entry) => {
    try {
      const info = await downloader.analyze(entry.url || entry.id);
      openFormatSheet(info, { zIndex: 10002, overlayZIndex: 10001 });
    } catch (error) {
      errorText = String(error?.message || error);
      homeState.errorText = errorText;
      paintStatus();
    }
  };

  const downloadEntry = (entry) => {
    void openEntrySheet(entry);
  };

  const downloadEntryWith = async(entry, chosen) => {
    try {
      const info = await downloader.analyze(entry.url || entry.id);
      const options = [...videoChoicesOf(info), ...audioChoicesOf(info)];
      const height = Number(String(chosen.label || '').match(/(\d{3,4})p/)?.[1] || 0);
      const match =
        chosen.kind === 'audio'
          ? options.find((option) => option.kind === 'audio')
          : height
            ? options.find((option) => option.kind !== 'audio' && String(option.label).includes(`${height}p`))
            : null;
      downloader.startDownload(info, match || pickDefaultChoice(info, chosen.kind));
    } catch {
      // One failing entry must not stop the rest of the batch.
    }
  };

  const downloadEntries = async(entries) => {
    if (!entries.length) return;
    try {
      const info = await downloader.analyze(entries[0].url || entries[0].id);
      openFormatSheet(info, {
        zIndex: 10002,
        overlayZIndex: 10001,
        onChoose: (chosen) => {
          downloader.startDownload(info, chosen);
          entries.slice(1).forEach((entry) => void downloadEntryWith(entry, chosen));
        },
      });
    } catch (error) {
      errorText = String(error?.message || error);
      homeState.errorText = errorText;
      paintStatus();
    }
  };

  // A card opens the video page; its download button asks for formats.
  const resultRow = (item) =>
    videoRow(item, {
      onOpen: openVideo,
      onDownload: (picked) => analyze(picked.url || picked.id),
    });

  // A channel or a playlist from the "Canales"/"Listas" tabs: the playlist
  // opens in-app (so it can be downloaded whole), a channel goes to the
  // browser because there is no channel screen yet.
  const paintSearch = () => {
    homeState.searchItems = searchItems;
    paintMode();
    searchHost.update({
      children: searchItems.length
        ? searchItems.map((item) =>
            item.type === 'playlist'
              ? playlistCard(item, { onOpenVideo: openVideo, onDownload: downloadEntry, onBatch: downloadEntries })
              : item.type === 'channel'
                ? channelCard(item, { onOpenVideo: openVideo, onDownload: downloadEntry, onBatch: downloadEntries })
                : resultRow(item),
          )
        : hasSearched && !errorText
          ? [Text({ text: 'No se encontraron resultados.', size: 14, color: colors.textSecondary, paddingLeft: 16 })]
          : [],
    });
    paintHomeLayout();
  };

  const paintTrending = (items) => {
    trendingItems = items;
    homeState.trendingItems = items;
    trendingHost.update({
      children: items.length ? [sectionTitle('Tendencias ahora'), ...items.map((item) => resultRow(item))] : [],
    });
    paintHomeLayout();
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
        Row({
          width: '100%',
          paddingLeft: 16,
          paddingRight: 16,
          children: [
            Button({
              text: 'Ver vídeos',
              icon: 'list',
              variant: 'outlined',
              color: colors.primary,
              borderColor: colors.border,
              height: 40,
              onPress: () => openEntriesDrawer(list.title || 'Lista', list.entries, { onOpenVideo: openVideo, onDownload: downloadEntry, onBatch: downloadEntries }),
            }),
          ],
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
    paintHomeLayout();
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
      const list = {
        ...result.playlist,
        sourceUrl: result.playlist.sourceUrl || String(input || '').trim(),
      };
      paintPlaylist(playlists.remember(list) || list);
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
    playlist = null;
    homeState.playlist = null;
    playlistHost.update({ visible: false, children: [] });
    paintStatus();
    let queued = 0;
    let skipped = 0;
    let playlistsFound = 0;
    let firstPlaylist = null;
    for (const link of links) {
      try {
        const result = await downloader.analyze(link);
        if (result?.playlist) {
          const saved = playlists.remember({
            ...result.playlist,
            sourceUrl: result.playlist.sourceUrl || link,
          });
          if (!saved) {
            skipped += 1;
            continue;
          }
          playlistsFound += 1;
          if (!firstPlaylist) firstPlaylist = saved;
          continue;
        }
        const choice = defaultChoiceOf(result);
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
    if (firstPlaylist) paintPlaylist(firstPlaylist);
    const notices = [];
    if (queued) notices.push(`${queued} en cola`);
    if (playlistsFound === 1) notices.push('1 lista reconocida: usa «Descargar todo» abajo.');
    else if (playlistsFound > 1) notices.push(`${playlistsFound} listas reconocidas; puedes abrirlas en Listas.`);
    if (skipped) notices.push(`${skipped} no se pudieron analizar.`);
    noticeText = notices.join(' · ') || 'No se encontró contenido descargable.';
    paintStatus();
  };

  const runSearch = async(query) => {
    if (busy || !String(query || '').trim()) return;
    const text = String(query).trim();
    // A site tab (Google, TikTok, Facebook, Instagram) searches on that site:
    // in the in-app browser on the APK, a new tab on the web.
    const site = SITE_SEARCH[source];
    if (site) {
      void openSiteSearch(site(text));
      return;
    }
    const submitted = recordSearch({
      query: urlText,
      history: homeState.searchHistory,
    }, query);
    urlText = submitted.query;
    homeState.urlText = submitted.query;
    homeState.searchHistory = submitted.history;
    hasSearched = true;
    homeState.hasSearched = true;
    urlField.setValue?. (submitted.query);
    paintSearchHistory();
    paintSourceTabs();
    busy = true;
    errorText = '';
    noticeText = '';
    homeState.errorText = '';
    paintStatus();
    try {
      searchItems =
        source === 'todo'
          ? await downloader.searchVideos(submitted.query)
          : await downloader.searchSource(submitted.query, source === 'channels' ? 'channels' : 'playlists');
    } catch (error) {
      searchItems = [];
      errorText = String(error?.message || error);
    }
    if (!newPipe() && source !== 'todo' && !searchItems.length && !errorText) {
      errorText = 'Canales y Listas se buscan en la APK; en la web usa «Todo» o abre el sitio.';
    }
    homeState.searchItems = searchItems;
    homeState.errorText = errorText;
    busy = false;
    paintStatus();
    paintSearch();
  };

  const rerunHistorySearch = (query, closeModal = false) => {
    if (busy) return;
    const restored = selectSearch({
      query: urlText,
      history: homeState.searchHistory,
    }, query);
    urlText = restored.query;
    homeState.urlText = restored.query;
    urlField.setValue?. (restored.query);
    if (closeModal) historyModal.close();
    void runSearch(restored.query);
  };

  const urlField = Input({
    placeholder: 'Pega un enlace o busca un vídeo…',
    value: homeState.urlText,
    iconLeft: 'download',
    iconRight: 'search',
    iconColor: colors.textSecondary,
    onIconPress: () => submitHero(),
    size: 'medium',
    fullWidth: true,
    variant: 'outlined',
    borderRadius: 999,
    // Frosted pill: the wallpaper behind it blurs through the field.
    backdropBlur: 8,
    onEnter: (value) => {
      urlText = value;
      homeState.urlText = value;
      submitHero();
    },
    onChange: (value) => {
      urlText = value;
      homeState.urlText = value;
      paintSourceTabs();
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

  // Below the field: where the search goes. "Todo" is the usual video search;
  // "Canales"/"Listas" ask NewPipe for those kinds; the site tabs search on
  // that site (in-app browser on the APK, a new tab on the web).
  const SOURCE_TABS = [
    { id: 'todo', label: 'Todo' },
    { id: 'playlists', label: 'Listas' },
    { id: 'channels', label: 'Canales' },
    { id: 'google', label: 'Google' },
  ];
  const SITE_SEARCH = {
    google: (query) => `https://www.google.com/search?q=${encodeURIComponent(query)}`,
  };
  let source = 'todo';

  // The site tabs search on the site itself. On the APK the in-app browser
  // hands back the last page (or the media file it played), so the link comes
  // back to the field and is analyzed; on the web it just opens a new tab.
  const openSiteSearch = async(url) => {
    if (!url) return;
    const plugin = newPipe();
    if (!plugin?.openBrowser) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    try {
      const picked = await downloader.openBrowser(url);
      const found = picked?.media || picked?.url;
      if (!found) return;
      urlText = found;
      homeState.urlText = found;
      urlField.setValue?. (found);
      paintSourceTabs();
      void analyze(found);
    } catch (error) {
      if (/cancel/i.test(String(error?.message || ''))) return;
      errorText = String(error?.message || error);
      homeState.errorText = errorText;
      paintStatus();
    }
  };

  const sourceRowHost = Row({ width: 'max-content', gap: 8 });
  const sourceTabsHost = Container({ width: '100%', overflowX: 'auto', visible: false, children: [sourceRowHost] });
  paintSourceTabs = () => {
    sourceRowHost.update({
      children: SOURCE_TABS.map((item) =>
        pill(item.label, source === item.id, () => {
          source = item.id;
          paintSourceTabs();
          const query = String(urlText || '').trim();
          // A site tab waits for the send action; the extractor tabs search now.
          if (query && !busy && !SITE_SEARCH[item.id]) void runSearch(query);
        }),
      ),
    });
    sourceTabsHost.update({
      visible: mode === 'buscar' && (String(urlText || '').trim().length > 0 || searchItems.length > 0),
    });
  };

  // The hero: the brand, one line of what the app does, and the pill — the
  // same shape as the reference app's home.
  // Brand and subtitle fold away once a search has happened: the field and
  // the source row are what the reader needs, not the pitch again.
  const brandTitle = Text({ text: 'Video Touch', size: 40, weight: '700', color: colors.primary, align: 'center' });
  const brandSubtitle = Text({
    text: 'Descarga música y vídeos para verlos sin conexión.',
    size: 14,
    color: colors.textSecondary,
    align: 'center',
    lineHeight: 1.5,
  });
  heroHost.update({
    children: [
      brandTitle,
      brandSubtitle,
      urlField,
      sourceTabsHost,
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
    } catch (error) {
      errorText = String(error?.message || error);
      homeState.errorText = errorText;
    }
    busy = false;
    paintStatus();
  };

  // One compact card for the sideways lists: art, title, artist.
  const musicCard = (item) =>
    Container({
      width: 148,
      flexShrink: 0,
      cursor: 'pointer',
      'aria-label': item.title || 'Vídeo',
      onPress: () => openVideo(item),
      children: [
        Column({
          width: '100%',
          gap: 4,
          children: [
            Container({
              width: '100%',
              height: 84,
              borderRadius: 12,
              overflow: 'hidden',
              bgColor: colors.surface,
              children: item.thumbnail
                ? [Image({ src: item.thumbnail, alt: '', width: '100%', height: '100%', fit: 'cover' })]
                : [Icon({ name: 'music_note', size: 24, color: colors.textSecondary })],
            }),
            Text({ text: item.title || 'Vídeo', size: 12, weight: '600', color: colors.text, lineClamp: 2 }),
            Text({ text: item.artist || '', size: 12, color: colors.textSecondary, lineClamp: 1 }),
          ],
        }),
      ],
    });

  // The world charts as sideways rows; each one loads the first time Música
  // opens, so Home stays quiet until the reader asks for music.
  const musicTopLists = [
    { title: 'Top mundial', query: 'top 50 mundial canciones' },
    { title: 'Latino', query: 'éxitos latinos' },
    { title: 'Pop', query: 'éxitos pop' },
    { title: 'Rock', query: 'rock clásico' },
    { title: 'Reggaetón', query: 'reggaetón éxitos' },
  ].map((list) => {
    const rowHost = Row({ width: 'max-content', gap: 12, paddingLeft: 16, paddingRight: 16 });
    const scroller = Container({ width: '100%', overflowX: 'auto', children: [rowHost] });
    const wrap = Column({ width: '100%', gap: 8, visible: false, children: [sectionTitle(list.title), scroller] });
    return { ...list, rowHost, wrap, loaded: false };
  });

  loadMusicLists = () => {
    musicTopLists.forEach((list) => {
      if (list.loaded) return;
      list.loaded = true;
      downloader
        .searchVideos(list.query)
        .then((items) => {
          if (!items.length) return;
          list.rowHost.update({ children: items.slice(0, 12).map(musicCard) });
          list.wrap.update({ visible: true });
        })
        .catch (() => {
          list.loaded = false;
        });
    });
  };

  const genresRowHost = Row({ width: 'max-content', gap: 8, paddingLeft: 16, paddingRight: 16 });
  genresRowHost.update({
    children: genreOptions.map((genre) => pill(genre, false, () => runMusica(genre), 'music_note')),
  });

  musicaHost.update({
    children: [
      sectionTitle('Música por género'),
      Container({ width: '100%', overflowX: 'auto', children: [genresRowHost] }),
      ...musicTopLists.map((list) => list.wrap),
      musicaResultsHost,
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

  const scrollContent = Column({
    width: '100%',
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    paddingBottom: 24,
    gap: 16,
    children: [
      clipboardHost,
      statusHost,
      playlistHost,
      searchHost,
      trendingHost,
      musicaHost,
      masHost,
    ],
  });
  const bodyArea = Column({
    width: '100%',
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    justifyContent: 'center',
    children: [heroArea, scrollContent],
  });
  const root = Stack({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    height: '100%',
    minHeight: 0,
    children: [
      Column({
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        children: [tabsHost, bodyArea],
      }),
      historyFab,
    ],
  });
  paintHomeLayout = () => {
    const hasContent =
      clipboardVisible ||
      mode === 'mas' ||
      Boolean(playlist) ||
      busy ||
      Boolean(errorText) ||
      Boolean(noticeText) ||
      hasSearched ||
      searchItems.length > 0 ||
      (mode === 'youtube' && trendingItems.length > 0) ||
      mode === 'musica';
    // Empty state: the hero sits a little above the true center (the
    // padding pulls the centered content up by half its height).
    bodyArea.update({ justifyContent: hasContent ? 'flex-start' : 'center', paddingBottom: hasContent ? 0 : 96 });
    scrollContent.update({ visible: hasContent });
    const compactHero = mode === 'buscar' && (hasSearched || searchItems.length > 0 || Boolean(playlist));
    brandTitle.update({ visible: !compactHero });
    brandSubtitle.update({ visible: !compactHero });
    heroHost.update({ gap: compactHero ? 0 : 16 });
  };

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
  if (hasSearched || searchItems.length) paintSearch();
  if (errorText) paintStatus();
  else paintHomeLayout();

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
        submitHero();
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
    homeState.hasSearched = hasSearched;
    homeState.trendingItems = trendingItems;
    homeState.musicaItems = musicaItems;
    homeState.mode = mode;
    unsubscribePlaylist?. ();
    historyModal.destroy();
  };

  return root;
};

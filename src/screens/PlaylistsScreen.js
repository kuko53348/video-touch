// screens/PlaylistsScreen.js — the lists (playlists) opened from a link,
// newest first: each one can be opened again to see its videos, downloaded
// whole with the chosen number of threads, paused while it runs, or removed
// from the list. The run status lives at the top, shared with the bulk engine.
import { Column, Row, Container, Text, Icon, Button, Chip, goTo, colors, timeAgoLocale } from 'flet-box';
import { playlists } from '../data/playlists.js';
import { playlistQueue } from '../data/playlistQueue.js';
import { concurrencyNow } from '../data/downloadPrefs.js';
import { screenHeader, thumbArt, emptyState } from '../ui/components.js';

export const PlaylistsScreen = () => {
  const statusHost = Column({ width: '100%', paddingLeft: 16, paddingRight: 16, paddingTop: 8, gap: 8 });
  const listHost = Column({ width: '100%', gap: 12, paddingLeft: 16, paddingRight: 16, paddingTop: 8 });

  const paintStatus = () => {
    const status = playlistQueue.status();
    if (!status.active) {
      statusHost.update({ children: [] });
      return;
    }
    const threadsLabel = status.threads > 1 ? ` · ${status.threads} hilos` : '';
    const failedLabel = status.failed ? ` · ${status.failed} fallidos` : '';
    statusHost.update({
      children: [
        Container({
          width: '100%',
          gap: 8,
          padding: 12,
          borderRadius: 12,
          bgColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          children: [
            Row({
              width: '100%',
              gap: 8,
              alignItems: 'center',
              children: [
                Icon({ name: status.paused ? 'pause_circle' : 'progress_activity', size: 20, color: colors.primary }),
                Text({
                  text: `${status.paused ? 'En pausa' : 'Descargando la lista'} ${status.done}/${status.total}${threadsLabel}${failedLabel}`,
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
                      variant: 'filled',
                      bgColor: colors.primary,
                      color: colors.onPrimary,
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
                Chip({
                  label: 'Ver descargas',
                  icon: 'download',
                  variant: 'outlined',
                  color: colors.textSecondary,
                  borderColor: colors.border,
                  onPress: () => goTo('/descargas'),
                }),
              ],
            }),
          ],
        }),
      ],
    });
  };

  const card = (item) =>
    Container({
      width: '100%',
      gap: 12,
      padding: 16,
      borderRadius: 16,
      bgColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      children: [
        Row({
          gap: 12,
          alignItems: 'center',
          children: [
            thumbArt(item.entries[0]?.thumbnail || null, 56, 'video'),
            Column({
              flex: 1,
              gap: 4,
              children: [
                Text({ text: item.title || 'Lista', size: 16, weight: '600', color: colors.text, lineClamp: 2 }),
                Text({
                  text: [
                    `${item.itemCount || item.entries.length} vídeos`,
                    item.savedAt ? timeAgoLocale(item.savedAt, 'es') : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  size: 12,
                  color: colors.textSecondary,
                  lineClamp: 1,
                }),
              ],
            }),
          ],
        }),
        Row({
          width: '100%',
          gap: 8,
          wrap: 'wrap',
          alignItems: 'center',
          children: [
            Button({
              text: 'Ver',
              icon: 'visibility',
              variant: 'outlined',
              color: colors.primary,
              borderColor: colors.border,
              height: 40,
              borderRadius: 999,
              onPress: () => {
                playlists.open(item.id);
                goTo('/');
              },
            }),
            Button({
              text: `Descargar todo (${item.entries.length})`,
              icon: 'download',
              variant: 'filled',
              bgColor: colors.primary,
              color: colors.onPrimary,
              height: 40,
              borderRadius: 999,
              disabled: playlistQueue.status().active,
              onPress: () => {
                void playlistQueue.start(item.entries);
              },
            }),
            Chip({
              label: 'Quitar',
              icon: 'delete_outline',
              variant: 'outlined',
              color: colors.textSecondary,
              borderColor: colors.border,
              onPress: () => playlists.remove(item.id),
            }),
          ],
        }),
      ],
    });

  const paintList = () => {
    const items = playlists.all();
    if (!items.length) {
      listHost.update({
        children: [
          emptyState(
            'playlist_play',
            'Aún no hay listas',
            'Pega el enlace de una lista (playlist) en Inicio: al abrirla queda guardada aquí para verla otra vez o descargarla entera.',
          ),
        ],
      });
      return;
    }
    listHost.update({
      children: [
        Text({
          text: `Con ${concurrencyNow()} ${concurrencyNow() === 1 ? 'hilo' : 'hilos'} de descarga. Cambia el número en Descargas → Ajustes de descargas.`,
          size: 12,
          color: colors.textSecondary,
        }),
        ...items.map(card),
      ],
    });
  };

  paintStatus();
  paintList();
  const unsubscribeQueue = playlistQueue.subscribe(() => {
    if (statusHost.isConnected) paintStatus();
    if (listHost.isConnected) paintList();
  });
  const unsubscribeLists = playlists.subscribe(() => {
    if (listHost.isConnected) paintList();
  });

  const root = Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    gap: 8,
    children: [
      screenHeader('Listas', 'Las listas que abriste desde un enlace: míralas otra vez o descárgalas enteras.'),
      statusHost,
      listHost,
    ],
  });
  root.onUnmount = () => {
    unsubscribeQueue();
    unsubscribeLists();
  };
  return root;
};

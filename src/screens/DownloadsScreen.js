// screens/DownloadsScreen.js — the live queue: parallel downloads with real
// percent/speed/ETA, and the finished ones ready to save into the phone's
// public Downloads folder or remove from the list.
import { Column, Row, Container, Text, Icon, Chip, goTo, colors, timeAgoLocale } from 'flet-box';
import { downloader, formatBytes } from '../data/downloader.js';
import { autoRetryNow } from '../data/downloadPrefs.js';
import { screenHeader, thumbArt, emptyState } from '../ui/components.js';
import { confirmDeleteFile } from '../utils/confirmDeleteFile.js';

const statusLine = (entry) => {
  if (entry.status === 'downloading') {
    const total = Number(entry.choiceSize) > 0 ? ` · ${formatBytes(entry.choiceSize)}` : '';
    const speed = entry.speed ? ` · ${formatBytes(entry.speed)}/s` : '';
    const eta = entry.etaSec ? ` · queda ~${Math.ceil(entry.etaSec / 60)} min` : '';
    return `${entry.progress || 0}%${total}${speed}${eta}`;
  }
  if (entry.status === 'queued') {
    if (entry.attempts) {
      return `En cola · reintento ${entry.attempts}/${autoRetryNow()}${entry.error ? ` · ${entry.error}` : ''}`;
    }
    return 'En cola';
  }
  if (entry.status === 'paused') return `En pausa · ${entry.progress || 0}%`;
  if (entry.status === 'done') return `${entry.label} · ${formatBytes(entry.size)}`;
  if (entry.status === 'cancelled') return 'Cancelada';
  return `Error: ${entry.error || 'no se pudo descargar'}`;
};

const queueSort = (a, b) =>
  (Number(b.priority) || 0) - (Number(a.priority) || 0) || (Number(a.addedAt) || 0) - (Number(b.addedAt) || 0);

export const DownloadsScreen = () => {
  const listHost = Column({ width: '100%', gap: 12, paddingLeft: 16, paddingRight: 16, paddingTop: 16 });
  // The manager's states as filters: every entry belongs to exactly one, and
  // the count is on the chip so an empty tab says why it is empty.
  const filtersHost = Row({ width: '100%', gap: 8, wrap: 'wrap', paddingLeft: 16, paddingRight: 16, paddingTop: 8 });
  const FILTERS = [
    { id: 'all', label: 'Todas', icon: 'list', match: () => true },
    { id: 'active', label: 'En curso', icon: 'downloading', match: (entry) => ['queued', 'downloading', 'paused'].includes(entry.status) },
    { id: 'done', label: 'Terminadas', icon: 'check_circle', match: (entry) => entry.status === 'done' },
    { id: 'failed', label: 'Fallidas', icon: 'error', match: (entry) => entry.status === 'error' || entry.status === 'cancelled' },
    { id: 'vault', label: 'Bóveda', icon: 'lock', match: (entry) => Boolean(entry.vaulted) },
  ];
  let filter = 'all';
  // Queue-wide actions live above the list and only appear when they apply.
  const controlsHost = Row({ width: '100%', gap: 8, wrap: 'wrap', paddingLeft: 16, paddingRight: 16, paddingTop: 8 });

  const paintControls = (entries) => {
    const queue = downloader.queueStatus();
    const failed = entries.filter((entry) => entry.status === 'error' || entry.status === 'cancelled').length;
    const holding = queue.paused || queue.pausedTransfers > 0;
    const moving = queue.active + queue.queued > 0;
    controlsHost.update({
      children: [
        queue.queued && !queue.paused
          ? Text({
              text: `${queue.queued} en cola · ${queue.limit} a la vez`,
              size: 12,
              color: colors.textSecondary,
            })
          : null,
        holding
          ? Chip({ label: 'Continuar todo', icon: 'play_arrow', variant: 'outlined', color: colors.primary, onPress: () => downloader.resumeAll() })
          : null,
        moving && !queue.paused
          ? Chip({ label: 'Pausar todo', icon: 'pause', variant: 'outlined', onPress: () => downloader.pauseAll() })
          : null,
        failed
          ? Chip({
              label: 'Reintentar fallidas',
              icon: 'refresh',
              variant: 'outlined',
              color: colors.primary,
              onPress: () => {
                downloader.retryAll();
              },
            })
          : null,
        failed
          ? Chip({ label: 'Limpiar fallidas', icon: 'delete_sweep', variant: 'outlined', color: colors.textSecondary, onPress: () => downloader.clearFailed() })
          : null,
        Chip({
          label: 'Ajustes de descargas',
          icon: 'tune',
          variant: 'outlined',
          color: colors.textSecondary,
          onPress: () => goTo('/descargas/ajustes'),
        }),
      ].filter(Boolean),
    });
  };

  const paint = () => {
    const entries = downloader.get().entries;
    paintControls(entries);
    filtersHost.update({
      children: FILTERS.map((item) =>
        Chip({
          label: item.label + ' ' + entries.filter(item.match).length,
          icon: item.icon,
          variant: filter === item.id ? 'filled' : 'outlined',
          color: filter === item.id ? colors.onPrimary : colors.textSecondary,
          bgColor: filter === item.id ? colors.primary : undefined,
          onPress: () => {
            filter = item.id;
            paint();
          },
        }),
      ),
    });
    const shown = entries.filter((FILTERS.find((item) => item.id === filter) || FILTERS[0]).match);
    const queueList = entries.filter((entry) => entry.status === 'queued').sort(queueSort);
    const queuePos = new Map(queueList.map((entry, index) => [entry.id, index]));
    if (!entries.length) {
      listHost.update({
        children: [emptyState('download', 'Nada en descargas', 'Pega un enlace en Inicio, elige un formato y empezará aquí, en segundo plano.')],
      });
      return;
    }
    if (!shown.length) {
      listHost.update({
        children: [emptyState('filter_alt_off', 'Nada con este filtro', 'Cambia de pestaña para ver el resto de la cola.')],
      });
      return;
    }
    listHost.update({
      children: shown.map((entry) =>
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
              gap: 12,
              alignItems: 'center',
              children: [
                thumbArt(entry.thumbnail, 56, entry.kind),
                Column({
                  flex: 1,
                  gap: 4,
                  children: [
                    Text({ text: entry.title || 'Vídeo', size: 14, weight: '600', color: colors.text, lineClamp: 2 }),
                    Text({
                      text: statusLine(entry),
                      size: 12,
                      color: entry.status === 'error' ? colors.dangerStrong : colors.textSecondary,
                      lineClamp: 2,
                    }),
                    entry.publishError
                      ? Text({ text: `No se guardó en Descargas: ${entry.publishError}`, size: 12, color: colors.dangerStrong, lineClamp: 2 })
                      : null,
                    // The manager's metadata: when it arrived, whether the
                    // file is already saved publicly and if it is in the vault.
                    Text({
                      text: [
                        entry.addedAt ? timeAgoLocale(entry.addedAt, 'es') : null,
                        entry.published ? 'Guardada en Descargas' : null,
                        entry.vaulted ? 'En bóveda' : null,
                      ]
                        .filter(Boolean)
                        .join(' · '),
                      size: 12,
                      color: colors.textSecondary,
                      lineClamp: 1,
                    }),
                  ].filter(Boolean),
                }),
                entry.status === 'queued'
                  ? Icon({ name: 'schedule', size: 22, color: colors.primary })
                  : Icon({
                      name:
                        entry.vaulted
                          ? 'lock'
                          : entry.status === 'done'
                            ? 'check_circle'
                            : entry.status === 'error'
                              ? 'close'
                              : entry.status === 'paused'
                                ? 'pause_circle'
                                : 'download',
                      size: 22,
                      color: entry.status === 'done' ? colors.success : entry.status === 'error' ? colors.danger : colors.primary,
                    }),
              ],
            }),
            entry.status === 'downloading' || entry.status === 'paused'
              ? Container({
                  width: '100%',
                  height: 8,
                  borderRadius: 999,
                  bgColor: colors.border,
                  overflow: 'hidden',
                  children: [
                    Container({
                      width: `${entry.progress || 0}%`,
                      height: 8,
                      borderRadius: 999,
                      bgColor: colors.primary,
                    }),
                  ],
                })
              : null,
            Row({
              gap: 8,
              wrap: 'wrap',
              children: [
                entry.status === 'downloading' && entry.pausable
                  ? Chip({ label: 'Pausar', icon: 'pause', variant: 'outlined', onPress: () => downloader.pauseDownload(entry.id) })
                  : entry.status === 'paused'
                    ? Chip({ label: 'Continuar', icon: 'play_arrow', variant: 'outlined', color: colors.primary, onPress: () => downloader.resumeDownload(entry.id) })
                    : null,
                entry.status === 'queued' && queueList.length > 1 && queuePos.get(entry.id) > 0
                  ? Chip({ label: 'Primero', icon: 'vertical_align_top', variant: 'outlined', color: colors.primary, onPress: () => downloader.downloadNow(entry.id) })
                  : null,
                entry.status === 'queued' && queueList.length > 2 && queuePos.get(entry.id) > 0
                  ? Chip({ label: 'Subir', icon: 'arrow_upward', variant: 'outlined', color: colors.textSecondary, onPress: () => downloader.moveInQueue(entry.id, -1) })
                  : null,
                entry.status === 'queued' && queueList.length > 2 && queuePos.get(entry.id) < queueList.length - 1
                  ? Chip({ label: 'Bajar', icon: 'arrow_downward', variant: 'outlined', color: colors.textSecondary, onPress: () => downloader.moveInQueue(entry.id, 1) })
                  : null,
                entry.status === 'downloading' || entry.status === 'paused' || entry.status === 'queued'
                  ? Chip({ label: 'Cancelar', icon: 'close', variant: 'outlined', color: colors.dangerStrong, onPress: () => downloader.cancelDownload(entry.id) })
                  : null,
                entry.status === 'error'
                  ? Chip({
                      label: 'Reintentar',
                      icon: 'refresh',
                      variant: 'outlined',
                      color: colors.primary,
                      onPress: () => {
                        try {
                          downloader.retry(entry.id);
                        } catch (error) {
                          entry.error = String(error?.message || error);
                          paint();
                        }
                      },
                    })
                  : null,
                entry.status === 'done' && !entry.published
                  ? Chip({
                      label: entry.publishing ? 'Guardando…' : 'Guardar',
                      icon: 'download',
                      variant: 'outlined',
                      color: colors.primary,
                      onPress: () => downloader.publish(entry.id).catch (() => paint()),
                    })
                  : null,
                entry.status === 'done'
                  ? Chip({ label: 'Ver', icon: 'play_arrow', variant: 'outlined', color: colors.primary, onPress: () => goTo(`/ver/${entry.id}`) })
                  : null,
                entry.status === 'done' && entry.path
                  ? Chip({ label: 'Abrir', icon: 'open_in_new', variant: 'outlined', color: colors.primary, onPress: () => downloader.openFile(entry.id).catch (() => paint()) })
                  : null,
                entry.status !== 'downloading'
                  ? Chip({ label: 'Quitar', icon: 'delete_outline', variant: 'outlined', color: colors.textSecondary, onPress: () => confirmDeleteFile(entry, () => downloader.removeEntry(entry.id)) })
                  : null,
                entry.status === 'done'
                  ? Chip({
                      label: entry.vaulted ? 'Sacar de bóveda' : 'Bóveda',
                      icon: entry.vaulted ? 'lock_open' : 'lock',
                      variant: 'outlined',
                      color: colors.textSecondary,
                      onPress: () => downloader.toggleVault(entry.id),
                    })
                  : null,
              ].filter(Boolean),
            }),
          ].filter(Boolean),
        }),
      ),
    });
  };

  paint();
  const unsubscribe = downloader.subscribe(paint);
  const root = Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    gap: 8,
    children: [screenHeader('Descargas', 'Audio y vídeo, en segundo plano y sin conexión al terminar.'), filtersHost, controlsHost, listHost],
  });
  root.onUnmount = () => unsubscribe();
  return root;
};

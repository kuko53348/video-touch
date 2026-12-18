// screens/PlayerScreen.js — one downloaded file, played with the
// framework's Video/Audio widgets and the native playback controls.
import { Column, Row, Container, Text, Icon, Button, Video, Audio, goTo, useParams, colors } from 'flet-box';
import { downloader, formatBytes, formatDuration } from '../data/downloader.js';
import { fileSrc } from '../data/native.js';
import { screenHeader, emptyState } from '../ui/components.js';
import { confirmDeleteFile } from '../utils/confirmDeleteFile.js';

export const PlayerScreen = () => {
  const params = useParams() || {};
  const entry = downloader.entryById(params.id);

  if (!entry || entry.status !== 'done' || !(entry.path || entry.blobUrl)) {
    return Column({
      width: '100%',
      maxWidth: 640,
      alignSelf: 'center',
      paddingBottom: 24,
      gap: 16,
      children: [
        screenHeader('Reproductor', null),
        emptyState('play_arrow', 'Este archivo ya no está', 'Puede que se haya quitado de la lista de descargas.'),
        Container({
          width: '100%',
          paddingLeft: 16,
          paddingRight: 16,
          children: [Button({ text: 'Volver a la biblioteca', icon: 'arrow_back', variant: 'outlined', color: colors.text, borderColor: colors.border, height: 48, fullWidth: true, onPress: () => goTo('/biblioteca') })],
        }),
      ],
    });
  }

  const mediaHost = Container({
    width: '100%',
    paddingLeft: 16,
    paddingRight: 16,
    children: [
      Container({
        width: '100%',
        borderRadius: 16,
        overflow: 'hidden',
        bgColor: colors.surface,
        children: entry.kind === 'video'
          ? [Video({ src: entry.blobUrl || fileSrc(entry.path), width: '100%', controls: true })]
          : [Audio({ src: entry.blobUrl || fileSrc(entry.path), controls: true, width: '100%' })],
      }),
    ],
  });
  const statusHost = Column({ width: '100%', gap: 8 });
  const actionsHost = Container({ width: '100%', gap: 8, paddingLeft: 16, paddingRight: 16 });
  const root = Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    gap: 16,
    children: [
      screenHeader('Reproductor', null),
      mediaHost,
      Column({
        gap: 4,
        paddingLeft: 16,
        paddingRight: 16,
        children: [
          Text({ text: entry.title || 'Vídeo', size: 18, weight: '700', color: colors.text, lineClamp: 2 }),
          Text({
            text: [
              entry.artist,
              entry.kind === 'video' ? 'Vídeo' : 'Música',
              formatDuration(entry.duration),
              formatBytes(entry.size),
              entry.label,
            ].filter(Boolean).join(' · '),
            size: 14,
            color: colors.textSecondary,
            lineHeight: 1.5,
          }),
        ].filter(Boolean),
      }),
      statusHost,
      actionsHost,
    ],
  });
  let lastPublishState = null;
  const paint = (state) => {
    const current = state.entries.find((item) => item.id === entry.id);
    if (!current) return;
    const publishState = [current.publishing, current.published, current.publishError];
    if (JSON.stringify(publishState) === lastPublishState) return;
    lastPublishState = JSON.stringify(publishState);

    statusHost.update({
      children: current.published
        ? [
          Row({
            gap: 8,
            alignItems: 'center',
            paddingLeft: 16,
            paddingRight: 16,
            children: [
              Icon({ name: 'check_circle', size: 18, color: colors.primary }),
              Text({
                text: current.published === 'browser'
                  ? 'Archivo guardado en Descargas del navegador'
                  : 'Guardado en Descargas/VideoTouch del teléfono',
                size: 14,
                color: colors.textSecondary,
              }),
            ],
          }),
          ]
        : [],
    });
    actionsHost.update({
      children: [
        current.published
          ? null
          : Button({
            text: current.publishing ? 'Guardando…' : 'Guardar en Descargas',
            icon: 'download',
            variant: 'filled',
            bgColor: colors.primary,
            color: colors.onPrimary,
            height: 48,
            fullWidth: true,
            disabled: Boolean(current.publishing),
            onPress: async() => {
              try {
                await downloader.publish(current.id);
              } catch {
                paint(downloader.get());
              }
            },
          }),
        current.publishError
          ? Text({ text: `No se guardó: ${current.publishError}`, size: 14, color: colors.dangerStrong, lineHeight: 1.5 })
          : null,
        Button({
          text: 'Quitar de la biblioteca',
          icon: 'delete_outline',
          variant: 'text',
          color: colors.dangerStrong,
          height: 48,
          fullWidth: true,
          onPress: () => confirmDeleteFile(current, () => {
            downloader.removeEntry(current.id);
            goTo('/biblioteca');
          }),
        }),
      ].filter(Boolean),
    });
  };

  const unsubscribe = downloader.subscribe(paint);
  root.onUnmount = () => unsubscribe();
  paint(downloader.get());
  return root;
};

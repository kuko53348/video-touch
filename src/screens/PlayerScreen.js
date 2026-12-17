// screens/PlayerScreen.js — one downloaded file, played with the
// framework's Video/Audio widgets and the native playback controls.
import { Column, Row, Container, Text, Icon, Button, Video, Audio, goTo, useParams, colors } from 'flet-box';
import { downloader, formatBytes, formatDuration } from '../data/downloader.js';
import { fileSrc } from '../data/native.js';
import { screenHeader, emptyState } from '../ui/components.js';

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

  const src = entry.blobUrl || fileSrc(entry.path);
  const mediaHost = Column({ width: '100%', gap: 8 });
  mediaHost.update({
    children: [
      Container({
        width: '100%',
        borderRadius: 16,
        overflow: 'hidden',
        bgColor: colors.surface,
        children: entry.kind === 'video'
          ? [Video({ src, width: '100%', controls: true })]
          : [Audio({ src, controls: true, width: '100%' })],
      }),
    ].filter(Boolean),
  });

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    gap: 16,
    children: [
      screenHeader('Reproductor', null),
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [mediaHost] }),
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
          entry.published
            ? Row({
                gap: 8,
                alignItems: 'center',
                paddingTop: 8,
                children: [
                  Icon({ name: 'check_circle', size: 18, color: colors.primary }),
                  Text({ text: 'Guardado en Descargas/VideoTouch del teléfono', size: 14, color: colors.textSecondary }),
                ],
              })
            : null,
        ].filter(Boolean),
      }),
      Container({
        width: '100%',
        gap: 8,
        paddingLeft: 16,
        paddingRight: 16,
        children: [
          entry.published
            ? null
            : Button({
                text: entry.publishing ? 'Guardando…' : 'Guardar en Descargas',
                icon: 'download',
                variant: 'filled',
                bgColor: colors.primary,
                color: colors.onPrimary,
                height: 48,
                fullWidth: true,
                onPress: () => downloader.publish(entry.id).catch (() => {}),
              }),
          entry.publishError
            ? Text({ text: `No se guardó: ${entry.publishError}`, size: 14, color: colors.dangerStrong, lineHeight: 1.5 })
            : null,
          Button({
            text: 'Quitar de la biblioteca',
            icon: 'delete_outline',
            variant: 'text',
            color: colors.dangerStrong,
            height: 48,
            fullWidth: true,
            onPress: () => {
              downloader.removeEntry(entry.id);
              goTo('/biblioteca');
            },
          }),
        ].filter(Boolean),
      }),
    ],
  });
};

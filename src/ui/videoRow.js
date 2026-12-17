// ui/videoRow.js — one result row (thumbnail + title + duration + download
// button) shared by Home, playlists and the video page's suggestions. The card
// is the press target that opens the video; the download button is a sibling,
// never a child, so pressing it can never bubble into navigation.
import { Row, Container, Column, Text, Icon, Image, Button, colors } from 'flet-box';
import { formatDuration } from '../data/downloader.js';

/**
 * @param {any} item
 * @param {{ onOpen?: (item: any) => void, onDownload?: (item: any) => void }} [options]
 */
export const videoRow = (item, { onOpen, onDownload } = {}) =>
  Row({
    width: '100%',
    gap: 12,
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 16,
    paddingRight: 16,
    children: [
      Container({
        flex: 1,
        cursor: 'pointer',
        'aria-label': item.title || 'Vídeo',
        onPress: () => onOpen?. (item),
        children: [
          Row({
            width: '100%',
            gap: 12,
            alignItems: 'center',
            children: [
              Container({
                width: 96,
                height: 54,
                borderRadius: 12,
                overflow: 'hidden',
                bgColor: colors.surface,
                flexShrink: 0,
                children: item.thumbnail
                  ? [Image({ src: item.thumbnail, alt: '', width: '100%', height: '100%', fit: 'cover' })]
                  : [Icon({ name: 'play_arrow', size: 24, color: colors.textSecondary })],
              }),
              Column({
                flex: 1,
                gap: 4,
                children: [
                  Text({ text: item.title || 'Vídeo', size: 14, weight: '600', color: colors.text, lineClamp: 2 }),
                  Text({
                    text: [item.artist, formatDuration(item.duration)].filter(Boolean).join(' · '),
                    size: 12,
                    color: colors.textSecondary,
                    lineClamp: 1,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      Button({
        icon: 'download',
        variant: 'filled',
        bgColor: colors.primary,
        color: colors.onPrimary,
        width: 40,
        height: 40,
        padding: 0,
        borderRadius: 999,
        flexShrink: 0,
        'aria-label': 'Descargar',
        onPress: () => onDownload?. (item),
      }),
    ],
  });

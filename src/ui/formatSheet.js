// ui/formatSheet.js — "Descargar vídeo como": the format chooser that slides
// up from the bottom (Snaptube's sheet). One sheet per open; it is destroyed
// on close so its overlay never piles up in document.body.
import { BottomSheet, Button, Column, Container, Icon, Row, Text, colors } from 'flet-box';
import { downloader, formatBytes } from '../data/downloader.js';
import { dropToDownloadsTab } from './downloadDrop.js';

const stripSize = (label) => String(label || '').replace(/\s*·\s*~?[\d.,]+\s*(?:B|KB|MB|GB)\s*$/i, '');

/**
 * Short row name: "360p con sonido", "HD 1080p", "MP3 320 kbps" … — the size
 * is printed on the right, so the label must not repeat it.
 */
export const formatRowLabel = (option) => {
  const base = stripSize(option.label).replace(/\s*·\s*(?:MP4|WEBM|M4A|MP3|OGG|OPUS)\s*$/i, '');
  if (option.kind === 'audio' && !option.audioFormat) return base.replace(/^Audio\s*/, 'Solo audio ');
  if (option.audioFormat === 'mp3') return base.replace(/\s*·\s*/, ' ');
  return base;
};

export const audioChoicesOf = (info) => [...(info.mp3Options || []), ...(info.audioOptions || [])];
export const videoChoicesOf = (info) => [...(info.videoOptions || []), ...(info.hdOptions || [])];
export const allChoicesOf = (info) => [...audioChoicesOf(info), ...videoChoicesOf(info)];

/**
 * What is preselected: 720p when it exists (Snaptube's "Alta calidad"), else
 * the best video, else audio. With `preferredKind: 'audio'` (the headphones
 * button) the music side wins: MP3 first, then any audio stream.
 */
export const defaultChoiceOf = (info, preferredKind = '') => {
  const hd = info.hdOptions || [];
  const video = info.videoOptions || [];
  const audio = audioChoicesOf(info);
  if (preferredKind === 'audio') {
    return audio[0] || hd[0] || video[0] || null;
  }
  return (
    [...hd, ...video].find((option) => /720p/.test(String(option.label))) ||
    hd[0] ||
    video[0] ||
    audio[0] ||
    null
  );
};

/**
 * Opens the format sheet for an analyzed `info`. The person picks one row and
 * presses "Descargar"; the download enters the same queue as always.
 */
// The last format the reader picked, so reopening the sheet preselects it
// instead of jumping back to the default.
let lastChoiceKey = '';

const choiceKey = (option) => {
  const height = String(option.label || '').match(/(\d{3,4})p/)?.[1] || '';
  return [option.kind, option.audioFormat || '', option.audioQuality || '', height].join(':');
};

export const openFormatSheet = (info, options = {}) => {
  let chosen = defaultChoiceOf(info, options.preferredKind);
  if (lastChoiceKey) {
    const remembered = allChoicesOf(info).find((option) => choiceKey(option) === lastChoiceKey);
    if (remembered) chosen = remembered;
  }
  const host = Column({ width: '100%', gap: 0, paddingBottom: 8 });

  // No header bar: the sheet opens straight on the format rows (a drag
  // handle, the choices and "Descargar"), like the reference's chooser.
  const sheet = BottomSheet({
    content: host,
    showCloseButton: false,
    maxHeight: '85%',
    ...(options.zIndex ? { zIndex: options.zIndex } : {}),
    ...(options.overlayZIndex ? { overlayZIndex: options.overlayZIndex } : {}),
    onClose: () => {
      if (typeof options.onClose === 'function') options.onClose();
      sheet.destroy();
    },
  });

  const groupTitle = (text) =>
    Text({ text, size: 12, weight: '600', color: colors.textSecondary, paddingTop: 12, paddingBottom: 4 });

  const row = (option) => {
    const selected = chosen === option;
    return Container({
      width: '100%',
      paddingTop: 12,
      paddingBottom: 12,
      cursor: 'pointer',
      'aria-label': formatRowLabel(option),
      onPress: () => {
        chosen = option;
        paint();
      },
      children: [
        Row({
          gap: 12,
          alignItems: 'center',
          children: [
            Icon({
              name: option.kind === 'audio' ? 'music_note' : 'play_arrow',
              size: 24,
              color: colors.textSecondary,
            }),
            Text({
              text: formatRowLabel(option),
              size: 16,
              weight: selected ? '700' : '500',
              color: colors.text,
              flex: 1,
              lineClamp: 1,
            }),
            option.size
              ? Text({ text: formatBytes(option.size), size: 14, color: colors.textSecondary })
              : null,
            Icon({
              name: selected ? 'check_circle' : 'radio_button_unchecked',
              size: 24,
              color: selected ? colors.primary : colors.textDisabled,
            }),
          ].filter(Boolean),
        }),
      ],
    });
  };

  const paint = () => {
    const audio = audioChoicesOf(info);
    const video = videoChoicesOf(info);
    const children = [];
    if (audio.length) {
      children.push(groupTitle('Música'), ...audio.map(row));
    }
    if (video.length) {
      children.push(groupTitle('Vídeo'), ...video.map(row));
    }
    if (!audio.length && !video.length) {
      children.push(
        Text({
          text: 'Este vídeo no ofrece formatos descargables directos.',
          size: 14,
          color: colors.textSecondary,
          paddingTop: 8,
          paddingBottom: 8,
        }),
      );
    } else {
      const downloadButton = Button({
        text: 'Descargar',
        variant: 'filled',
        bgColor: colors.primary,
        color: colors.onPrimary,
        height: 48,
        borderRadius: 999,
        fullWidth: true,
        onPress: () => {
          if (!chosen) return;
          lastChoiceKey = choiceKey(chosen);
          // A caller that wants the choice (a batch of entries) gets it
          // instead of a single download.
          if (typeof options.onChoose === 'function') {
            options.onChoose(chosen, info);
            sheet.close();
            return;
          }
          dropToDownloadsTab(downloadButton);
          downloader.startDownload(info, chosen);
          sheet.close();
        },
      });
      children.push(
        Container({
          width: '100%',
          paddingTop: 16,
          paddingBottom: 8,
          children: [downloadButton],
        }),
      );
    }
    host.update({ children });
  };

  paint();
  sheet.open();
  return sheet;
};

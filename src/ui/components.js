// ui/components.js — the small shared pieces every screen composes: the
// filter pill, the artwork thumb and the empty state. Colors and sizes come
// from the framework palette/scale (colors.*), never literals.
import { Container, Column, Row, Text, Icon, Image, Chip, colors } from 'flet-box';

export const screenHeader = (title, subtitle) =>
  Column({
    width: '100%',
    gap: 4,
    paddingLeft: 16,
    paddingRight: 16,
    paddingTop: 24,
    children: [
      Text({ text: title, size: 24, weight: '700', color: colors.text }),
      subtitle ? Text({ text: subtitle, size: 14, color: colors.textSecondary }) : null,
    ].filter(Boolean),
  });

export const sectionTitle = (text) =>
  Text({ text, size: 18, weight: '700', color: colors.text, paddingLeft: 16, paddingRight: 16, paddingTop: 24 });

/** A filter/tab pill: selected is the brand color, the rest are neutral.
 * Backed by the framework Chip (compact pill, centered content, 40-unit tap
 * target on the wrapper) instead of a hand-built Container — a fixed-height
 * Container does not center its children, which is how these ended up tall
 * buttons with the label floating at the top. */
export const pill = (label, active, onPress, icon) =>
  Chip({
    label,
    icon,
    onPress,
    variant: active ? 'filled' : 'outlined',
    color: colors.primary,
    textColor: active ? colors.onPrimary : colors.textSecondary,
    borderColor: colors.border,
    size: 14,
    gap: 8,
    'aria-label': label,
  });

/** A text tab with the accent underline ("Buscar YouTube Música Más"). */
export const tab = (label, active, onPress) =>
  Column({
    gap: 8,
    cursor: 'pointer',
    onPress,
    'aria-label': label,
    children: [
      Text({ text: label, size: 16, weight: active ? '700' : '500', color: active ? colors.text : colors.textSecondary }),
      Container({
        width: '100%',
        height: 2,
        borderRadius: 4,
        bgColor: active ? colors.primary : 'transparent',
      }),
    ],
  });

/** Square artwork: the thumbnail when there is one, a kind glyph otherwise. */
export const thumbArt = (url, size, kind) =>
  Container({
    width: size,
    height: size,
    borderRadius: 12,
    overflow: 'hidden',
    bgColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    children: url
      ? [Image({ src: url, alt: '', width: '100%', height: '100%', fit: 'cover' })]
      : [Icon({ name: kind === 'video' ? 'play_arrow' : 'music_note', size: 24, color: colors.textSecondary })],
  });

export const emptyState = (icon, title, text) =>
  Column({
    width: '100%',
    gap: 12,
    padding: 24,
    alignItems: 'center',
    children: [
      Icon({ name: icon, size: 40, color: colors.textSecondary }),
      Text({ text: title, size: 18, weight: '700', color: colors.text, align: 'center' }),
      Text({ text, size: 14, color: colors.textSecondary, lineHeight: 1.5, align: 'center', maxWidth: 360 }),
    ],
  });

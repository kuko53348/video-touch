// screens/DownloadSettingsScreen.js — the queue's own settings, kept apart
// from the app's general settings: how many downloads run at once, a ceiling
// for the speed, how many times a failed one retries on its own, and whether
// the app watches the clipboard for copied links. Each row writes the pref
// store and repaints from it, so the value on screen is the value in use.
import { Column, Row, Container, Text, Icon, Chip, Switch, goTo, colors } from 'flet-box';
import {
  downloadPrefs,
  CONCURRENCY_CHOICES,
  SPEED_CHOICES,
  RETRY_CHOICES,
} from '../data/downloadPrefs.js';
import { clipboardInbox } from '../data/linkGrabber.js';

/** A selectable pill: the current value in the brand fill, the rest outlined. */
const option = (label, active, onPress) =>
  Chip({
    label,
    variant: active ? 'filled' : 'outlined',
    color: active ? colors.onPrimary : colors.textSecondary,
    bgColor: active ? colors.primary : undefined,
    borderColor: colors.border,
    onPress,
    'aria-label': label,
  });

const section = (title, hint, children) =>
  Column({
    width: '100%',
    gap: 8,
    padding: 16,
    borderRadius: 16,
    bgColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    children: [
      Text({ text: title, size: 16, weight: '600', color: colors.text }),
      Row({ width: '100%', gap: 8, wrap: 'wrap', children }),
      hint ? Text({ text: hint, size: 12, color: colors.textSecondary, lineHeight: 1.5 }) : null,
    ].filter(Boolean),
  });

export const DownloadSettingsScreen = () => {
  const contentHost = Column({ width: '100%', gap: 16 });

  const paint = () => {
    const prefs = downloadPrefs.get();
    contentHost.update({
      children: [
        section(
          'Hilos de descarga',
          `Hasta ${prefs.concurrency} ${prefs.concurrency === 1 ? 'descarga' : 'descargas'} a la vez (${prefs.concurrency} ${prefs.concurrency === 1 ? 'hilo' : 'hilos'}); el resto espera en cola y empieza solo al liberarse un hueco.`,
          CONCURRENCY_CHOICES.map((count) =>
            option(count === 1 ? '1 hilo' : `${count} hilos`, prefs.concurrency === count, () => downloadPrefs.set({ concurrency: count })),
          ),
        ),
        section(
          'Límite de velocidad',
          'Solo en la web: el navegador lee más despacio y frena el servidor. En la APK la descarga va a la velocidad que dé la red.',
          SPEED_CHOICES.map((choice) =>
            option(choice.label, prefs.speedLimitKbps === choice.kbps, () => downloadPrefs.set({ speedLimitKbps: choice.kbps })),
          ),
        ),
        section(
          'Reintentos automáticos',
          'Si una descarga falla por un corte de red, vuelve a la cola sola con una pausa cada vez mayor antes de darse por fallida. Se pueden reintentar a mano desde Descargas.',
          RETRY_CHOICES.map((count) =>
            option(count === 0 ? 'Ninguno' : String(count), prefs.autoRetry === count, () => downloadPrefs.set({ autoRetry: count })),
          ),
        ),
        section(
          'Portapapeles',
          clipboardInbox.isSupported()
            ? 'Con esto activo, si copias un enlace mientras la app está abierta, Inicio te ofrece usarlo con un toque.'
            : 'Este navegador no deja leer el portapapeles: pega los enlaces con el teclado en Inicio.',
          [
            Switch({
              label: 'Detectar enlaces copiados',
              value: prefs.clipboardWatch,
              disabled: !clipboardInbox.isSupported(),
              activeColor: colors.primary,
              onPress: (value) => {
                downloadPrefs.set({ clipboardWatch: Boolean(value) });
                clipboardInbox.sync();
              },
            }),
          ],
        ),
      ],
    });
  };

  paint();
  const unsubscribe = downloadPrefs.subscribe(() => {
    if (contentHost.isConnected) paint();
  });

  const root = Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingLeft: 16,
    paddingRight: 16,
    paddingBottom: 24,
    gap: 16,
    children: [
      Row({
        width: '100%',
        gap: 8,
        paddingTop: 16,
        alignItems: 'center',
        children: [
          Chip({
            label: 'Descargas',
            icon: 'arrow_back',
            variant: 'outlined',
            color: colors.textSecondary,
            borderColor: colors.border,
            onPress: () => goTo('/descargas'),
          }),
        ],
      }),
      Column({
        width: '100%',
        gap: 4,
        children: [
          Text({ text: 'Descargas', size: 24, weight: '700', color: colors.text }),
          Text({
            text: 'Cómo se comporta la cola: hilos de descarga, velocidad, reintentos y captura de enlaces.',
            size: 14,
            color: colors.textSecondary,
          }),
        ],
      }),
      contentHost,
    ],
  });
  root.onUnmount = () => unsubscribe();
  return root;
};

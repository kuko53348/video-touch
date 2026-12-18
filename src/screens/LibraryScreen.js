// screens/LibraryScreen.js — only what was downloaded into this app, filed
// the way the phone stores it: the Música folder (audio) and the Vídeos
// folder (video), searchable. Each row carries the quality tag, duration and
// size, and its menu offers what Snaptube's saved list offers: convert to
// audio, share, hide in the Bóveda and delete.
import { Column, Row, Container, Text, Icon, Input, Menu, SnackBar, clipboard, goTo, colors } from 'flet-box';
import { downloader, formatBytes, formatDuration } from '../data/downloader.js';
import { screenHeader, pill, thumbArt, emptyState } from '../ui/components.js';
import { confirmDeleteFile } from '../utils/confirmDeleteFile.js';

const KINDS = [
    { id: 'all', label: 'Todo', icon: 'music_note' },
    { id: 'audio', label: 'Música', icon: 'music_note' },
    { id: 'video', label: 'Vídeos', icon: 'play_arrow' },
    { id: 'vault', label: 'Bóveda', icon: 'lock' }
];

const qualityTag = (entry) => {
    const label = String(entry.label || '');
    if (entry.kind === 'audio') {
        const mp3 = label.match(/MP3.*?(\d+)\s*kbps/i);
        if (mp3) return `MP3 ${mp3[1]} kbps`;
        const kbps = label.match(/(\d+)\s*kbps/i);
        return kbps ? `${kbps[1]} kbps` : '';
    }
    const res = label.match(/(\d{3,4})p/i);
    if (!res) return '';
    return /HD/i.test(label) ? `${res[1]}P_HD` : `${res[1]}P`;
};

export const LibraryScreen = () => {
    let kind = 'all';
    let query = '';
    const chipsHost = Row({ width: '100%', gap: 8, paddingLeft: 16, paddingRight: 16, wrap: 'wrap' });
    const listHost = Column({ width: '100%', gap: 4 });

    /**
     * @param {string} message
     * @param {'info' | 'error' | 'success' | 'warning'} [type]
     */
    const notify = (message, type = 'info') => {
        const bar = SnackBar({ message, type, duration: 2200 });
        bar.show();
    };

    const shareEntry = async(entry) => {
        const url = entry.sourceUrl || '';
        try {
            if (navigator.share && url) {
                await navigator.share({ title: entry.title || 'Vídeo', url });
                return;
            }
        } catch {
            // The person closed the share sheet: nothing to report.
        }
        if (url) {
            clipboard.copy(url);
            notify('Enlace copiado');
        } else {
            notify('Este archivo no guarda un enlace para compartir');
        }
    };

    const convertEntry = (entry) => {
        try {
            downloader.convertToMp3(entry.id);
            notify('Convirtiendo a audio…');
        } catch (error) {
            notify(String(error?.message || error), 'error');
        }
    };

    const removeEntry = (entry) => {
        confirmDeleteFile(entry, () => {
            downloader.removeEntry(entry.id);
            notify('Archivo eliminado de la biblioteca');
        });
    };

    const toggleVault = (entry) => {
        downloader.toggleVault(entry.id);
        notify(entry.vaulted ? 'Quitado de la bóveda' : 'Oculto en la bóveda');
    };

    const metaLine = (entry) =>
        [formatDuration(entry.duration), formatBytes(entry.size || entry.choiceSize)].filter(Boolean).join(' · ');

    const listRow = (entry) => {
        const tag = qualityTag(entry);
        const title = `${entry.title || 'Vídeo'}${tag ? ` (${tag})` : ''}`;
        return Container({
            width: '100%',
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 16,
            paddingRight: 16,
            children: [
                Row({
                    gap: 12,
                    alignItems: 'center',
                    children: [
                        Container({
                            flex: 1,
                            cursor: 'pointer',
                            'aria-label': entry.title || 'Archivo',
                            onPress: () => goTo(`/ver/${entry.id}`),
                            children: [
                                Row({
                                    width: '100%',
                                    gap: 12,
                                    alignItems: 'center',
                                    children: [
                                        thumbArt(entry.thumbnail, 64, entry.kind),
                                        Column({
                                            flex: 1,
                                            gap: 4,
                                            children: [
                                                Text({ text: title, size: 14, weight: '600', color: colors.text, lineClamp: 2 }),
                                                Text({
                                                    text: metaLine(entry),
                                                    size: 12,
                                                    color: colors.textSecondary,
                                                    lineClamp: 1
                                                }),
                                                entry.vaulted
                                                    ? Row({
                                                          gap: 4,
                                                          alignItems: 'center',
                                                          children: [
                                                              Icon({ name: 'lock', size: 14, color: colors.textSecondary }),
                                                              Text({ text: 'En la bóveda', size: 12, color: colors.textSecondary })
                                                          ]
                                                      })
                                                    : null
                                            ].filter(Boolean)
                                        })
                                    ]
                                })
                            ]
                        }),
                        Menu({
                            label: `Acciones de ${entry.title || 'archivo'}`,
                            icon: 'more_vert',
                            align: 'end',
                            items: [
                                { text: 'Convertir a audio', icon: 'music_note', onPress: () => convertEntry(entry) },
                                {
                                    text: entry.vaulted ? 'Quitar de la bóveda' : 'Bloquear en la bóveda',
                                    icon: entry.vaulted ? 'lock_open' : 'lock',
                                    onPress: () => toggleVault(entry)
                                },
                                { text: 'Compartir', icon: 'share', onPress: () => shareEntry(entry) },
                                { text: 'Eliminar archivo', icon: 'delete', danger: true, onPress: () => removeEntry(entry) }
                            ]
                        })
                    ]
                })
            ]
        });
    };

    const paint = () => {
        chipsHost.update({
            children: KINDS.map((item) =>
                pill(
                    item.label,
                    kind === item.id,
                    () => {
                        kind = item.id;
                        paint();
                    },
                    item.icon
                )
            )
        });
        const text = query.trim().toLowerCase();
        const done = downloader.get().entries.filter((entry) => entry.status === 'done');
        const found = done.filter((entry) => {
            if (kind === 'vault') {
                if (!entry.vaulted) return false;
            } else if (entry.vaulted) {
                return false;
            }
            if (kind !== 'all' && kind !== 'vault' && entry.kind !== kind) return false;
            if (!text) return true;
            return `${entry.title} ${entry.artist || ''} ${entry.fileName || ''}`.toLowerCase().includes(text);
        });
        if (!found.length) {
            const vault = kind === 'vault';
            listHost.update({
                children: [
                    emptyState(
                        vault ? 'lock' : 'library',
                        vault ? 'Bóveda vacía' : done.length ? 'Sin resultados' : 'Tu biblioteca está vacía',
                        vault
                            ? 'Bloquea un archivo desde su menú (⋮) para ocultarlo en la bóveda.'
                            : done.length
                              ? 'Prueba con otra búsqueda o cambia de carpeta.'
                              : 'Lo que descargues aparecerá aquí, separado en Música y Vídeos.'
                    )
                ]
            });
            return;
        }
        listHost.update({ children: found.map(listRow) });
    };

    const searchField = Input({
        placeholder: 'Buscar en tu biblioteca…',
        iconLeft: 'search',
        iconColor: colors.textSecondary,
        iconSize: 20,
        clearable: true,
        fullWidth: true,
        variant: 'filled',
        borderRadius: 12,
        onChange: (value) => {
            query = value;
            paint();
        }
    });

    paint();
    const unsubscribe = downloader.subscribe(paint);
    const root = Column({
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
        paddingBottom: 24,
        gap: 16,
        children: [
            screenHeader('Biblioteca', 'Solo lo descargado en este teléfono, por carpeta.'),
            Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [searchField] }),
            chipsHost,
            listHost
        ]
    });
    root.onUnmount = () => unsubscribe();
    return root;
};

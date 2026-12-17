// screens/VideoScreen.js — the video page a result card opens: the video
// plays first (no download needed), the action bar underneath is Snaptube's
// (wide "Descargar" pill + headphones for audio + more menu), and the
// suggestions of what to watch next fill the bottom.
import {
    Column,
    Row,
    Container,
    Stack,
    Text,
    Icon,
    Button,
    Menu,
    Video,
    FloatingActionButton,
    SnackBar,
    clipboard,
    goTo,
    useParams,
    colors
} from 'flet-box';
import { downloader, formatDuration } from '../data/downloader.js';
import { getPreview, setPreview } from '../data/preview.js';
import { openFormatSheet } from '../ui/formatSheet.js';
import { videoRow } from '../ui/videoRow.js';
import { emptyState, sectionTitle } from '../ui/components.js';

export const VideoScreen = () => {
    const params = useParams() || {};
    const item = getPreview();

    if (!item || (params.id && item.id && String(item.id) !== String(params.id))) {
        return Column({
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            paddingBottom: 24,
            gap: 16,
            children: [
                emptyState('play_arrow', 'Vídeo no disponible', 'Vuelve a la búsqueda y toca de nuevo el vídeo para abrirlo.'),
                Container({
                    width: '100%',
                    paddingLeft: 16,
                    paddingRight: 16,
                    children: [
                        Button({
                            text: 'Volver',
                            icon: 'arrow_back',
                            variant: 'outlined',
                            color: colors.text,
                            borderColor: colors.border,
                            height: 48,
                            fullWidth: true,
                            onPress: () => goTo('/')
                        })
                    ]
                })
            ]
        });
    }

    const pageUrl = item.url || (item.id ? `https://www.youtube.com/watch?v=${item.id}` : '');
    let busy = false;
    let errorText = '';

    const playerHost = Column({ width: '100%', gap: 0 });

    const paintPlayer = (children) => playerHost.update({ children });

    const loadPlayer = async() => {
        paintPlayer([
            Row({
                gap: 8,
                padding: 32,
                alignItems: 'center',
                justifyContent: 'center',
                children: [
                    Icon({ name: 'progress_activity', size: 24, color: colors.textSecondary }),
                    Text({ text: 'Abriendo el vídeo…', size: 14, color: colors.textSecondary })
                ]
            })
        ]);
        try {
            const resolved = await downloader.playable(item);
            paintPlayer([
                Video({
                    src: resolved.src,
                    poster: item.thumbnail || '',
                    controls: true,
                    autoplay: true,
                    width: '100%'
                })
            ]);
        } catch (error) {
            paintPlayer([
                Container({
                    width: '100%',
                    padding: 24,
                    alignItems: 'center',
                    gap: 8,
                    children: [
                        Icon({ name: 'error_outline', size: 32, color: colors.textSecondary }),
                        Text({
                            text: String(error?.message || error),
                            size: 14,
                            color: colors.textSecondary,
                            align: 'center',
                            lineHeight: 1.5
                        })
                    ]
                })
            ]);
        }
    };

    const downloadHost = Column({ width: '100%', gap: 8 });

    const openFormats = async(preferredKind = '') => {
        if (busy) return;
        busy = true;
        errorText = '';
        paintDownload();
        try {
            const result = await downloader.analyze(item.url || item.id);
            if (result?.playlist) {
                errorText = 'Ese enlace es una lista: pégala en Inicio para ver todos sus vídeos.';
            } else {
                openFormatSheet(result, { preferredKind });
            }
        } catch (error) {
            errorText = String(error?.message || error);
        }
        busy = false;
        paintDownload();
    };

    const notify = (message) => {
        const bar = SnackBar({ message, type: 'info', duration: 2200 });
        bar.show();
    };

    const copyLink = () => {
        clipboard.copy(pageUrl);
        notify('Enlace copiado');
    };

    const shareVideo = async() => {
        try {
            if (navigator.share) {
                await navigator.share({ title: item.title || 'Vídeo', url: pageUrl });
                return;
            }
        } catch {
            // The person closed the share sheet: nothing to report.
        }
        copyLink();
    };

    const openExternal = () => {
        window.open(pageUrl, '_blank', 'noopener');
    };

    const paintDownload = () => {
        downloadHost.update({
            children: [
                Row({
                    width: '100%',
                    gap: 8,
                    alignItems: 'center',
                    children: [
                        Button({
                            text: busy ? 'Buscando…' : 'Descargar',
                            icon: busy ? 'progress_activity' : 'download',
                            variant: 'filled',
                            bgColor: colors.primary,
                            color: colors.onPrimary,
                            height: 48,
                            borderRadius: 999,
                            flex: 1,
                            onPress: () => openFormats()
                        }),
                        Button({
                            icon: 'headphones',
                            variant: 'text',
                            color: colors.text,
                            width: 48,
                            height: 48,
                            padding: 0,
                            borderRadius: 999,
                            flexShrink: 0,
                            'aria-label': 'Solo audio',
                            onPress: () => openFormats('audio')
                        }),
                        Menu({
                            label: 'Más acciones',
                            icon: 'more_vert',
                            align: 'end',
                            items: [
                                { text: 'Copiar enlace', icon: 'link', onPress: copyLink },
                                { text: 'Compartir', icon: 'share', onPress: shareVideo },
                                { text: 'Abrir en el navegador', icon: 'open_in_new', onPress: openExternal }
                            ]
                        })
                    ]
                }),
                errorText
                    ? Text({ text: errorText, size: 14, color: colors.dangerStrong, lineHeight: 1.5 })
                    : null
            ].filter(Boolean)
        });
    };

    const relatedHost = Column({ width: '100%', gap: 4 });

    const openSuggestion = (entry) => {
        setPreview(entry);
        goTo(`/video/${entry.id || 'video'}`);
    };

    const downloadSuggestion = async(entry) => {
        try {
            const result = await downloader.analyze(entry.url || entry.id);
            if (result?.playlist) return;
            openFormatSheet(result);
        } catch (error) {
            errorText = String(error?.message || error);
            paintDownload();
        }
    };

    const loadRelated = async() => {
        relatedHost.update({
            children: [
                sectionTitle('Más sugerencias'),
                Row({
                    gap: 8,
                    paddingLeft: 16,
                    paddingRight: 16,
                    alignItems: 'center',
                    children: [
                        Icon({ name: 'progress_activity', size: 20, color: colors.textSecondary }),
                        Text({ text: 'Buscando sugerencias…', size: 14, color: colors.textSecondary })
                    ]
                })
            ]
        });
        const entries = await downloader.related(item, 20);
        if (!entries.length) {
            relatedHost.update({ children: [] });
            return;
        }
        relatedHost.update({
            children: [
                sectionTitle('Más sugerencias'),
                ...entries.map((entry) =>
                    videoRow(entry, {
                        onOpen: openSuggestion,
                        onDownload: downloadSuggestion
                    })
                )
            ]
        });
    };

    paintDownload();
    void loadPlayer();
    void loadRelated();

    return Column({
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
        paddingBottom: 24,
        gap: 16,
        children: [
            // The player with the back FAB floating over its top-left corner.
            Stack({
                width: '100%',
                children: [
                    Container({
                        width: '100%',
                        bgColor: colors.surface,
                        overflow: 'hidden',
                        children: [playerHost]
                    }),
                    FloatingActionButton({
                        icon: 'arrow_back',
                        mini: true,
                        position: 'absolute',
                        top: 12,
                        left: 12,
                        zIndex: 2,
                        'aria-label': 'Volver',
                        onPress: () => goTo('/')
                    })
                ]
            }),
            Column({
                width: '100%',
                gap: 4,
                paddingLeft: 16,
                paddingRight: 16,
                children: [
                    Text({ text: item.title || 'Vídeo', size: 18, weight: '700', color: colors.text, lineClamp: 2 }),
                    Text({
                        text: [item.artist, formatDuration(item.duration)].filter(Boolean).join(' · '),
                        size: 14,
                        color: colors.textSecondary
                    })
                ]
            }),
            Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [downloadHost] }),
            relatedHost
        ]
    });
};

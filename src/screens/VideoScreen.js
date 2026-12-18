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
    Image,
    Slider,
    Video,
    Audio,
    Skeleton,
    FloatingActionButton,
    SnackBar,
    injectKeyframes,
    clipboard,
    getErrors,
    formatErrorReport,
    goTo,
    useParams,
    colors
} from 'flet-box';
import { downloader, formatDuration } from '../data/downloader.js';
import { getPreview, setPreview } from '../data/preview.js';
import { setBackgroundCover } from '../database/backgrounds.js';
import { playbackLog } from '../data/playbackLog.js';
import { APP_NAME, APP_VERSION } from '../core/appInfo.js';
import { autoplayOn } from '../data/playerPrefs.js';
import { openFormatSheet } from '../ui/formatSheet.js';
import { videoRow } from '../ui/videoRow.js';
import { emptyState, sectionTitle } from '../ui/components.js';

// The audio-only mode outlives one video: the reader chose it once and
// changing songs must not put the picture back.
let audioOnlyMode = false;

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

    // The "cover" background follows what the reader is watching.
    setBackgroundCover(item.thumbnail || '');

    const pageUrl = item.url || (item.id ? `https://www.youtube.com/watch?v=${item.id}` : '');
    const isYouTube = /(?:youtube\.com|youtu\.be)/i.test(pageUrl);
    let busy = false;
    let errorText = '';

    const playerHost = Column({ width: '100%', gap: 0 });

    const paintPlayer = (children) => playerHost.update({ children });

    // Every media failure is kept (host and format, never the signed URL) so
    // a broken stream can be reported from the menu and fixed later.
    const logFailure = (element, stream, action) => {
        playbackLog.record({
            videoId: item.id || '',
            title: item.title || '',
            element: element?.tagName?.toLowerCase() || '',
            stream,
            error: element?.error?.code ?? null,
            errorText: element?.error?.message || '',
            network: element?.networkState ?? null,
            ready: element?.readyState ?? null,
            url: element?.currentSrc || element?.src || '',
            action
        });
    };

    // The last resort: when this WebView cannot play the extracted streams,
    // YouTube's own player can. It is the only path that leaves the app's
    // player, so it only runs after every stream attempt failed.
    const paintEmbed = (reason = '') => {
        try {
            videoEl?.pause();
            audioEl?.pause();
        } catch {
            // Already gone.
        }
        // The reason is for the playback log and the console, not for the
        // screen: it read as debug text under the picture.
        if (reason) console.warn('[video] embed:', reason);
        // The iframe is transparent until YouTube paints: a dark backdrop
        // turns the swap into a fade instead of a white flash, and the short
        // fade-in makes the replacement read as a transition.
        injectKeyframes('vt-player-in', 'from { opacity: 0; } to { opacity: 1; }');
        paintPlayer([
            Container({
                width: '100%',
                animation: 'vt-player-in 180ms ease',
                children: [Video({ src: pageUrl, width: '100%', bgColor: colors.overlay })]
            })
        ]);
    };

    // The placeholders keep YouTube's own proportions (a 16:9 player, 160x90
    // list thumbnails), so the page does not jump when the real content lands.
    const playerSkeleton = () =>
        Container({
            width: '100%',
            aspectRatio: '16 / 9',
            bgColor: colors.surface,
            overflow: 'hidden',
            children: [Skeleton({ variant: 'image', width: '100%', height: '100%', borderRadius: 0 })]
        });

    const rowSkeleton = () =>
        Row({
            width: '100%',
            gap: 12,
            paddingLeft: 16,
            paddingRight: 16,
            paddingTop: 8,
            paddingBottom: 8,
            alignItems: 'center',
            children: [
                Skeleton({ variant: 'image', width: 160, height: 90, borderRadius: 8 }),
                Column({
                    gap: 8,
                    flex: 1,
                    children: [
                        Skeleton({ variant: 'text', width: '90%', height: 16 }),
                        Skeleton({ variant: 'text', width: '60%', height: 16 }),
                        Skeleton({ variant: 'text', width: '40%', height: 12 })
                    ]
                })
            ]
        });

    // YouTube serves picture and sound as two separate streams. The audio
    // element owns playback: it is the sound and the clock in both modes.
    // The video element is always muted and follows the audio's clock, so
    // switching modes only changes what is visible: the sound never reloads,
    // never seeks and never stutters. Drift corrections seek the muted
    // picture, never the audio.
    let resolvedMedia = null;
    /** @type {HTMLVideoElement | null} */
    let videoEl = null;
    /** @type {HTMLAudioElement | null} */
    let audioEl = null;
    let videoWrap = null;
    let audioWrap = null;
    let videoStatus = null;
    let audioStatus = null;
    let discEl = null;
    let playHostEl = null;
    let seekEl = null;
    let timeLabelEl = null;
    let leaving = false;
    let stuckTimer = null;
    let syncingVideo = false;
    let audioFailed = false;
    let videoFailed = false;

    // A page kept open for hours holds URLs that YouTube binds to the IP it
    // saw at extraction: the phone changes network and the link answers 403
    // (media error 4). Renewing asks for fresh streams before falling back to
    // the downloaded copy, so sound comes back without reopening the video.
    let renewals = 0;
    let preparedTried = false;
    // One cheap retry of the same source (a new connection at the same
    // position) before spending an extraction on fresh links.
    let reloadTried = false;

    const describeFailure = (what, element) => {
        const error = element.error;
        const reason = error ? `error ${error.code}${error.message ? ` (${error.message})` : ''}` : 'sin error';
        return `${what}: ${reason} · red ${element.networkState} · listo ${element.readyState}`;
    };
    const sameMedia = (a, b) => Boolean(a && b) && a.src === b.src && a.videoSrc === b.videoSrc && a.audioSrc === b.audioSrc;
    const clockTime = () => {
        for (const element of [audioEl, videoEl]) {
            if (element && Number.isFinite(element.currentTime) && element.currentTime > 0) return Number(element.currentTime);
        }
        return 0;
    };
    const setVideoStatus = (text) => videoStatus?.update({ text });
    const setAudioStatus = (text) => audioStatus?.update({ text });

    const showMode = () => {
        videoWrap?.update({ display: audioOnlyMode ? 'none' : 'flex' });
        audioWrap?.update({ display: audioOnlyMode ? 'flex' : 'none' });
    };

    // Keep the muted picture on the audio's clock. Only the picture is ever
    // seeked, so a correction is never heard.
    let lastCorrection = 0;
    const followAudio = (force = false) => {
        if (leaving || audioOnlyMode || !videoEl || !audioEl || videoEl === audioEl) return;
        if (!force && (videoEl.seeking || videoEl.readyState < 3)) return;
        const at = Number(audioEl.currentTime) || 0;
        // A correction throws away the buffered picture and refills it: seeking
        // for small drift is itself the stutter. Ignore under a second, and
        // correct at most once every few seconds.
        if (!force && Math.abs(videoEl.currentTime - at) <= 1) return;
        if (!force && Date.now() - lastCorrection < 4000) return;
        lastCorrection = Date.now();
        syncingVideo = true;
        try {
            videoEl.currentTime = at;
        } catch {
            // Not seekable yet.
        }
        syncingVideo = false;
    };

    // A live/DVR stream opens at the live edge: the reader taps a 4-hour
    // show and finds it already at the end. On load, if the playhead sits at
    // the end but there is more seekable material behind it, go back to the
    // start of the window once. A normal video starts at 0 and never matches.
    const rewindLiveEdge = (element) => {
        try {
            if (!element || !Number.isFinite(element.duration) || element.duration <= 0) return;
            if (element.currentTime < element.duration - 5) return;
            const seekable = element.seekable;
            if (!seekable || !seekable.length) return;
            const start = seekable.start(0);
            if (Number.isFinite(start) && element.currentTime - start > 30) element.currentTime = start;
        } catch {
            // Not seekable yet: the next load will try again.
        }
    };

    const rejoinVideo = () => {
        if (leaving || audioOnlyMode || !videoEl || !audioEl || audioEl.paused) return;
        syncingVideo = true;
        try {
            videoEl.currentTime = Math.max(0, audioEl.currentTime - 0.15);
        } catch {
            // Not seekable yet.
        }
        syncingVideo = false;
        videoEl.play().catch (() => {});
    };

    const startVideo = () => {
        if (leaving || audioOnlyMode || !videoEl || !audioEl || audioEl.paused) return;
        if (videoEl.ended) {
            rejoinVideo();
            return;
        }
        followAudio(false);
        if (videoEl.paused) videoEl.play().catch (() => {});
    };

    const swapSources = (fresh, at, wasPlaying, videoOnly = false) => {
        resolvedMedia = fresh;
        if (!audioEl || !videoEl) return;
        const audioSource = fresh.audioSrc || fresh.src;
        const videoSource = fresh.videoSrc || fresh.src;
        if (videoOnly) {
            videoEl.addEventListener(
                'loadedmetadata',
                () => {
                    if (leaving) return;
                    followAudio(true);
                    if (audioEl && !audioEl.paused) startVideo();
                },
                { once: true }
            );
            videoEl.src = videoSource;
            return;
        }
        let ready = false;
        audioEl.addEventListener(
            'loadedmetadata',
            () => {
                if (leaving || ready) return;
                ready = true;
                try {
                    audioEl.currentTime = at;
                    videoEl.currentTime = at;
                } catch {
                    // Not seekable yet: the fresh stream starts from zero.
                }
                followAudio(true);
                if (wasPlaying && audioEl.paused) audioEl.play().catch (() => {});
            },
            { once: true }
        );
        audioEl.src = audioSource;
        videoEl.src = videoSource;
    };

    const recover = async(what, element, onStatus, videoOnly = false) => {
        if (leaving) return;
        const line = describeFailure(what, element);
        console.warn('[video]', line);
        const at = clockTime();
        const wasPlaying = Boolean(audioEl && !audioEl.paused);
        // A read error is often one bad connection, not a dead link: reopen
        // the same source at the same second first.
        if (!reloadTried && element?.error?.code !== 4) {
            const source = element.currentSrc || element.src;
            if (source) {
                reloadTried = true;
                onStatus(`${line}. Reconectando…`);
                element.addEventListener(
                    'loadedmetadata',
                    () => {
                        if (leaving) return;
                        try {
                            element.currentTime = at;
                        } catch {
                            // Not seekable yet.
                        }
                        if (wasPlaying) element.play().catch (() => {});
                    },
                    { once: true }
                );
                element.src = source;
                element.load();
                return;
            }
        }
        if (renewals < 2) {
            renewals += 1;
            onStatus(`${line}. Renovando el enlace…`);
            // A refused stream is often a burst limit that clears in a
            // second: a short pause before asking for fresh links works.
            await new Promise((resolve) => setTimeout(resolve, 700 * renewals));
            if (leaving) return;
            try {
                const fresh = await downloader.playable(item, { fresh: true });
                if (leaving) return;
                if (fresh && !sameMedia(fresh, resolvedMedia)) {
                    swapSources(fresh, at, wasPlaying, videoOnly);
                    return;
                }
            } catch (error) {
                console.warn('[video] no se pudo renovar el enlace', error);
            }
        }
        if (preparedTried) {
            onStatus(line);
            return;
        }
        preparedTried = true;
        // Last resort: one MP4 downloaded and merged by FFmpeg.
        onStatus(`${line}. Preparando una copia compatible…`);
        try {
            const prepared = await downloader.preparePlayable(item);
            if (leaving) return;
            swapSources(
                {
                    ...resolvedMedia,
                    src: prepared.src,
                    videoSrc: prepared.src,
                    audioSrc: prepared.src,
                    audioMeta: 'copia compatible',
                    videoMeta: 'copia compatible'
                },
                at,
                wasPlaying,
                videoOnly
            );
        } catch (error) {
            onStatus(`${line}. No se pudo preparar: ${String(error?.message || error)}`);
        }
        // Nothing this WebView can play as a raw stream: YouTube's player is
        // the only one left that still shows the video.
        if (isYouTube && !audioOnlyMode) paintEmbed(line);
    };

    const buildStage = () => {
        const meta = resolvedMedia;
        // One stream carrying picture and sound (the web engine's merge, a
        // muxed NewPipe file) is played by a single element: splitting it in
        // two asked the same URL twice and the second request never played.
        const split = Boolean(meta.audioSrc && meta.videoSrc && meta.audioSrc !== meta.videoSrc);
        const audioSource = meta.audioSrc || meta.src;
        const videoSource = meta.videoSrc || meta.src;
        audioEl = /** @type {HTMLAudioElement} */ (Audio({ src: audioSource, controls: false, display: 'none' }));
        videoEl = /** @type {HTMLVideoElement} */ (
            Video({
                src: videoSource,
                poster: meta.poster || item.thumbnail || '',
                controls: true,
                autoplay: false,
                // Muting is only for the two-stream sync: when the picture is
                // the sound, muting it mutes the whole player.
                muted: split,
                width: '100%',
                // A portrait stream is ~667 px tall at phone width and pushes
                // the title and the action bar off the screen. The cap keeps
                // the page intact; the picture letterboxes inside it.
                maxHeight: '45vh'
            })
        );
        // The bar below is another face of the same clock, not a second
        // player: aliasing keeps every listener (disc, clock, seek) working.
        if (!split) audioEl = videoEl;

        // The audio element is the sound and the clock; the muted picture
        // follows it and mirrors its play/pause state.
        audioEl.addEventListener('play', () => {
            if (leaving) return;
            if (!audioOnlyMode) startVideo();
        });
        audioEl.addEventListener('pause', () => {
            if (leaving) return;
            videoEl?.pause();
        });
        audioEl.addEventListener('seeked', () => followAudio(false));
        audioEl.addEventListener('timeupdate', () => followAudio(false));

        videoEl.addEventListener('play', () => {
            if (leaving || audioOnlyMode || !audioEl || !audioEl.paused) return;
            // Started from the picture's own controls: give it sound.
            if (Number.isFinite(videoEl.currentTime) && Math.abs(audioEl.currentTime - videoEl.currentTime) > 0.5) {
                try {
                    audioEl.currentTime = videoEl.currentTime;
                } catch {
                    // Not seekable yet.
                }
            }
            audioEl.play().catch (() => {});
        });
        videoEl.addEventListener('pause', () => {
            if (leaving || audioOnlyMode || !audioEl || audioEl.paused) return;
            // Let the pause task settle: the picture reaching its end is not
            // the sound stopping.
            setTimeout(() => {
                if (leaving || audioOnlyMode || !audioEl || audioEl.paused) return;
                if (!videoEl.ended) audioEl.pause();
            }, 0);
        });
        videoEl.addEventListener('seeking', () => {
            if (leaving || syncingVideo || !audioEl) return;
            // A broken picture can seek itself (it does: to the end, on an
            // error) - that must never drag the sound with it.
            if (videoEl.error || !videoEl.readyState) return;
            const at = Number(videoEl.currentTime) || 0;
            if (Math.abs(audioEl.currentTime - at) > 0.2) {
                try {
                    audioEl.currentTime = at;
                } catch {
                    // Not seekable yet.
                }
            }
        });
        videoEl.addEventListener('canplay', () => followAudio(false));
        videoEl.addEventListener('playing', () => followAudio(false));
        videoEl.addEventListener('ended', () => {
            if (leaving || audioOnlyMode || !audioEl || audioEl.paused) return;
            if (audioEl.duration && audioEl.currentTime >= audioEl.duration - 0.25) return;
            // Past the picture's own end a rejoin would end again at once:
            // that is the seek/play loop, not a fix.
            if (videoEl.duration && audioEl.currentTime >= videoEl.duration - 0.5) return;
            // The picture stream ended a moment before the sound: rejoin it.
            rejoinVideo();
        });
        videoEl.addEventListener('ratechange', () => {
            if (!leaving && audioEl && !audioOnlyMode) audioEl.playbackRate = videoEl.playbackRate;
        });
        videoEl.addEventListener('volumechange', () => {
            // Only the picture of a two-stream setup is forced silent; a
            // single element is the sound and keeps its volume.
            if (leaving || !videoEl || videoEl === audioEl) return;
            if (!videoEl.muted) videoEl.muted = true;
        });

        const mediaReady = () => {
            renewals = 0;
            preparedTried = false;
            reloadTried = false;
            setVideoStatus('');
            setAudioStatus('');
        };
        audioEl.addEventListener('loadedmetadata', () => {
            audioFailed = false;
            rewindLiveEdge(audioEl);
            mediaReady();
        });
        videoEl.addEventListener('loadedmetadata', () => {
            videoFailed = false;
            rewindLiveEdge(videoEl);
            mediaReady();
        });

        // The technical detail goes to the playback log and the console,
        // never under the picture: it read like debug text to the reader.
        videoStatus = null;
        videoWrap = Container({
            width: '100%',
            gap: 4,
            children: [Container({ width: '100%', children: [videoEl] })]
        });

        // A record turning with the video's own cover, not a frozen frame:
        // the sound is the point here, and it stops with it.
        injectKeyframes('vt-disc-spin', 'from { transform: rotate(0deg); } to { transform: rotate(360deg); }');
        // A record, not a round picture: dark vinyl, faint grooves, the
        // video's cover as the label and the spindle hole in the middle.
        // `overlay` is the one token that reads dark in both themes.
        discEl = Container({
            width: 150,
            height: 150,
            borderRadius: 999,
            overflow: 'hidden',
            bgColor: colors.overlay,
            willChange: 'transform',
            animation: 'none',
            children: [
                Stack({
                    width: '100%',
                    height: '100%',
                    alignment: 'center',
                    children: [
                        ...[92, 84, 76, 68, 60].map((size) =>
                            Container({
                                width: `${size}%`,
                                aspectRatio: '1',
                                borderRadius: 999,
                                borderWidth: 1,
                                borderColor: colors.gray500,
                                opacity: 0.5
                            })
                        ),
                        Container({
                            width: '48%',
                            aspectRatio: '1',
                            borderRadius: 999,
                            overflow: 'hidden',
                            borderWidth: 2,
                            borderColor: colors.gray500,
                            children: [
                                Image({
                                    src: item.thumbnail || '',
                                    alt: item.title || 'Vídeo',
                                    width: '100%',
                                    height: '100%',
                                    fit: 'cover'
                                })
                            ]
                        }),
                        Container({
                            width: 10,
                            height: 10,
                            borderRadius: 999,
                            bgColor: colors.gray100
                        })
                    ]
                })
            ]
        });

        const clock = (seconds) => {
            const total = Math.max(0, Math.round(Number(seconds) || 0));
            return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
        };
        // The Slider echoes programmatic value updates through onPress (the
        // framework calls the handler from update()). Without this flag the
        // clock repainting itself seeks the sound on every timeupdate, and
        // playback stutters forever. Wrap every paint the app makes itself.
        let paintingSeek = false;
        timeLabelEl = Text({ text: '0:00 / 0:00', size: 12, color: colors.text, weight: '500' });
        seekEl = Slider({
            value: 0,
            min: 0,
            max: 100,
            step: 0.1,
            flex: 1,
            thumbSize: 12,
            color: colors.primary,
            onPress: (value) => {
                if (paintingSeek) return;
                if (audioEl && Number(audioEl.duration) > 0) audioEl.currentTime = (Number(value) / 100) * audioEl.duration;
            }
        });
        playHostEl = Container({
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
            onPress: () => {
                if (!audioEl) return;
                if (audioEl.paused) audioEl.play().catch (() => {});
                else audioEl.pause();
            },
            children: [Icon({ name: 'play_arrow', size: 28, color: colors.text })]
        });
        const paintClock = () => {
            if (leaving || !audioEl || !seekEl || !timeLabelEl) return;
            const total = Number(audioEl.duration) || 0;
            paintingSeek = true;
            seekEl.update({ value: total > 0 ? (audioEl.currentTime / total) * 100 : 0 });
            paintingSeek = false;
            timeLabelEl.update({ text: `${clock(audioEl.currentTime)} / ${clock(total)}` });
        };
        audioEl.addEventListener('timeupdate', paintClock);
        audioEl.addEventListener('loadedmetadata', paintClock);
        audioEl.addEventListener('play', () => {
            if (leaving) return;
            playHostEl?.update({ children: [Icon({ name: 'pause', size: 28, color: colors.text })] });
            discEl?.update({ animation: 'vt-disc-spin 16s linear infinite' });
        });
        audioEl.addEventListener('pause', () => {
            if (leaving) return;
            playHostEl?.update({ children: [Icon({ name: 'play_arrow', size: 28, color: colors.text })] });
            discEl?.update({ animation: 'none' });
        });
        audioEl.addEventListener('ended', () => discEl?.update({ animation: 'none' }));

        audioStatus = null;
        audioWrap = Column({
            width: '100%',
            children: [
                Container({
                    width: '100%',
                    aspectRatio: '16 / 9',
                    overflow: 'hidden',
                    bgColor: colors.surface,
                    children: [
                        Stack({
                            width: '100%',
                            flex: 1,
                            minHeight: 0,
                            alignment: 'center',
                            overflow: 'hidden',
                            children: [
                                Image({
                                    src: item.thumbnail || '',
                                    alt: '',
                                    width: '100%',
                                    height: '100%',
                                    fit: 'cover',
                                    filter: 'blur(28px) brightness(0.5)',
                                    scale: '1.3'
                                }),
                                discEl
                            ]
                        })
                    ]
                }),
                // Outside the stacked frame: a stack sizes itself to its
                // largest child, and the full-height cover would push the
                // bar out of the clipped 16:9 box.
                Row({
                    width: '100%',
                    gap: 8,
                    alignItems: 'center',
                    paddingLeft: 8,
                    paddingRight: 8,
                    paddingTop: 4,
                    paddingBottom: 4,
                    children: [playHostEl, timeLabelEl, seekEl]
                })
            ]
        });

        videoEl.addEventListener('error', () => {
            // One element: the audio error listener below is the same event.
            if (leaving || audioEl === videoEl || audioOnlyMode) return;
            const line = describeFailure(`vídeo ${resolvedMedia?.videoMeta || ''}`, videoEl);
            // A source this WebView refuses (error 4) rarely starts working
            // by renewing it (measured: 30 s to recover, when it recovers at
            // all), so YouTube's own player takes over at once instead of
            // leaving a broken box.
            if (isYouTube && videoEl.error?.code === 4) {
                logFailure(videoEl, resolvedMedia?.videoMeta, 'embed');
                paintEmbed(line);
                return;
            }
            logFailure(videoEl, resolvedMedia?.videoMeta, 'recover');
            if (videoFailed) return;
            videoFailed = true;
            void recover(`vídeo ${resolvedMedia?.videoMeta || ''}`, videoEl, setVideoStatus, true);
        });
        audioEl.addEventListener('error', () => {
            if (leaving || audioFailed) return;
            audioFailed = true;
            logFailure(audioEl, resolvedMedia?.audioMeta, audioOnlyMode ? 'audio bar' : 'recover');
            videoEl?.pause();
            void recover(`audio ${resolvedMedia?.audioMeta || ''}`, audioEl, audioOnlyMode ? setAudioStatus : setVideoStatus);
        });

        // The hidden element stays inside the mounted tree so the WebView
        // treats it as a real, attached player (not a detached node). With a
        // single element there is nothing to hide: appending it here would
        // move the visible picture into this display:none host.
        const stage = Column({
            width: '100%',
            gap: 0,
            children: [
                videoWrap,
                audioWrap,
                audioEl === videoEl ? null : Container({ display: 'none', children: [audioEl] })
            ].filter(Boolean)
        });
        paintPlayer([stage]);
        showMode();
        if (autoplayOn()) audioEl.play().catch (() => {});
        // A live/DVR stream can reopen at its very end and stay stuck there
        // with no media error to react to. If nothing moved shortly after
        // the stage is built, YouTube's own player takes over.
        clearTimeout(stuckTimer);
        stuckTimer = setTimeout(() => {
            if (leaving || audioOnlyMode) return;
            const atEnd = (element) =>
                element && Number.isFinite(element.duration) && element.duration > 0 && element.currentTime >= element.duration - 2;
            if (!atEnd(audioEl) && !atEnd(videoEl)) return;
            if (isYouTube) paintEmbed('stuck at the end');
            else setVideoStatus('El stream abrió al final y no hay nada más que reproducir.');
        }, 1000);
        const clearStuck = () => clearTimeout(stuckTimer);
        audioEl.addEventListener('playing', clearStuck, { once: true });
        videoEl.addEventListener('playing', clearStuck, { once: true });
    };

    const toggleAudioOnly = () => {
        audioOnlyMode = !audioOnlyMode;
        paintDownload();
        if (!videoEl || !audioEl) {
            showMode();
            return;
        }
        if (audioOnlyMode) {
            // Video -> audio: the sound is untouched; only the picture stops.
            // With one element the picture is the sound: hiding it is enough.
            if (audioEl !== videoEl) videoEl.pause();
        } else if (videoEl.error) {
            // The picture stream expired while hidden: renew it alone.
            videoFailed = false;
            void recover(`vídeo ${resolvedMedia?.videoMeta || ''}`, videoEl, setVideoStatus, true);
        } else {
            // Audio -> video: the picture joins the sound's clock.
            followAudio(true);
            if (!audioEl.paused) startVideo();
        }
        showMode();
    };

    const loadPlayer = async() => {
        renewals = 0;
        preparedTried = false;
        audioFailed = false;
        videoFailed = false;
        paintPlayer([playerSkeleton()]);
        try {
            resolvedMedia = await downloader.playable(item);
            if (leaving) return;
            buildStage();
        } catch (error) {
            if (isYouTube) {
                paintEmbed(String(error?.message || error));
                return;
            }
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
                        }),
                        Button({
                            text: 'Reintentar',
                            icon: 'refresh',
                            variant: 'outlined',
                            color: colors.text,
                            borderColor: colors.border,
                            height: 40,
                            onPress: () => void loadPlayer()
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
                            variant: audioOnlyMode ? 'filled' : 'text',
                            ...(audioOnlyMode
                                ? { bgColor: colors.primary, color: colors.onPrimary }
                                : { color: colors.text }),
                            width: 48,
                            height: 48,
                            padding: 0,
                            borderRadius: 999,
                            flexShrink: 0,
                            'aria-label': audioOnlyMode ? 'Ver el vídeo' : 'Solo audio',
                            onPress: () => toggleAudioOnly()
                        }),
                        Menu({
                            label: 'Más acciones',
                            icon: 'more_vert',
                            align: 'end',
                            items: [
                                { text: 'Copiar enlace', icon: 'link', onPress: copyLink },
                                { text: 'Compartir', icon: 'share', onPress: shareVideo },
                                { text: 'Abrir en el navegador', icon: 'open_in_new', onPress: openExternal },
                                {
                                    text: 'Enviar error',
                                    icon: 'bug_report',
                                    onPress: () => {
                                        // One paste for a person or an AI: the
                                        // framework's journal (exceptions)
                                        // plus this page's playback failures.
                                        const captured = getErrors().length;
                                        const report = formatErrorReport({
                                            app: `${APP_NAME} ${APP_VERSION}`,
                                            note: `Diagnóstico de reproducción:\n${playbackLog.text()}`
                                        });
                                        clipboard.copy(report);
                                        notify(captured ? 'Informe de error copiado' : 'Sin errores: entorno copiado');
                                    }
                                }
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

    // Repainted as each source answers: the fast list shows in a second or
    // two while the slower ones top it up to 100.
    const paintRelated = (entries) => {
        relatedHost.update({
            children: entries.length
                ? [
                    sectionTitle('Más sugerencias'),
                    ...entries.map((entry) =>
                        videoRow(entry, {
                            onOpen: openSuggestion,
                            onDownload: downloadSuggestion
                        })
                    )
                ]
                : []
        });
    };

    const loadRelated = async() => {
        relatedHost.update({
            children: [
                sectionTitle('Más sugerencias'),
                rowSkeleton(),
                rowSkeleton(),
                rowSkeleton(),
                rowSkeleton()
            ]
        });
        const entries = await downloader.related(item, 100, (partial) => {
            if (partial.length) paintRelated(partial);
        });
        paintRelated(entries);
    };

    paintDownload();
    void loadPlayer();
    void loadRelated();

    const root = Column({
        width: '100%',
        maxWidth: 640,
        alignSelf: 'center',
        height: '100%',
        gap: 0,
        overflow: 'hidden',
        children: [
            // Fixed at the top, like YouTube's watch page: the player (with
            // the back FAB over its corner), the title and the action bar.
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
                paddingTop: 12,
                paddingBottom: 8,
                flexShrink: 0,
                children: [
                    Text({ text: item.title || 'Vídeo', size: 18, weight: '700', color: colors.text, lineClamp: 2 }),
                    Text({
                        text: [item.artist, formatDuration(item.duration)].filter(Boolean).join(' · '),
                        size: 14,
                        color: colors.textSecondary
                    })
                ]
            }),
            Container({
                width: '100%',
                paddingLeft: 16,
                paddingRight: 16,
                paddingBottom: 8,
                flexShrink: 0,
                children: [downloadHost]
            }),
            // The only part that moves: the suggestions scroll under the
            // player instead of dragging the whole page with them.
            Column({
                width: '100%',
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                paddingBottom: 24,
                children: [relatedHost]
            })
        ]
    });
    // Leaving the page stops the sound and releases the streams; the player
    // elements live for as long as this screen does.
    root.onUnmount(() => {
        // Mark first: clearing a source fires media error events, and those
        // must never start a renewal for a page that is gone.
        leaving = true;
        clearTimeout(stuckTimer);
        try {
            videoEl?.pause();
            audioEl?.pause();
        } catch {
            // Already torn down.
        }
        for (const element of [audioEl, videoEl]) {
            if (!element) continue;
            element.removeAttribute('src');
            element.load();
        }
    });
    return root;
};

package com.fletbox.video.touch;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.ActivityCallback;

import org.schabi.newpipe.extractor.Image;
import org.schabi.newpipe.extractor.InfoItem;
import org.schabi.newpipe.extractor.ListExtractor;
import org.schabi.newpipe.extractor.MediaFormat;
import org.schabi.newpipe.extractor.NewPipe;
import org.schabi.newpipe.extractor.ServiceList;
import org.schabi.newpipe.extractor.StreamingService;
import org.schabi.newpipe.extractor.kiosk.KioskExtractor;
import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.localization.ContentCountry;
import org.schabi.newpipe.extractor.localization.Localization;
import org.schabi.newpipe.extractor.linkhandler.ListLinkHandler;
import org.schabi.newpipe.extractor.search.SearchExtractor;
import org.schabi.newpipe.extractor.services.youtube.YoutubeService;
import org.schabi.newpipe.extractor.stream.AudioStream;
import org.schabi.newpipe.extractor.stream.StreamInfo;
import org.schabi.newpipe.extractor.stream.VideoStream;

import org.schabi.newpipe.extractor.stream.StreamInfoItem;
import org.schabi.newpipe.extractor.channel.ChannelInfoItem;
import org.schabi.newpipe.extractor.channel.ChannelInfo;
import org.schabi.newpipe.extractor.channel.tabs.ChannelTabExtractor;
import org.schabi.newpipe.extractor.playlist.PlaylistInfoItem;
import org.schabi.newpipe.extractor.playlist.PlaylistInfo;

import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.youtubedl_android.YoutubeDLResponse;
import com.yausername.youtubedl_android.mapper.VideoFormat;
import com.yausername.youtubedl_android.mapper.VideoInfo;
import org.json.JSONArray;
import org.json.JSONObject;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaMuxer;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.activity.result.ActivityResult;

import java.io.BufferedReader;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * YouTube for the web layer, extracted in Kotlin/Java by NewPipe Extractor:
 * plus yt-dlp (Python) and FFmpeg for the sites it covers. The JS half is in
 * src/data/youtube.js (search and stream).
 */
@CapacitorPlugin(name = "NewPipe")
public class NewPipePlugin extends Plugin {

    private static final Pattern VIDEO_ID = Pattern.compile("[?&]v=([A-Za-z0-9_-]{11})");
    private static volatile boolean initialized = false;

    private final ExecutorService executor = Executors.newCachedThreadPool();

    /** Live downloads by their progress id, so cancel() can disconnect them. */
    private final ConcurrentHashMap<String, HttpURLConnection> activeDownloads = new ConcurrentHashMap<>();

    /** Latest percent per download id, for the aggregate notification. */
    private final ConcurrentHashMap<String, Integer> progressById = new ConcurrentHashMap<>();

    /** Downloads the reader paused: the transfer waits, it is not restarted. */
    private final java.util.Set<String> pausedDownloads = java.util.concurrent.ConcurrentHashMap.newKeySet();

    private volatile boolean ytInitialized = false;

    private volatile boolean ytFfmpegInitialized = false;

    /** One-time yt-dlp bootstrap: Python first, then FFmpeg if it is there. */
    private void ensureYtInit() throws Exception {
        if (!ytInitialized) {
            YoutubeDL.getInstance().init(getContext());
            ytInitialized = true;
        }
        if (!ytFfmpegInitialized) {
            try {
                FFmpeg.getInstance().init(getContext());
                ytFfmpegInitialized = true;
            } catch (Exception ignored) {
                // Downloads still work without it; only merging/conversion need it.
            }
        }
    }

    private static String mimeFromExt(String ext, boolean video) {
        String value = ext == null ? "" : ext.toLowerCase(Locale.ROOT);
        switch (value) {
            case "mp4": return video ? "video/mp4" : "audio/mp4";
            case "m4a": return "audio/mp4";
            case "mp3": return "audio/mpeg";
            case "webm": return video ? "video/webm" : "audio/webm";
            case "ogg": case "opus": return "audio/ogg";
            case "mkv": return "video/x-matroska";
            default: return "application/octet-stream";
        }
    }

    /** Text shared into the app ("Share to…"), waiting for the JS side to collect it. */
    private static volatile String pendingSharedText = "";

    /** Called by the host activity for every ACTION_SEND intent it receives. */
    public static void captureSharedText(String text) {
        if (text != null && !text.trim().isEmpty()) pendingSharedText = text.trim();
    }

    /** Hands the pending shared text to JS listeners, if any are attached. */
    public void emitSharedText() {
        String text = pendingSharedText;
        if (text.isEmpty()) return;
        pendingSharedText = "";
        JSObject event = new JSObject();
        event.put("text", text);
        notifyListeners("sharedText", event);
    }

    /** The same file name, numbered ("name (1).mp4") until it is free. */
    private static File uniqueFile(File dir, String name) {
        File candidate = new File(dir, name);
        if (!candidate.exists()) return candidate;
        String stem = name;
        String ext = "";
        int dot = name.lastIndexOf('.');
        if (dot > 0) {
            stem = name.substring(0, dot);
            ext = name.substring(dot);
        }
        for (int n = 1; n < 1000; n++) {
            candidate = new File(dir, stem + " (" + n + ")" + ext);
            if (!candidate.exists()) return candidate;
        }
        return candidate;
    }

    /**
     * NewPipe's HTTP layer. It asks for the same requests a browser makes, so a
     * plain HttpURLConnection with the headers it hands over is enough.
     */
    private static final class FletDownloader extends Downloader {
        @Override
        public Response execute(Request request) throws IOException {
            HttpURLConnection connection = (HttpURLConnection) new URL(request.url()).openConnection();
            connection.setRequestMethod(request.httpMethod());
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(25000);
            for (Map.Entry<String, List<String>> header : request.headers().entrySet()) {
                for (String value : header.getValue()) {
                    connection.addRequestProperty(header.getKey(), value);
                }
            }
            byte[] data = request.dataToSend();
            if (data != null && data.length > 0) {
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(data);
                }
            }
            int code = connection.getResponseCode();
            Map<String, List<String>> headers = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            for (Map.Entry<String, List<String>> header : connection.getHeaderFields().entrySet()) {
                if (header.getKey() != null) headers.put(header.getKey(), header.getValue());
            }
            InputStream input = code >= 400 ? connection.getErrorStream() : connection.getInputStream();
            StringBuilder body = new StringBuilder();
            if (input != null) {
                try (BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
                    char[] buffer = new char[8192];
                    int read;
                    while ((read = reader.read(buffer)) > 0) body.append(buffer, 0, read);
                }
            }
            return new Response(code, connection.getResponseMessage(), headers, body.toString(), connection.getURL().toString());
        }
    }

    private void ensureInit() {
        if (initialized) return;
        synchronized (NewPipePlugin.class) {
            if (initialized) return;
            NewPipe.init(
                new FletDownloader(),
                Localization.fromLocale(Locale.getDefault()),
                new ContentCountry(Locale.getDefault().getCountry())
            );
            initialized = true;
        }
    }

    private interface Action {
        JSObject run() throws Exception;
    }

    private void run(PluginCall call, Action action) {
        executor.execute(() -> {
            try {
                ensureInit();
                call.resolve(action.run());
            } catch (Throwable error) {
                String message = error.getMessage() == null ? error.toString() : error.getMessage();
                if (error instanceof Exception) call.reject(message, (Exception) error);
                else call.reject(message);
            }
        });
    }

    /** YouTube's itag (yt-dlp's format id) read off the stream URL when the extractor did not carry one. */
    private static String itagOf(String url) {
        if (url == null) return "";
        java.util.regex.Matcher matcher = java.util.regex.Pattern.compile("[?&]itag=(\\d+)").matcher(url);
        return matcher.find() ? matcher.group(1) : "";
    }

    private static String idOf(String url) {
        if (url == null) return "";
        Matcher matcher = VIDEO_ID.matcher(url);
        if (matcher.find()) return matcher.group(1);
        int slash = url.lastIndexOf('/');
        String tail = slash >= 0 ? url.substring(slash + 1) : url;
        return tail.length() == 11 ? tail : "";
    }

    private static String bestThumbnail(List<Image> images) {
        if (images == null || images.isEmpty()) return "";
        Image best = images.get(0);
        for (Image image : images) {
            if (image.getHeight() > best.getHeight()) best = image;
        }
        return best.getUrl();
    }

    @PluginMethod
    public void search(PluginCall call) {
        run(call, () -> {
            String query = call.getString("query", "").trim();
            if (query.isEmpty()) throw new Exception("missing query");
            int limit = Math.max(1, Math.min(call.getInt("limit", 20), 50));
            String type = call.getString("type", "videos");
            if (!"channels".equals(type) && !"playlists".equals(type)) type = "videos";
            YoutubeService service = ServiceList.YouTube;
            SearchExtractor extractor = service
                .getSearchExtractor(service.getSearchQHFactory().fromQuery(query, Collections.singletonList(type), ""));
            // getInitialPage() reads the answer; fetchPage() is what asks for it.
            extractor.fetchPage();
            ListExtractor.InfoItemsPage<InfoItem> page = extractor.getInitialPage();
            JSArray items = new JSArray();
            for (InfoItem item : page.getItems()) {
                if (items.length() >= limit) break;
                if ("videos".equals(type) && item instanceof StreamInfoItem) {
                    StreamInfoItem stream = (StreamInfoItem) item;
                    String id = idOf(stream.getUrl());
                    if (id.isEmpty()) continue;
                    JSObject entry = new JSObject();
                    entry.put("type", "video");
                    entry.put("id", id);
                    entry.put("title", stream.getName() == null ? "" : stream.getName());
                    entry.put("artist", stream.getUploaderName() == null ? "" : stream.getUploaderName());
                    entry.put("duration", stream.getDuration());
                    entry.put("thumbnail", bestThumbnail(stream.getThumbnails()));
                    items.put(entry);
                } else if ("channels".equals(type) && item instanceof ChannelInfoItem) {
                    ChannelInfoItem channel = (ChannelInfoItem) item;
                    JSObject entry = new JSObject();
                    entry.put("type", "channel");
                    entry.put("id", channel.getUrl() == null ? "" : channel.getUrl());
                    entry.put("title", channel.getName() == null ? "" : channel.getName());
                    entry.put("artist", channel.getDescription() == null ? "" : channel.getDescription());
                    entry.put("thumbnail", bestThumbnail(channel.getThumbnails()));
                    entry.put("subscribers", channel.getSubscriberCount());
                    entry.put("url", channel.getUrl() == null ? "" : channel.getUrl());
                    items.put(entry);
                } else if ("playlists".equals(type) && item instanceof PlaylistInfoItem) {
                    PlaylistInfoItem list = (PlaylistInfoItem) item;
                    JSObject entry = new JSObject();
                    entry.put("type", "playlist");
                    entry.put("id", list.getUrl() == null ? "" : list.getUrl());
                    entry.put("title", list.getName() == null ? "" : list.getName());
                    entry.put("artist", list.getUploaderName() == null ? "" : list.getUploaderName());
                    entry.put("thumbnail", bestThumbnail(list.getThumbnails()));
                    entry.put("itemCount", list.getStreamCount());
                    entry.put("url", list.getUrl() == null ? "" : list.getUrl());
                    items.put(entry);
                }
            }
            JSObject result = new JSObject();
            result.put("items", items);
            return result;
        });
    }

    /** The audio stream the app plays/downloads: M4A first, then bitrate. */
    private static AudioStream bestAudio(StreamInfo info) {
        AudioStream best = null;
        long bestScore = Long.MIN_VALUE;
        for (AudioStream audio : info.getAudioStreams()) {
            if (!audio.isUrl() || audio.getUrl() == null || audio.getUrl().isEmpty()) continue;
            long score = (audio.getFormat() == MediaFormat.M4A ? 1_000_000L : 0) + audio.getAverageBitrate();
            if (score > bestScore) {
                bestScore = score;
                best = audio;
            }
        }
        return best;
    }

    @PluginMethod
    public void stream(PluginCall call) {
        run(call, () -> {
            String id = call.getString("id", "");
            if (id == null || !id.matches("[A-Za-z0-9_-]{11}")) throw new Exception("invalid id");
            YoutubeService service = ServiceList.YouTube;
            StreamInfo info = StreamInfo.getInfo(service, "https://www.youtube.com/watch?v=" + id);
            AudioStream best = bestAudio(info);
            if (best == null) throw new Exception("no audio stream");
            JSObject result = new JSObject();
            result.put("url", best.getUrl());
            result.put("bitrate", best.getAverageBitrate());
            result.put("format", best.getFormat() == null ? "" : best.getFormat().getName());
            result.put("mime", best.getFormat() == null ? "" : best.getFormat().getMimeType());
            return result;
        });
    }

    /**
     * Downloads the best audio stream into the app's files directory and
     * resolves with its path; the WebView reads it through Capacitor's file
     * server (convertFileSrc). This is the native half of "Descargar" in
     * src/data/downloads.js, which used to call a YtDlp plugin that no APK
     * ever shipped — so downloads always failed on device.
     */
    @PluginMethod
    public void download(PluginCall call) {
        run(call, () -> {
            String id = call.getString("id", "");
            if (id == null || !id.matches("[A-Za-z0-9_-]{11}")) throw new Exception("invalid id");
            YoutubeService service = ServiceList.YouTube;
            StreamInfo info = StreamInfo.getInfo(service, "https://www.youtube.com/watch?v=" + id);
            AudioStream best = bestAudio(info);
            if (best == null) throw new Exception("no audio stream");
            String ext = best.getFormat() == MediaFormat.M4A ? "m4a" : "audio";
            File dir = new File(getContext().getFilesDir(), "downloads");
            if (!dir.exists()) dir.mkdirs();
            File out = uniqueFile(dir, id + "." + ext);
            downloadTo(best.getUrl(), out, id);
            DownloadService.notifyDone(getContext());
            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("path", out.getAbsolutePath());
            result.put("format", best.getFormat() == null ? "" : best.getFormat().getName());
            result.put("size", out.length());
            return result;
        });
    }

    /** Starts the foreground download service (screen-off downloads survive). */
    private void ensureDownloadService() {
        try {
            Intent intent = new Intent(getContext(), DownloadService.class);
            if (Build.VERSION.SDK_INT >= 26) {
                ContextCompat.startForegroundService(getContext(), intent);
            } else {
                getContext().startService(intent);
            }
        } catch (Exception ignored) {
            // Below API 26 there is no foreground-service start rule to obey;
            // a failed start only loses the notification, never the download.
        }
    }

    /** Refreshes (or, when the last download finishes, stops) the notification. */
    private void updateDownloadNotification() {
        if (activeDownloads.isEmpty()) {
            DownloadService.stopNow(getContext());
            return;
        }
        int percent = -1;
        if (!progressById.isEmpty()) {
            int sum = 0;
            for (Integer value : progressById.values()) sum += value;
            percent = sum / progressById.size();
        }
        DownloadService.update("Descargando " + activeDownloads.size() + " archivo(s)", percent);
    }

    /**
     * Streams one URL to a file, reporting dlProgress percentages by id.
     * Registered in activeDownloads so cancel() can disconnect it; a failed
     * or cancelled transfer deletes its partial file instead of leaving a
     * corrupt download behind.
     */
    private void downloadTo(String url, File out, String id) throws Exception {
        // A phone network drops connections: a reset halfway through is
        // retried from the bytes already on disk (HTTP Range) instead of
        // failing the whole download. The last error is still reported when
        // every attempt fails, and a cancelled transfer leaves no partial file.
        final int attempts = 3;
        Exception lastError = null;
        ensureDownloadService();
        for (int attempt = 1; attempt <= attempts; attempt++) {
            HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(120000);
            long have = out.exists() ? out.length() : 0;
            if (have > 0) connection.setRequestProperty("Range", "bytes=" + have + "-");
            activeDownloads.put(id, connection);
            progressById.put(id, 0);
            updateDownloadNotification();
            try {
                int code = connection.getResponseCode();
                if (code != 200 && code != 206) throw new Exception("http " + code);
                if (code == 200) have = 0;
                long total = connection.getContentLengthLong();
                if (total > 0) total += have;
                long received = have;
                int lastPercent = -1;
                try (InputStream in = connection.getInputStream();
                     OutputStream os = new FileOutputStream(out, code == 206)) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = in.read(buffer)) > 0) {
                        // Paused: hold the bytes here. The connection stays open, so
                        // continuing resumes the same transfer instead of restarting.
                        while (pausedDownloads.contains(id) && activeDownloads.containsKey(id)) {
                            try {
                                Thread.sleep(200);
                            } catch (InterruptedException ignored) {
                            }
                        }
                        os.write(buffer, 0, read);
                        received += read;
                        if (total > 0) {
                            int percent = (int) Math.min(99, received * 100 / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                progressById.put(id, percent);
                                updateDownloadNotification();
                                JSObject progress = new JSObject();
                                progress.put("id", id);
                                progress.put("progress", percent);
                                notifyListeners("dlProgress", progress);
                            }
                        }
                    }
                }
                if (total > 0 && received < total) {
                    throw new java.io.IOException("conexión cortada en " + received + " de " + total);
                }
                return;
            } catch (Exception error) {
                lastError = error;
                boolean cancelled = !activeDownloads.containsKey(id);
                if (error instanceof java.io.IOException && attempt < attempts && !cancelled) {
                    continue;
                }
                out.delete();
                throw error;
            } finally {
                activeDownloads.remove(id, connection);
                progressById.remove(id);
                connection.disconnect();
                updateDownloadNotification();
            }
        }
        out.delete();
        throw lastError == null ? new Exception("descarga interrumpida") : lastError;
    }

    /**
     * Everything a downloader UI needs to offer choices: metadata, the audio
     * streams, the muxed (audio+video in one file) video streams and the
     * adaptive video-only streams (for the mux() HD path). Any NewPipe
     * extractor service may answer — YouTube first, then SoundCloud,
     * Bandcamp, PeerTube and MediaCCC — by trying each service's link
     * handler against the URL; a bare 11-char YouTube id is accepted too.
     */
    @PluginMethod
    public void info(PluginCall call) {
        run(call, () -> {
            String input = call.getString("url", "");
            if (input == null || input.isEmpty()) input = call.getString("id", "");
            String ytId = idOf(input);
            String watchUrl = input.startsWith("http") ? input : "https://www.youtube.com/watch?v=" + input;
            StreamInfo info = null;
            String lastError = "";
            // Every service is tried, and the ones that simply do not know the
            // URL answer "URL not accepted" — keeping only the last message
            // reported a useless "URL not accepted" instead of YouTube's own
            // extraction error. The real error wins over those.
            String realError = "";
            for (StreamingService service : ServiceList.all()) {
                try {
                    info = StreamInfo.getInfo(service, watchUrl);
                    break;
                } catch (Exception error) {
                    String message = error.getMessage() == null ? "" : error.getMessage();
                    lastError = message;
                    if (realError.isEmpty() && !message.contains("URL not accepted")) realError = message;
                }
            }
            if (info == null) {
                String reason = realError.isEmpty() ? lastError : realError;
                throw new Exception("no extractor for this link" + (reason.isEmpty() ? "" : ": " + reason));
            }
            JSObject result = new JSObject();
            result.put("id", ytId.isEmpty() ? watchUrl : ytId);
            result.put("sourceUrl", watchUrl);
            result.put("title", info.getName() == null ? "" : info.getName());
            result.put("artist", info.getUploaderName() == null ? "" : info.getUploaderName());
            result.put("duration", info.getDuration());
            result.put("thumbnail", bestThumbnail(info.getThumbnails()));
            JSArray audios = new JSArray();
            for (AudioStream audio : info.getAudioStreams()) {
                if (!audio.isUrl() || audio.getUrl() == null || audio.getUrl().isEmpty()) continue;
                JSObject entry = new JSObject();
                entry.put("format", audio.getFormat() == null ? "" : audio.getFormat().getName());
                entry.put("mime", audio.getFormat() == null ? "" : audio.getFormat().getMimeType());
                entry.put("bitrate", audio.getAverageBitrate());
                entry.put("size", audio.getItagItem() == null ? -1 : audio.getItagItem().getContentLength());
                // The YouTube itag is also yt-dlp's format id: the app pairs it
                // with a video stream to download picture and sound together.
                // Some streams arrive without a format id; the URL still
                // carries the itag, and the pairing depends on it.
                String audioItag = audio.getFormatId() > 0 ? String.valueOf(audio.getFormatId()) : itagOf(audio.getUrl());
                if (!audioItag.isEmpty()) entry.put("ytFormatId", audioItag);
                entry.put("url", audio.getUrl());
                audios.put(entry);
            }
            result.put("audioStreams", audios);
            JSArray videos = new JSArray();
            for (VideoStream video : info.getVideoStreams()) {
                if (video.isVideoOnly() || !video.isUrl() || video.getUrl() == null || video.getUrl().isEmpty()) continue;
                JSObject entry = new JSObject();
                entry.put("resolution", video.getResolution() == null ? "" : video.getResolution());
                entry.put("width", video.getWidth());
                entry.put("height", video.getHeight());
                entry.put("fps", video.getFps());
                entry.put("format", video.getFormat() == null ? "" : video.getFormat().getName());
                entry.put("mime", video.getFormat() == null ? "" : video.getFormat().getMimeType());
                entry.put("bitrate", video.getBitrate());
                entry.put("size", video.getItagItem() == null ? -1 : video.getItagItem().getContentLength());
                String videoItag = video.getFormatId() > 0 ? String.valueOf(video.getFormatId()) : itagOf(video.getUrl());
                if (!videoItag.isEmpty()) entry.put("ytFormatId", videoItag);
                entry.put("url", video.getUrl());
                videos.put(entry);
            }
            result.put("videoStreams", videos);
            JSArray videoOnly = new JSArray();
            for (VideoStream video : info.getVideoOnlyStreams()) {
                if (!video.isUrl() || video.getUrl() == null || video.getUrl().isEmpty()) continue;
                JSObject entry = new JSObject();
                entry.put("resolution", video.getResolution() == null ? "" : video.getResolution());
                entry.put("width", video.getWidth());
                entry.put("height", video.getHeight());
                entry.put("fps", video.getFps());
                entry.put("format", video.getFormat() == null ? "" : video.getFormat().getName());
                entry.put("mime", video.getFormat() == null ? "" : video.getFormat().getMimeType());
                entry.put("bitrate", video.getBitrate());
                entry.put("size", video.getItagItem() == null ? -1 : video.getItagItem().getContentLength());
                String onlyItag = video.getFormatId() > 0 ? String.valueOf(video.getFormatId()) : itagOf(video.getUrl());
                if (!onlyItag.isEmpty()) entry.put("ytFormatId", onlyItag);
                entry.put("url", video.getUrl());
                videoOnly.put(entry);
            }
            result.put("videoOnlyStreams", videoOnly);
            // The suggestions YouTube already returned with this same page:
            // picking them costs nothing extra (the yt-dlp radio mix did).
            JSArray related = new JSArray();
            if (info.getRelatedItems() != null) for (InfoItem relatedItem : info.getRelatedItems()) {
                if (!(relatedItem instanceof StreamInfoItem)) continue;
                StreamInfoItem stream = (StreamInfoItem) relatedItem;
                String relatedId = idOf(stream.getUrl());
                if (relatedId.isEmpty()) continue;
                JSObject entry = new JSObject();
                entry.put("id", relatedId);
                entry.put("title", stream.getName() == null ? "" : stream.getName());
                entry.put("artist", stream.getUploaderName() == null ? "" : stream.getUploaderName());
                entry.put("duration", stream.getDuration());
                entry.put("thumbnail", bestThumbnail(stream.getThumbnails()));
                entry.put("url", stream.getUrl() == null ? "" : stream.getUrl());
                related.put(entry);
            }
            result.put("related", related);
            return result;
        });
    }

    /**
     * A playlist: cover, title, uploader, item count and its entries. The
     * URL may be a playlist page or a watch URL carrying list= (then the
     * list id wins, as the reader asked for the whole list).
     */
    @PluginMethod
    public void playlist(PluginCall call) {
        run(call, () -> {
            String url = call.getString("url", "");
            if (url == null || url.isEmpty()) throw new Exception("missing url");
            String listId = "";
            Matcher listMatch = Pattern.compile("[?&]list=([A-Za-z0-9_-]+)").matcher(url);
            if (listMatch.find()) listId = listMatch.group(1);
            String target = listId.isEmpty() ? url : "https://www.youtube.com/playlist?list=" + listId;
            StreamingService service = ServiceList.YouTube;
            PlaylistInfo info = PlaylistInfo.getInfo(service, target);
            JSObject result = new JSObject();
            result.put("kind", "playlist");
            result.put("id", info.getId() == null ? listId : info.getId());
            result.put("title", info.getName() == null ? "Lista" : info.getName());
            result.put("artist", info.getUploaderName() == null ? "" : info.getUploaderName());
            result.put("sourceUrl", target);
            result.put("thumbnail", bestThumbnail(info.getThumbnails()));
            result.put("itemCount", info.getStreamCount());
            JSArray entries = new JSArray();
            if (info.getRelatedItems() != null) for (StreamInfoItem stream : info.getRelatedItems()) {
                String id = idOf(stream.getUrl());
                if (id.isEmpty()) continue;
                JSObject entry = new JSObject();
                entry.put("id", id);
                entry.put("title", stream.getName() == null ? "" : stream.getName());
                entry.put("artist", stream.getUploaderName() == null ? "" : stream.getUploaderName());
                entry.put("duration", stream.getDuration());
                entry.put("thumbnail", bestThumbnail(stream.getThumbnails()));
                entry.put("url", stream.getUrl() == null ? "" : stream.getUrl());
                entries.put(entry);
            }
            result.put("entries", entries);
            return result;
        });
    }

    /**
     * A channel: name, avatar, description, subscriber count and its first
     * videos. NewPipe splits a channel into tabs (Videos, Shorts, Playlists…);
     * the Videos tab is preferred, the first tab is the fallback.
     */
    @PluginMethod
    public void channel(PluginCall call) {
        run(call, () -> {
            String url = call.getString("url", "");
            if (url == null || url.isEmpty()) throw new Exception("missing url");
            StreamingService service = ServiceList.YouTube;
            ChannelInfo info = ChannelInfo.getInfo(service, url);
            JSObject result = new JSObject();
            result.put("kind", "channel");
            result.put("id", info.getId() == null ? url : info.getId());
            result.put("title", info.getName() == null ? "Canal" : info.getName());
            result.put("description", info.getDescription() == null ? "" : info.getDescription());
            result.put("thumbnail", bestThumbnail(info.getAvatars()));
            result.put("subscribers", info.getSubscriberCount());
            result.put("url", info.getUrl() == null ? url : info.getUrl());
            ListLinkHandler tabHandler = null;
            for (ListLinkHandler tab : info.getTabs()) {
                String tabUrl = tab.getUrl() == null ? "" : tab.getUrl();
                if (tabUrl.endsWith("/videos") || String.valueOf(tab.getContentFilters()).contains("videos")) {
                    tabHandler = tab;
                    break;
                }
            }
            if (tabHandler == null && info.getTabs() != null && !info.getTabs().isEmpty()) {
                tabHandler = info.getTabs().get(0);
            }
            JSArray entries = new JSArray();
            if (tabHandler != null) {
                ChannelTabExtractor tabExtractor = service.getChannelTabExtractor(tabHandler);
                tabExtractor.fetchPage();
                ListExtractor.InfoItemsPage<InfoItem> page = tabExtractor.getInitialPage();
                for (InfoItem item : page.getItems()) {
                    if (entries.length() >= 60) break;
                    if (!(item instanceof StreamInfoItem)) continue;
                    StreamInfoItem stream = (StreamInfoItem) item;
                    String id = idOf(stream.getUrl());
                    if (id.isEmpty()) continue;
                    JSObject entry = new JSObject();
                    entry.put("id", id);
                    entry.put("title", stream.getName() == null ? "" : stream.getName());
                    entry.put("artist", stream.getUploaderName() == null ? "" : stream.getUploaderName());
                    entry.put("duration", stream.getDuration());
                    entry.put("thumbnail", bestThumbnail(stream.getThumbnails()));
                    entry.put("url", stream.getUrl() == null ? "" : stream.getUrl());
                    entries.put(entry);
                }
            }
            result.put("entries", entries);
            return result;
        });
    }

    /**
     * Downloads one already-resolved stream URL (from info) into
     * files/downloads/<kind>/ under a caller-chosen file name, reporting
     * the same dlProgress events as download. The URL comes from the app
     * itself moments earlier — stream URLs expire, so they are never stored.
     */
    @PluginMethod
    public void downloadUrl(PluginCall call) {
        run(call, () -> {
            String url = call.getString("url", "");
            if (url == null || url.isEmpty()) throw new Exception("missing url");
            String id = call.getString("id", "download");
            String kind = call.getString("kind", "misc");
            if (!"audio".equals(kind) && !"video".equals(kind)) kind = "misc";
            String safeName = call.getString("fileName", "download.bin")
                .replaceAll("[^A-Za-z0-9._ -]", "_").trim();
            if (safeName.isEmpty() || safeName.equals(".") || safeName.equals("..")) safeName = "download.bin";
            File dir = new File(getContext().getFilesDir(), "downloads/" + kind);
            if (!dir.exists()) dir.mkdirs();
            File out = uniqueFile(dir, safeName);
            downloadTo(url, out, id);
            DownloadService.notifyDone(getContext());
            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("path", out.getAbsolutePath());
            result.put("size", out.length());
            return result;
        });
    }

    /** Disconnects a running download by its progress id (partial file removed). */
    @PluginMethod
    public void cancel(PluginCall call) {
        run(call, () -> {
            String id = call.getString("id", "");
            pausedDownloads.remove(id);
            HttpURLConnection connection = activeDownloads.remove(id);
            if (connection != null) connection.disconnect();
            boolean ytCancelled = false;
            try {
                ytCancelled = YoutubeDL.getInstance().destroyProcessById(id);
            } catch (Exception ignored) {
                // yt-dlp may simply not be initialized for this id.
            }
            JSObject result = new JSObject();
            result.put("cancelled", connection != null || ytCancelled);
            return result;
        });
    }

    /** Holds a running download: the reader loop waits before writing more. */
    @PluginMethod
    public void pause(PluginCall call) {
        String id = call.getString("id", "");
        if (id != null) pausedDownloads.add(id);
        JSObject result = new JSObject();
        result.put("paused", true);
        call.resolve(result);
    }

    /** Lets a paused download continue from where it stopped. */
    @PluginMethod
    public void resume(PluginCall call) {
        String id = call.getString("id", "");
        if (id != null) pausedDownloads.remove(id);
        JSObject result = new JSObject();
        result.put("paused", false);
        call.resolve(result);
    }

    /**
     * Deletes a file this plugin wrote (an entry removed from the queue). The
     * path is the one download/downloadUrl resolved with; nothing
     * outside the app's own files should ever be passed here.
     */
    @PluginMethod
    public void delete(PluginCall call) {
        String path = call.getString("path", "");
        boolean deleted = false;
        if (path != null && !path.isEmpty()) {
            File file = new File(path);
            if (file.exists()) deleted = file.delete();
        }
        JSObject result = new JSObject();
        result.put("deleted", deleted);
        call.resolve(result);
    }

    /**
     * Opens a finished file with the system player. The app's FileProvider
     * exposes its files dir (res/xml/file_paths.xml), so the player receives a
     * content:// URI it is allowed to read.
     */
    @PluginMethod
    public void open(PluginCall call) {
        String path = call.getString("path", "");
        String mime = call.getString("mime", "");
        if (path == null || path.isEmpty()) {
            call.reject("missing path");
            return;
        }
        try {
            File file = new File(path);
            Uri uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                file
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, mime == null || mime.isEmpty() ? "video/*" : mime);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject result = new JSObject();
            result.put("ok", true);
            call.resolve(result);
        } catch (Exception error) {
            String message = error.getMessage() == null ? error.toString() : error.getMessage();
            call.reject("No se pudo abrir: " + message);
        }
    }

    /**
     * Opens the in-app browser and resolves with the URL the reader picked
     * there ("Descargar" on the page they were watching).
     */
    @PluginMethod
    public void openBrowser(PluginCall call) {
        Intent intent = new Intent(getContext(), BrowserActivity.class);
        intent.putExtra(BrowserActivity.EXTRA_URL, call.getString("url", "https://www.youtube.com"));
        startActivityForResult(call, intent, "browserResult");
    }

    @ActivityCallback
    private void browserResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("cancelled");
            return;
        }
        JSObject out = new JSObject();
        out.put("url", result.getData().getStringExtra(BrowserActivity.RESULT_URL));
        out.put("media", result.getData().getStringExtra(BrowserActivity.RESULT_MEDIA));
        call.resolve(out);
    }

    /** Consumes text shared into the app via ACTION_SEND (empty when none). */
    @PluginMethod
    public void getSharedText(PluginCall call) {
        run(call, () -> {
            String text = pendingSharedText;
            pendingSharedText = "";
            JSObject result = new JSObject();
            result.put("text", text);
            return result;
        });
    }

    /**
     * Copies a finished private download into the public Downloads folder
     * (Download/VideoTouch/) where file managers and other apps can see it.
     * API 29+ goes through MediaStore with IS_PENDING; older versions write
     * the public directory directly (WRITE_EXTERNAL_STORAGE, maxSdk 28).
     */
    @PluginMethod
    public void publish(PluginCall call) {
        run(call, () -> {
            String path = call.getString("path", "");
            String kind = call.getString("kind", "misc");
            File source = new File(path);
            if (!source.exists()) throw new Exception("downloaded file not found");
            String name = source.getName();
            String lower = name.toLowerCase(Locale.ROOT);
            String mime = lower.endsWith(".mp4") ? "video/mp4"
                : lower.endsWith(".webm") ? ("audio".equals(kind) ? "audio/webm" : "video/webm")
                : lower.endsWith(".m4a") ? "audio/mp4"
                : lower.endsWith(".mp3") ? "audio/mpeg"
                : (lower.endsWith(".ogg") || lower.endsWith(".opus")) ? "audio/ogg"
                : "application/octet-stream";
            JSObject result = new JSObject();
            if (Build.VERSION.SDK_INT < 29) {
                File dir = new File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    "VideoTouch"
                );
                if (!dir.exists()) dir.mkdirs();
                File dest = uniqueFile(dir, name);
                try (InputStream in = new FileInputStream(source); OutputStream os = new FileOutputStream(dest)) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = in.read(buffer)) > 0) os.write(buffer, 0, read);
                }
                result.put("path", dest.getAbsolutePath());
                return result;
            }
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, name);
            values.put(MediaStore.Downloads.MIME_TYPE, mime);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/VideoTouch/");
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new Exception("could not create downloads entry");
            try (InputStream in = new FileInputStream(source);
                 OutputStream os = getContext().getContentResolver().openOutputStream(uri)) {
                if (os == null) throw new Exception("could not open downloads entry");
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) > 0) os.write(buffer, 0, read);
            }
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            getContext().getContentResolver().update(uri, values, null, null);
            result.put("uri", uri.toString());
            result.put("name", name);
            return result;
        });
    }

    /** First track of the wanted kind (video/* or audio/*), or -1. */
    private static int selectTrack(MediaExtractor extractor, boolean video) {
        for (int i = 0; i < extractor.getTrackCount(); i++) {
            String mime = extractor.getTrackFormat(i).getString(android.media.MediaFormat.KEY_MIME);
            if (mime != null && mime.startsWith(video ? "video/" : "audio/")) return i;
        }
        return -1;
    }

    /** Reads one sample into the buffer; false at end of stream. */
    private static boolean advanceSample(MediaExtractor extractor, java.nio.ByteBuffer buffer, MediaCodec.BufferInfo info) {
        int size = extractor.readSampleData(buffer, 0);
        if (size < 0) return false;
        info.set(0, size, Math.max(0, extractor.getSampleTime()), extractor.getSampleFlags());
        extractor.advance();
        return true;
    }

    /**
     * Muxes one video-only file and one audio file into a single MP4 with
     * MediaMuxer (the HD path: YouTube serves 1080p+ video-only, which only
     * becomes a playable single file once its audio track is merged in).
     * Samples are interleaved by presentation time so sync is preserved;
     * progress reports on the dlProgress channel as the muxing id. MP4
     * output means AVC/HEVC video and AAC audio — the JS side only offers
     * this path for MP4+M4A pairs.
     */
    @PluginMethod
    public void mux(PluginCall call) {
        run(call, () -> {
            File videoFile = new File(call.getString("videoPath", ""));
            File audioFile = new File(call.getString("audioPath", ""));
            if (!videoFile.exists() || !audioFile.exists()) throw new Exception("source file not found");
            String id = call.getString("id", "mux");
            String name = call.getString("fileName", "video.mp4");
            if (!name.toLowerCase(Locale.ROOT).endsWith(".mp4")) name = name + ".mp4";
            File dir = new File(getContext().getFilesDir(), "downloads/video");
            if (!dir.exists()) dir.mkdirs();
            File out = uniqueFile(dir, name);
            MediaExtractor videoExtractor = new MediaExtractor();
            MediaExtractor audioExtractor = new MediaExtractor();
            MediaMuxer muxer = null;
            try {
                videoExtractor.setDataSource(videoFile.getAbsolutePath());
                audioExtractor.setDataSource(audioFile.getAbsolutePath());
                int videoTrack = selectTrack(videoExtractor, true);
                int audioTrack = selectTrack(audioExtractor, false);
                if (videoTrack < 0 || audioTrack < 0) throw new Exception("missing audio or video track");
                muxer = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
                int videoOut = muxer.addTrack(videoExtractor.getTrackFormat(videoTrack));
                int audioOut = muxer.addTrack(audioExtractor.getTrackFormat(audioTrack));
                muxer.start();
                videoExtractor.selectTrack(videoTrack);
                audioExtractor.selectTrack(audioTrack);
                long durationUs = -1;
                try {
                    durationUs = videoExtractor.getTrackFormat(videoTrack).getLong(android.media.MediaFormat.KEY_DURATION);
                } catch (Exception ignored) {
                    durationUs = -1;
                }
                java.nio.ByteBuffer videoBuffer = java.nio.ByteBuffer.allocate(4 * 1024 * 1024);
                java.nio.ByteBuffer audioBuffer = java.nio.ByteBuffer.allocate(4 * 1024 * 1024);
                MediaCodec.BufferInfo videoInfo = new MediaCodec.BufferInfo();
                MediaCodec.BufferInfo audioInfo = new MediaCodec.BufferInfo();
                boolean hasVideo = advanceSample(videoExtractor, videoBuffer, videoInfo);
                boolean hasAudio = advanceSample(audioExtractor, audioBuffer, audioInfo);
                int lastPercent = -1;
                while (hasVideo || hasAudio) {
                    if (hasAudio && (!hasVideo || audioInfo.presentationTimeUs <= videoInfo.presentationTimeUs)) {
                        audioBuffer.position(0);
                        audioBuffer.limit(audioInfo.size);
                        muxer.writeSampleData(audioOut, audioBuffer, audioInfo);
                        hasAudio = advanceSample(audioExtractor, audioBuffer, audioInfo);
                    } else {
                        videoBuffer.position(0);
                        videoBuffer.limit(videoInfo.size);
                        muxer.writeSampleData(videoOut, videoBuffer, videoInfo);
                        if (durationUs > 0) {
                            int percent = (int) Math.min(99, videoInfo.presentationTimeUs * 100 / durationUs);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                JSObject progress = new JSObject();
                                progress.put("id", id);
                                progress.put("progress", percent);
                                notifyListeners("dlProgress", progress);
                            }
                        }
                        hasVideo = advanceSample(videoExtractor, videoBuffer, videoInfo);
                    }
                }
                muxer.stop();
            } catch (Exception error) {
                out.delete();
                throw error;
            } finally {
                if (muxer != null) {
                    try { muxer.release(); } catch (Exception ignored) {}
                }
                videoExtractor.release();
                audioExtractor.release();
            }
            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("path", out.getAbsolutePath());
            result.put("size", out.length());
            return result;
        });
    }

    /** The YouTube default kiosk (trending) as search-shaped items. */
    @PluginMethod
    public void trending(PluginCall call) {
        run(call, () -> {
            int limit = Math.max(1, Math.min(call.getInt("limit", 20), 50));
            YoutubeService service = ServiceList.YouTube;
            KioskExtractor extractor = service.getKioskList().getDefaultKioskExtractor();
            extractor.fetchPage();
            ListExtractor.InfoItemsPage<InfoItem> page = extractor.getInitialPage();
            JSArray items = new JSArray();
            for (InfoItem item : page.getItems()) {
                if (items.length() >= limit) break;
                if (!(item instanceof StreamInfoItem)) continue;
                StreamInfoItem stream = (StreamInfoItem) item;
                String id = idOf(stream.getUrl());
                if (id.isEmpty()) continue;
                JSObject entry = new JSObject();
                entry.put("id", id);
                entry.put("title", stream.getName() == null ? "" : stream.getName());
                entry.put("artist", stream.getUploaderName() == null ? "" : stream.getUploaderName());
                entry.put("duration", stream.getDuration());
                entry.put("thumbnail", bestThumbnail(stream.getThumbnails()));
                items.put(entry);
            }
            JSObject result = new JSObject();
            result.put("items", items);
            return result;
        });
    }

    /**
     * Multi-site info via yt-dlp for everything NewPipe does not cover
     * (TikTok, Instagram, Facebook, Vimeo…). Same result shape as info():
     * audioStreams / videoStreams (muxed) / videoOnlyStreams, each entry
     * carrying its yt-dlp format_id so ytDownload can ask for exactly it.
     */
    @PluginMethod
    public void ytInfo(PluginCall call) {
        run(call, () -> {
            String url = call.getString("url", "");
            if (url == null || url.isEmpty()) throw new Exception("missing url");
            ensureYtInit();
            // YouTube's web client needs a JS challenge solver the bundled
            // yt-dlp often lacks (bot check, LOGIN_REQUIRED): the android
            // client still hands out direct URLs, so a failed run retries
            // with it instead of leaving the page with no player.
            VideoInfo info;
            YoutubeDLRequest infoRequest = new YoutubeDLRequest(url);
            infoRequest.addOption("--no-warnings");
            try {
                info = YoutubeDL.getInstance().getInfo(infoRequest);
            } catch (Exception first) {
                infoRequest.addOption("--extractor-args", "youtube:player_client=android");
                info = YoutubeDL.getInstance().getInfo(infoRequest);
            }
            JSObject result = new JSObject();
            result.put("id", info.getId() == null ? "" : info.getId());
            result.put("sourceUrl", info.getWebpageUrl() == null ? url : info.getWebpageUrl());
            result.put("title", info.getTitle() == null ? "" : info.getTitle());
            result.put("artist", info.getUploader() == null ? "" : info.getUploader());
            result.put("duration", info.getDuration());
            result.put("thumbnail", info.getThumbnail() == null ? "" : info.getThumbnail());
            JSArray audios = new JSArray();
            JSArray videos = new JSArray();
            JSArray videoOnly = new JSArray();
            if (info.getFormats() != null) {
                for (VideoFormat format : info.getFormats()) {
                    if (format.getUrl() == null || format.getUrl().isEmpty()) continue;
                    boolean hasVideo = format.getVcodec() != null && !"none".equalsIgnoreCase(format.getVcodec());
                    boolean hasAudio = format.getAcodec() != null && !"none".equalsIgnoreCase(format.getAcodec());
                    if (!hasVideo && !hasAudio) continue;
                    JSObject entry = new JSObject();
                    entry.put("ytFormatId", format.getFormatId() == null ? "" : format.getFormatId());
                    entry.put("format", format.getExt() == null ? "" : format.getExt());
                    entry.put("mime", mimeFromExt(format.getExt(), hasVideo));
                    entry.put("bitrate", hasVideo ? format.getTbr() : format.getAbr());
                    entry.put("size", format.getFileSize() > 0 ? format.getFileSize() : format.getFileSizeApproximate());
                    entry.put("width", format.getWidth());
                    entry.put("height", format.getHeight());
                    entry.put("fps", format.getFps());
                    entry.put("resolution", format.getHeight() > 0 ? format.getHeight() + "p" : "");
                    entry.put("url", format.getUrl());
                    if (hasVideo && hasAudio) videos.put(entry);
                    else if (hasVideo) videoOnly.put(entry);
                    else audios.put(entry);
                }
            }
            result.put("audioStreams", audios);
            result.put("videoStreams", videos);
            result.put("videoOnlyStreams", videoOnly);
            return result;
        });
    }

    /**
     * A playlist, channel, album or set via yt-dlp (--flat-playlist -J):
     * every entry {id, title, artist, duration, thumbnail, url}, plus
     * kind:"playlist" so the app can tell a list from one video.
     */
    @PluginMethod
    public void ytPlaylist(PluginCall call) {
        run(call, () -> {
            String url = call.getString("url", "");
            if (url == null || url.isEmpty()) throw new Exception("missing url");
            ensureYtInit();
            YoutubeDLRequest request = new YoutubeDLRequest(url);
            request.addOption("-J");
            request.addOption("--flat-playlist");
            request.addOption("--no-warnings");
            YoutubeDLResponse response = YoutubeDL.getInstance().execute(request);
            String out = response.getOut();
            JSONObject data = new JSONObject(out == null || out.trim().isEmpty() ? "{}" : out.trim());
            JSONArray entries = data.optJSONArray("entries");
            JSArray items = new JSArray();
            if (entries != null) {
                for (int i = 0; i < entries.length(); i++) {
                    Object raw = entries.opt(i);
                    if (!(raw instanceof JSONObject)) continue;
                    JSONObject entry = (JSONObject) raw;
                    String id = entry.optString("id", "");
                    String entryUrl = entry.optString("webpage_url", entry.optString("url", ""));
                    if (id.isEmpty() && entryUrl.isEmpty()) continue;
                    JSObject item = new JSObject();
                    item.put("id", id);
                    item.put("title", entry.optString("title", ""));
                    item.put("artist", entry.optString("channel",
                            entry.optString("uploader", entry.optString("creator", ""))));
                    item.put("duration", entry.optDouble("duration", 0));
                    String thumb = entry.optString("thumbnail", "");
                    JSONArray thumbs = entry.optJSONArray("thumbnails");
                    if (thumbs != null && thumbs.length() > 0) {
                        int bestWidth = -1;
                        for (int t = 0; t < thumbs.length(); t++) {
                            JSONObject candidate = thumbs.optJSONObject(t);
                            if (candidate == null) continue;
                            String candidateUrl = candidate.optString("url", "");
                            int width = candidate.optInt("width", 0);
                            if (!candidateUrl.isEmpty() && width >= bestWidth) {
                                bestWidth = width;
                                thumb = candidateUrl;
                            }
                        }
                    }
                    if (thumb.isEmpty() && id.matches("[A-Za-z0-9_-]{11}")) {
                        thumb = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
                    }
                    item.put("thumbnail", thumb);
                    item.put("url", entryUrl);
                    items.put(item);
                }
            }
            JSObject result = new JSObject();
            result.put("kind", "playlist");
            result.put("id", data.optString("id", ""));
            result.put("title", data.optString("title", "Lista"));
            result.put("artist", data.optString("channel", data.optString("uploader", "")));
            result.put("itemCount", items.length());
            result.put("entries", items);
            return result;
        });
    }

    /**
     * Downloads through yt-dlp itself: formatId is a yt-dlp -f selector.
     * No FFmpeg artifact is bundled, so audio conversion and yt-dlp merging
     * are not available: HD pairs are downloaded as two streams and merged
     * by mux(). Progress is polled from the output folder size.
     */
    @PluginMethod
    public void ytDownload(PluginCall call) {
        run(call, () -> {
            String url = call.getString("url", "");
            if (url == null || url.isEmpty()) throw new Exception("missing url");
            String id = call.getString("id", "yt");
            String kind = call.getString("kind", "misc");
            if (!"audio".equals(kind) && !"video".equals(kind)) kind = "misc";
            String baseName = call.getString("fileName", "download")
                .replaceAll("[^A-Za-z0-9._ -]", "_").trim();
            if (baseName.isEmpty()) baseName = "download";
            long expected = call.getLong("expectedSize", -1L);
            ensureYtInit();
            File dir = new File(getContext().getFilesDir(), "downloads/" + kind);
            if (!dir.exists()) dir.mkdirs();
            long baseline = 0;
            File[] before = dir.listFiles();
            if (before != null) {
                for (File file : before) baseline += file.length();
            }
            final long baselineTotal = baseline;
            YoutubeDLRequest request = new YoutubeDLRequest(url);
            request.addOption("--no-playlist");
            String formatId = call.getString("formatId", "");
            if (!formatId.isEmpty()) {
                request.addOption("-f", formatId);
                if (formatId.contains("+")) request.addOption("--merge-output-format", "mp4");
            }
            // MP3 for music: yt-dlp downloads the best audio and hands it to
            // the bundled FFmpeg, so the file opens in any player.
            String audioFormat = call.getString("audioFormat", "");
            if (!audioFormat.isEmpty()) {
                request.addOption("-x");
                request.addOption("--audio-format", audioFormat);
                String audioQuality = call.getString("audioQuality", "");
                if (!audioQuality.isEmpty()) request.addOption("--audio-quality", audioQuality);
            }
            request.addOption("-o", new File(dir, baseName + ".%(ext)s").getAbsolutePath());
            java.util.concurrent.atomic.AtomicBoolean done = new java.util.concurrent.atomic.AtomicBoolean(false);
            Thread watcher = new Thread(() -> {
                while (!done.get()) {
                    try {
                        Thread.sleep(600);
                    } catch (InterruptedException interrupted) {
                        return;
                    }
                    if (expected > 0) {
                        long total = 0;
                        File[] files = dir.listFiles();
                        if (files != null) {
                            for (File file : files) total += file.length();
                        }
                        long received = Math.max(0, total - baselineTotal);
                        int percent = (int) Math.min(99, received * 100 / expected);
                        JSObject progress = new JSObject();
                        progress.put("id", id);
                        progress.put("progress", percent);
                        notifyListeners("dlProgress", progress);
                    }
                }
            });
            watcher.setDaemon(true);
            watcher.start();
            YoutubeDLResponse response;
            try {
                response = YoutubeDL.getInstance().execute(request, id);
            } finally {
                done.set(true);
            }
            File found = null;
            String out = response.getOut() == null ? "" : response.getOut();
            String dirPath = dir.getAbsolutePath();
            for (String line : out.split("\r?\n")) {
                String trimmed = line.trim();
                if (trimmed.startsWith(dirPath)) {
                    File candidate = new File(trimmed);
                    if (candidate.isFile()) found = candidate;
                }
            }
            if (found == null) {
                File[] files = dir.listFiles();
                long newest = -1;
                if (files != null) {
                    for (File file : files) {
                        if (file.lastModified() > newest) {
                            newest = file.lastModified();
                            found = file;
                        }
                    }
                }
            }
            if (found == null || !found.exists()) throw new Exception("yt-dlp finished without output file");
            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("path", found.getAbsolutePath());
            result.put("size", found.length());
            return result;
        });
    }

}

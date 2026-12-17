# NewPipe plugin — wiring it into the Android project

Files: NewPipePlugin.java (extraction + downloads) and DownloadService.java
(foreground download notification). Package: com.fletbox.video.touch.

1. Copy both .java files into android/app/src/main/java/ following the
   package path (for example com/example/app/).
2. Register the plugin in MainActivity, before super.onCreate:

       registerPlugin(NewPipePlugin.class);

3. Declare the service and permissions in AndroidManifest.xml, inside
   <application>:

       <service
           android:name=".DownloadService"
           android:exported="false"
           android:foregroundServiceType="dataSync" />

   and with the other uses-permission lines:

       <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
       <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
       <uses-permission
           android:name="android.permission.WRITE_EXTERNAL_STORAGE"
           android:maxSdkVersion="28" />

4. Gradle: add jitpack to allprojects repositories in android/build.gradle
   and these dependencies to android/app/build.gradle:

       implementation "com.github.TeamNewPipe:NewPipeExtractor:v0.27.1"
       implementation "io.github.junkfood02.youtubedl-android:library:0.18.1"
       implementation "io.github.junkfood02.youtubedl-android:ffmpeg:0.18.1"

   yt-dlp (ytInfo/ytDownload) also needs, in the manifest application tag,
   android:extractNativeLibs="true", an ndk abiFilters line with the
   ABIs you ship (for example 'arm64-v8a', 'armeabi-v7a') — the bundled
   Python/ffmpeg libraries are per-ABI native code — and minSdkVersion 24
   in android/variables.gradle (the library's own minimum).

5. To also receive links shared from other apps, add a SEND intent-filter
   (text/plain) to the launcher activity and capture it as Box Music's
   MainActivity does (NewPipePlugin.captureSharedText / emitSharedText).

JS surface: search({query,limit}), info({url|id}) -> metadata + audioStreams
+ videoStreams (muxed) + videoOnlyStreams, download({id}) best-audio file,
downloadUrl({id,url,fileName,kind}) any resolved stream, ytInfo({url}) the
same shape for any site yt-dlp knows, ytPlaylist({url}) a playlist/channel
({kind:"playlist", title, artist, itemCount, entries:[{id,title,artist,
duration,thumbnail,url}]} — every entry, no cap), ytDownload({id,url,formatId,fileName,
kind,expectedSize,audioFormat,audioQuality}) one stream (a "videoId+audioId"
formatId merges to MP4; audioFormat:"mp3" with audioQuality:"320K" converts
to a real MP3), mux({id,videoPath,audioPath,fileName}) HD merge,
trending({limit}), cancel({id}), publish({path,kind}) public Downloads copy,
getSharedText() and the sharedText/dlProgress listener events.

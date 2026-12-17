package com.fletbox.video.touch;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.NotificationCompat;

/**
 * Keeps downloads running with the screen off: NewPipePlugin starts this
 * foreground service while any download is active and updates its
 * notification from the dlProgress stream; when the last download finishes
 * the service removes itself. One low-importance channel, one ongoing
 * notification — no wake locks, no timers of its own.
 */
public class DownloadService extends Service {

    private static final String CHANNEL = "downloads";
    private static final int NOTIFICATION_ID = 4201;

    private static volatile DownloadService instance;
    private static volatile String currentText = "Descargando…";
    private static volatile int currentProgress = -1;

    private NotificationManager manager;

    /** Updates the notification text/progress (no-op while not running). */
    public static void update(String text, int percent) {
        currentText = text;
        currentProgress = percent;
        DownloadService service = instance;
        if (service != null && service.manager != null) {
            service.manager.notify(NOTIFICATION_ID, service.buildNotification());
        }
    }

    /** Removes the notification and stops the service, if it is running. */
    public static void stopNow(Context context) {
        DownloadService service = instance;
        if (service != null) {
            service.stopForeground(STOP_FOREGROUND_REMOVE);
            service.stopSelf();
            instance = null;
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && manager != null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL, "Descargas", NotificationManager.IMPORTANCE_LOW);
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(NOTIFICATION_ID, buildNotification());
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private android.app.Notification buildNotification() {
        String label = "Video Touch";
        try {
            label = getPackageManager().getApplicationLabel(getApplicationInfo()).toString();
        } catch (Exception ignored) {
            // Keep the default title.
        }
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(label)
            .setContentText(currentText)
            .setOngoing(true)
            .setOnlyAlertOnce(true);
        if (currentProgress >= 0) {
            builder.setProgress(100, currentProgress, false);
        }
        return builder.build();
    }
}

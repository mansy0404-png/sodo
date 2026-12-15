package com.mansy0404.sodo;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/** Keeps a visible, low-priority notification while playback is captured. */
public class AudioCaptureService extends Service {

    private static final String CHANNEL_ID = "sodo-capture";
    private static final int NOTIFICATION_ID = 41;
    private static volatile boolean ready = false;

    public static void start(Context context) {
        Intent intent = new Intent(context, AudioCaptureService.class);
        ContextCompat.startForegroundService(context, intent);
    }

    public static void stop(Context context) {
        ready = false;
        context.stopService(new Intent(context, AudioCaptureService.class));
    }

    public static boolean isReady() {
        return ready;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(
            this,
            0,
            open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_sodo)
            .setContentTitle("sodo is listening")
            .setContentText("The pond can hear other apps. Tap to return.")
            .setContentIntent(pending)
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        ready = true;
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        ready = false;
        super.onDestroy();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Device sound",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Shown while the pond listens to other apps.");
        channel.setShowBadge(false);
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) manager.createNotificationChannel(channel);
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

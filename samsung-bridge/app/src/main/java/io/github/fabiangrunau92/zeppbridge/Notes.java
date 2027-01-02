package io.github.fabiangrunau92.zeppbridge;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

/** Mitteilungen; ohne Erlaubnis zeigt Android einfach keine */
final class Notes {

    static void show(Context c, int id, String title, String text, Intent tap) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel("info", "Hinweise", NotificationManager.IMPORTANCE_DEFAULT));
        nm.notify(id, new Notification.Builder(c, "info")
            .setSmallIcon(R.drawable.ic_fg)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, id, tap, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .build());
    }

    /** Zepp öffnen, sonst diese App */
    static Intent zepp(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(Health.ZEPP);
        return i != null ? i : new Intent(c, MainActivity.class);
    }

    private Notes() {}
}

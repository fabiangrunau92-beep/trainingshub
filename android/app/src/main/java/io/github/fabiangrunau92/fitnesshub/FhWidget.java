package io.github.fabiangrunau92.fitnesshub;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;

/** Basis: zeigt das vom Web gezeichnete Bild des Slots; Tippen öffnet die App */
public abstract class FhWidget extends AppWidgetProvider {

    protected abstract String slot();

    /** Größe geändert: App beim nächsten Start neu zeichnen lassen; bis dahin Bild weiter zeigen */
    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, android.os.Bundle o) {
        m.updateAppWidget(id, views(c, slot()));
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) m.updateAppWidget(id, views(c, slot()));
    }

    static RemoteViews views(Context c, String slot) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.fh_widget);
        File f = WidgetBridgePlugin.fileFor(c, slot);
        Bitmap b = f.exists() ? BitmapFactory.decodeFile(f.getAbsolutePath()) : null;
        if (b != null) {
            v.setImageViewBitmap(R.id.fh_widget_image, b);
            v.setViewVisibility(R.id.fh_widget_image, View.VISIBLE);
            v.setViewVisibility(R.id.fh_widget_empty, View.GONE);
        } else {
            v.setViewVisibility(R.id.fh_widget_image, View.GONE);
            v.setViewVisibility(R.id.fh_widget_empty, View.VISIBLE);
        }
        // Tippen öffnet einen Deep Link – was passiert, entscheidet die Web-Schicht (live änderbar)
        Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("fitnesshub://widget/" + slot), c, MainActivity.class);
        i.putExtra("widget", slot);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, slot.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.fh_widget_root, pi);
        return v;
    }

    static void refresh(Context c, Class<?> provider, String slot) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, provider));
        RemoteViews v = views(c, slot);
        for (int id : ids) m.updateAppWidget(id, v);
    }
}

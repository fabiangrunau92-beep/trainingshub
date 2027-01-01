package io.github.fabiangrunau92.fitnesshub;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;

/**
 * Brücke Web → Startbildschirm-Widgets. Die Web-Schicht zeichnet jedes Widget als PNG,
 * das native Widget zeigt nur das Bild. Neue Inhalte kommen so per Live-Update.
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    static final String[] SLOTS = { "s1", "s2", "s3", "m1", "m2", "m3", "l1", "l2", "w1", "t1" };

    static Class<?> providerFor(String slot) {
        switch (slot) {
            case "s1": return WidgetS1.class;
            case "s2": return WidgetS2.class;
            case "m1": return WidgetM1.class;
            case "m2": return WidgetM2.class;
            case "s3": return WidgetS3.class;
            case "m3": return WidgetM3.class;
            case "l2": return WidgetL2.class;
            case "w1": return WidgetW1.class;
            case "t1": return WidgetT1.class;
            default: return WidgetL1.class;
        }
    }

    static File fileFor(Context c, String slot) {
        return new File(c.getFilesDir(), "widget_" + slot + ".png");
    }

    /** { slot, png (Base64 ohne data:-Präfix) } */
    @PluginMethod
    public void save(PluginCall call) {
        String slot = call.getString("slot");
        String png = call.getString("png");
        if (slot == null || png == null) {
            call.reject("slot/png fehlt");
            return;
        }
        Context c = getContext();
        // erst vollständig schreiben, dann tauschen: scheitert es, bleibt das bisherige Bild
        AtomicFile file = new AtomicFile(fileFor(c, slot));
        FileOutputStream out = null;
        try {
            out = file.startWrite();
            out.write(Base64.decode(png, Base64.DEFAULT));
            file.finishWrite(out);
        } catch (Exception e) {
            if (out != null) file.failWrite(out);
            call.reject("Speichern fehlgeschlagen: " + e.getMessage());
            return;
        }
        FhWidget.refresh(c, providerFor(slot), slot);
        call.resolve();
    }

    /** Welche Slots liegen auf dem Startbildschirm? → { slots: ["s1", …] } */
    @PluginMethod
    public void placed(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        JSArray arr = new JSArray();
        JSObject aspect = new JSObject();
        for (String s : SLOTS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(getContext(), providerFor(s)));
            if (ids != null && ids.length > 0) {
                arr.put(s);
                // Hochformat: Breite = MIN_WIDTH, Höhe = MAX_HEIGHT (dp)
                Bundle o = m.getAppWidgetOptions(ids[0]);
                int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
                int h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
                if (w > 0 && h > 0) aspect.put(s, (double) w / (double) h);
            }
        }
        JSObject r = new JSObject();
        r.put("slots", arr);
        r.put("aspect", aspect);
        call.resolve(r);
    }
}

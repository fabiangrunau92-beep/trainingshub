package io.github.fabiangrunau92.fitnesshub;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

/**
 * Brücke Web → Startbildschirm-Widgets. Die Web-Schicht zeichnet jedes Widget als PNG,
 * das native Widget zeigt nur das Bild. Neue Inhalte kommen so per Live-Update.
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    static final String[] SLOTS = { "s1", "s2", "m1", "m2", "l1" };

    static Class<?> providerFor(String slot) {
        switch (slot) {
            case "s1": return WidgetS1.class;
            case "s2": return WidgetS2.class;
            case "m1": return WidgetM1.class;
            case "m2": return WidgetM2.class;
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
        try (FileOutputStream out = new FileOutputStream(fileFor(c, slot))) {
            out.write(Base64.decode(png, Base64.DEFAULT));
        } catch (Exception e) {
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
        for (String s : SLOTS) {
            int[] ids = m.getAppWidgetIds(new ComponentName(getContext(), providerFor(s)));
            if (ids != null && ids.length > 0) arr.put(s);
        }
        JSObject r = new JSObject();
        r.put("slots", arr);
        call.resolve(r);
    }
}

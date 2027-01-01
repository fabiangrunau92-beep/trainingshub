package io.github.fabiangrunau92.fitnesshub;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.service.quicksettings.TileService;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import android.Manifest;
import android.content.ContentUris;
import android.database.Cursor;
import android.provider.CalendarContract;
import java.util.ArrayList;

/**
 * Natives Gerüst für Funktionen, die nicht per Live-Update nachrüstbar sind:
 * Teilen-Empfang, Schnelleinstellungs-Kachel, Akku-/Benachrichtigungs-Einstellungen, Gerätestatus.
 */
@CapacitorPlugin(name = "FhNative", permissions = { @Permission(strings = { Manifest.permission.READ_CALENDAR }, alias = "calendar"), @Permission(strings = { FhPulseWorker.BACKGROUND }, alias = "healthBg") })
public class FhNativePlugin extends Plugin {

    private JSObject pendingShare = null;

    @Override
    public void load() {
        Intent i = getActivity().getIntent();
        if (i != null) pendingShare = shareOf(i);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        JSObject s = shareOf(intent);
        if (s != null) notifyListeners("shareReceived", s, true);
    }

    private JSObject shareOf(Intent i) {
        String a = i.getAction();
        if (!Intent.ACTION_SEND.equals(a) && !Intent.ACTION_SEND_MULTIPLE.equals(a)) return null;
        JSObject o = new JSObject();
        o.put("type", i.getType());
        // manche Apps teilen formatierten Text, den getStringExtra verwirft
        CharSequence text = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
        o.put("text", text == null ? null : text.toString());
        o.put("subject", i.getStringExtra(Intent.EXTRA_SUBJECT));
        JSArray uris = new JSArray();
        if (Intent.ACTION_SEND.equals(a)) {
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.put(u.toString());
        } else {
            ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) for (Uri u : l) uris.put(u.toString());
        }
        o.put("uris", uris);
        return o;
    }

    /** Beim Start geteilter Inhalt (Text, Bilder, GPX/FIT-Dateien) – einmalig */
    @PluginMethod
    public void getShared(PluginCall call) {
        JSObject r = new JSObject();
        r.put("share", pendingShare);
        pendingShare = null;
        call.resolve(r);
    }

    /** Inhalt einer geteilten content://-Datei als Base64 */
    @PluginMethod
    public void readUri(PluginCall call) {
        String uri = call.getString("uri");
        if (uri == null) { call.reject("uri fehlt"); return; }
        try (java.io.InputStream in = getContext().getContentResolver().openInputStream(Uri.parse(uri))) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            long total = 0;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > 30_000_000) { call.reject("Datei zu groß"); return; }
                out.write(buf, 0, n);
            }
            JSObject r = new JSObject();
            r.put("data", android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP));
            r.put("mime", getContext().getContentResolver().getType(Uri.parse(uri)));
            call.resolve(r);
        } catch (Exception e) {
            call.reject("Lesen fehlgeschlagen: " + e.getMessage());
        }
    }

    /** Beschriftung der Schnelleinstellungs-Kachel setzen */
    @PluginMethod
    public void setTile(PluginCall call) {
        getContext().getSharedPreferences("fh_native", Context.MODE_PRIVATE).edit()
            .putString("tile_label", call.getString("label"))
            .putString("tile_sub", call.getString("subtitle"))
            .apply();
        TileService.requestListeningState(getContext(), new ComponentName(getContext(), FhTileService.class));
        call.resolve();
    }

    /** Akku-Optimierung aktiv? (für zuverlässige Hintergrund-Erinnerungen) */
    @PluginMethod
    public void batteryStatus(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject r = new JSObject();
        r.put("ignoring", pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }

    /** Systemseiten öffnen: battery | notifications | app | health */
    @PluginMethod
    public void openSettings(PluginCall call) {
        String what = call.getString("what", "app");
        Context c = getContext();
        Intent i;
        switch (what) {
            case "battery":
                i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                break;
            case "notifications":
                i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
                break;
            default:
                i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + c.getPackageName()));
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    /** Hintergrund-Regeln setzen (JSON, siehe FhWorker) und Abruf an/aus */
    @PluginMethod
    public void setBackground(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        String cfg = call.getString("cfg");
        try {
            if (cfg != null || !on) FhSecret.put(getContext(), "bg_cfg", on ? cfg : null);
        } catch (Exception e) {
            call.reject("Ablage: " + e.getMessage());
            return;
        }
        FhWorker.schedule(getContext(), on);
        call.resolve();
    }

    /** Puls je Stunde auch bei geschlossener App senden (FhPulseWorker); ask = fehlende Freigabe erfragen */
    @PluginMethod
    public void pulseWorker(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        SharedPreferences sp = getContext().getSharedPreferences(FhWorker.PREFS, Context.MODE_PRIVATE);
        try {
            if (!on || call.getString("cfg") != null) FhSecret.put(getContext(), "pulse_cfg", on ? call.getString("cfg") : null);
        } catch (Exception e) {
            call.reject("Ablage: " + e.getMessage());
            return;
        }
        if (!on) sp.edit().remove("pulse_sent").apply();
        if (on && Build.VERSION.SDK_INT >= 34 && !FhPulseWorker.allowed(getContext()) && call.getBoolean("ask", false)) {
            requestPermissionForAlias("healthBg", call, "pulsePermCb");
            return;
        }
        pulseResult(call, on);
    }

    @PermissionCallback
    private void pulsePermCb(PluginCall call) {
        pulseResult(call, true);
    }

    private void pulseResult(PluginCall call, boolean on) {
        boolean ok = FhPulseWorker.allowed(getContext());
        FhPulseWorker.schedule(getContext(), on && ok);
        JSObject r = new JSObject();
        r.put("granted", ok);
        call.resolve(r);
    }

    /** API-Key verschlüsselt ablegen (leer = löschen) */
    @PluginMethod
    public void secretSet(PluginCall call) {
        try {
            FhSecret.put(getContext(), "api_key", call.getString("value"));
            call.resolve();
        } catch (Exception e) {
            call.reject("Ablage: " + e.getMessage());
        }
    }

    @PluginMethod
    public void secretGet(PluginCall call) {
        JSObject r = new JSObject();
        String v = FhSecret.get(getContext(), "api_key");
        r.put("value", v == null ? "" : v);
        call.resolve(r);
    }

    /** Im Hintergrund geholte Daten (FhWorker.snapshot) an die App geben */
    @PluginMethod
    public void bgSnap(PluginCall call) {
        SharedPreferences sp = getContext().getSharedPreferences(FhWorker.PREFS, Context.MODE_PRIVATE);
        JSObject r = new JSObject();
        r.put("snap", sp.getString("bg_snap", null));
        call.resolve(r);
    }

    /** Sofort-Benachrichtigung aus der Web-Schicht (z. B. Rang-Aufstieg) */
    @PluginMethod
    public void notifyNow(PluginCall call) {
        FhWorker.notify(getContext(), call.getInt("id", 990), call.getString("channel", "fh-info"), call.getString("title", "Fitness Hub"), call.getString("body", ""), call.getString("url", "fitnesshub://open/home"));
        call.resolve();
    }

    /** Einfache Gerätedaten für Layout/Performance-Entscheidungen */
    @PluginMethod
    public void info(PluginCall call) {
        JSObject r = new JSObject();
        r.put("sdk", Build.VERSION.SDK_INT);
        r.put("model", Build.MODEL);
        r.put("maker", Build.MANUFACTURER);
        r.put("nativeVersion", 5);
        call.resolve(r);
    }

    /** Kalender-Termine (nur lesen) für die Dienst-Erkennung: Instances löst Serientermine auf */
    @PluginMethod
    public void calendarEvents(PluginCall call) {
        if (getPermissionState("calendar") != PermissionState.GRANTED) {
            if (call.getBoolean("ask", false)) { requestPermissionForAlias("calendar", call, "calendarPermCb"); return; }
            JSObject r = new JSObject();
            r.put("granted", false);
            r.put("events", new JSArray());
            call.resolve(r);
            return;
        }
        readCalendar(call);
    }

    @PermissionCallback
    private void calendarPermCb(PluginCall call) {
        if (getPermissionState("calendar") == PermissionState.GRANTED) readCalendar(call);
        else {
            JSObject r = new JSObject();
            r.put("granted", false);
            r.put("events", new JSArray());
            call.resolve(r);
        }
    }

    private void readCalendar(PluginCall call) {
        int back = call.getInt("back", 21), ahead = call.getInt("ahead", 21);
        long now = System.currentTimeMillis(), day = 86400000L;
        android.net.Uri.Builder b = CalendarContract.Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(b, now - back * day);
        ContentUris.appendId(b, now + ahead * day);
        String[] cols = { CalendarContract.Instances.TITLE, CalendarContract.Instances.BEGIN, CalendarContract.Instances.END, CalendarContract.Instances.ALL_DAY, CalendarContract.Instances.CALENDAR_DISPLAY_NAME };
        JSArray out = new JSArray();
        try (Cursor c = getContext().getContentResolver().query(b.build(), cols, null, null, CalendarContract.Instances.BEGIN + " ASC")) {
            while (c != null && c.moveToNext() && out.length() < 800) {
                JSObject e = new JSObject();
                e.put("title", c.getString(0));
                e.put("begin", c.getLong(1));
                e.put("end", c.getLong(2));
                e.put("allDay", c.getInt(3) == 1);
                e.put("cal", c.getString(4));
                out.put(e);
            }
        } catch (Exception ex) {
            call.reject("calendar: " + ex.getMessage());
            return;
        }
        JSObject r = new JSObject();
        r.put("granted", true);
        r.put("events", out);
        call.resolve(r);
    }
}

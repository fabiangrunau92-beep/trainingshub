package io.github.fabiangrunau92.fitnesshub;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.NetworkType;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Hintergrund-Abruf (WorkManager, ca. alle 30 min). Was geprüft und gemeldet wird, steht in Regeln,
 * die die App als JSON hinterlegt (live änderbar):
 * { "auth": "...", "athlete": "0", "rules": [ { "id": "morning", "path": "wellness/today", "need": ["sleepSecs"],
 *   "fromHour": 5, "toHour": 12, "once": "day", "title": "Guten Morgen", "body": "Schlaf {sleepSecs:hm} h · HRV {hrv:0} ms",
 *   "url": "fitnesshub://open/morning", "channel": "fh-morning" } ] }
 * Platzhalter {feld:hm|0|1} aus der Intervals-Antwort.
 */
public class FhWorker extends Worker {

    static final String PREFS = "fh_native";

    public FhWorker(@NonNull Context c, @NonNull WorkerParameters p) {
        super(c, p);
    }

    /**
     * Akkusparend (Fabian 23.12.): genau EIN Abruf am Tag, morgens zur eingestellten Minute
     * (cfg.morningMin, Standard 7:00). Danach plant sich der Lauf selbst für den nächsten Morgen.
     * Der alte halbstündliche Abruf "fh-bg" wird entfernt.
     */
    static void schedule(Context c, boolean on) {
        schedule(c, on, false);
    }

    /** fromWorker: an den laufenden Auftrag anhängen statt ihn zu ersetzen (Ersetzen würde ihn abbrechen) */
    static void schedule(Context c, boolean on, boolean fromWorker) {
        WorkManager wm = WorkManager.getInstance(c);
        wm.cancelUniqueWork("fh-bg");
        if (!on) {
            wm.cancelUniqueWork("fh-morning");
            wm.cancelUniqueWork("fh-retry");
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove("bg_due").apply();
            return;
        }
        long now = System.currentTimeMillis();
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        // Der Abruf von heute ist fällig und wartet noch (z. B. auf Netz): stehen lassen, sonst fiele er beim Öffnen der App aus
        long due = sp.getLong("bg_due", 0);
        if (!fromWorker && due <= now && sp.getLong("bg_ran", 0) < due && day(due).equals(day(now))) return;
        int morning = 7 * 60;
        JSONObject days = null;
        try {
            String cfgS = FhSecret.get(c, "bg_cfg");
            if (cfgS != null) {
                JSONObject cfg = new JSONObject(cfgS);
                morning = cfg.optInt("morningMin", morning);
                // Minute je Datum nach Dienstplan: nach einem Nachtdienst gilt der Nachmittag nur für diesen einen Tag
                days = cfg.optJSONObject("days");
            }
        } catch (Exception ignored) {
        }
        long at = 0;
        for (int i = 0; i < 3 && at <= now + 60000L; i++) {
            Calendar next = Calendar.getInstance();
            next.add(Calendar.DAY_OF_YEAR, i);
            int min = days == null ? morning : days.optInt(day(next.getTimeInMillis()), morning);
            next.set(Calendar.HOUR_OF_DAY, min / 60);
            next.set(Calendar.MINUTE, min % 60);
            next.set(Calendar.SECOND, 0);
            at = next.getTimeInMillis();
        }
        sp.edit().putLong("bg_due", at).apply();
        long delay = at - now;
        // nur mit Netz und nicht bei niedrigem Akku
        Constraints cs = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build();
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(FhWorker.class).setInitialDelay(delay, TimeUnit.MILLISECONDS).setConstraints(cs).build();
        wm.enqueueUniqueWork("fh-morning", fromWorker ? ExistingWorkPolicy.APPEND_OR_REPLACE : ExistingWorkPolicy.REPLACE, r);
    }

    private static String day(long ms) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(ms));
    }

    /** Kürzel des Kontos wie acctOf in native/pulseShare.ts; der Schlüssel selbst steht nicht darin */
    static String acct(JSONObject cfg) {
        String plain = new String(Base64.decode(cfg.optString("auth"), Base64.DEFAULT));
        String key = plain.substring(plain.indexOf(':') + 1);
        return Integer.toUnsignedString((cfg.optString("athlete", "0") + "|" + key).hashCode(), 36);
    }

    /** Schlaf noch nicht in Intervals (Uhr spät abgeglichen): stündlich erneut, höchstens zweimal am Tag */
    private static void retryLater(Context c, int tries) {
        Constraints cs = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build();
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(FhWorker.class)
            .setInitialDelay(1, TimeUnit.HOURS)
            .setConstraints(cs)
            .setInputData(new Data.Builder().putInt("tries", tries).build())
            .build();
        // eigener Name: der Auftrag für den nächsten Morgen bleibt unberührt
        WorkManager.getInstance(c).enqueueUniqueWork("fh-retry", ExistingWorkPolicy.APPEND_OR_REPLACE, r);
    }

    @NonNull
    @Override
    public Result doWork() {
        int tries = getInputData().getInt("tries", 0);
        Context c = getApplicationContext();
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String cfgS = FhSecret.get(c, "bg_cfg");
        if (cfgS == null) return Result.success();
        // nächsten Morgen planen (auch wenn dieser Lauf scheitert)
        try {
            if (tries == 0) sp.edit().putLong("bg_ran", System.currentTimeMillis()).apply();
            if (tries == 0) schedule(c, true, true);
        } catch (Exception ignored) {
        }
        try {
            JSONObject cfg = new JSONObject(cfgS);
            snapshot(sp, cfg, tries > 0);
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            if (tries < 2 && cfg.optBoolean("snap", false) && !day.equals(sp.getString("bg_sleep_day", ""))) retryLater(c, tries + 1);
            JSONArray rules = cfg.optJSONArray("rules");
            if (rules == null) return Result.success();
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
            for (int i = 0; i < rules.length(); i++) {
                JSONObject r = rules.getJSONObject(i);
                String id = r.optString("id", "r" + i);
                if (hour < r.optInt("fromHour", 0) || hour > r.optInt("toHour", 23)) continue;
                String onceKey = "sent_" + id;
                if ("day".equals(r.optString("once")) && today.equals(sp.getString(onceKey, ""))) continue;
                String path = r.optString("path", "").replace("today", today);
                JSONObject data = fetch(cfg.optString("auth"), cfg.optString("athlete", "0"), path);
                if (data == null) continue;
                boolean ok = true;
                JSONArray need = r.optJSONArray("need");
                if (need != null) for (int k = 0; k < need.length(); k++) if (data.isNull(need.getString(k)) || !data.has(need.getString(k))) ok = false;
                if (!ok) continue;
                notify(c, r.optInt("nid", 900 + i), r.optString("channel", "fh-info"), fill(r.optString("title"), data), fill(r.optString("body"), data), r.optString("url", "fitnesshub://open/home"));
                sp.edit().putString(onceKey, today).apply();
            }
        } catch (Exception e) {
            return Result.success();
        }
        return Result.success();
    }

    /**
     * Daten der letzten 3 Tage holen und für die App ablegen (bg_snap), damit sie beim Öffnen
     * sofort aktuell ist. Einmal am Tag (morgens), nachts nie.
     */
    private void snapshot(SharedPreferences sp, JSONObject cfg, boolean retry) {
        if (!cfg.optBoolean("snap", false)) return;
        Calendar cal = Calendar.getInstance();
        int hour = cal.get(Calendar.HOUR_OF_DAY);
        if (hour < 5) return;
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
        String today = f.format(cal.getTime());
        long last = sp.getLong("bg_snap_at", 0);
        if (!retry && System.currentTimeMillis() - last < 3 * 3600000L) return;
        cal.add(Calendar.DAY_OF_YEAR, -2);
        String q = "oldest=" + f.format(cal.getTime()) + "&newest=" + today;
        String auth = cfg.optString("auth");
        String ath = cfg.optString("athlete", "0");
        String w = fetchRaw(auth, ath, "wellness?" + q);
        String a = fetchRaw(auth, ath, "activities?" + q);
        if (w == null || a == null) return;
        try {
            JSONArray wa = new JSONArray(w);
            for (int k = 0; k < wa.length(); k++) {
                JSONObject o = wa.getJSONObject(k);
                if (today.equals(o.optString("id")) && !o.isNull("sleepSecs") && o.has("sleepSecs")) sp.edit().putString("bg_sleep_day", today).apply();
            }
            JSONObject snap = new JSONObject();
            snap.put("at", System.currentTimeMillis());
            snap.put("acct", acct(cfg));
            snap.put("wellness", wa);
            snap.put("activities", new JSONArray(a));
            sp.edit().putString("bg_snap", snap.toString()).putLong("bg_snap_at", System.currentTimeMillis()).apply();
        } catch (Exception e) {
            // ungültige Antwort: beim nächsten Lauf erneut
        }
    }

    private String fetchRaw(String auth, String athlete, String path) {
        HttpURLConnection con = null;
        try {
            URL u = new URL("https://intervals.icu/api/v1/athlete/" + athlete + "/" + path);
            con = (HttpURLConnection) u.openConnection();
            con.setConnectTimeout(15000);
            con.setReadTimeout(20000);
            con.setRequestProperty("Authorization", "Basic " + auth);
            con.setRequestProperty("Accept", "application/json");
            if (con.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(con.getInputStream()))) {
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
            }
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (con != null) con.disconnect();
        }
    }

    private JSONObject fetch(String auth, String athlete, String path) {
        HttpURLConnection con = null;
        try {
            URL u = new URL("https://intervals.icu/api/v1/athlete/" + athlete + "/" + path);
            con = (HttpURLConnection) u.openConnection();
            con.setConnectTimeout(15000);
            con.setReadTimeout(15000);
            con.setRequestProperty("Authorization", "Basic " + auth);
            con.setRequestProperty("Accept", "application/json");
            if (con.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(con.getInputStream()))) {
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
            }
            return new JSONObject(sb.toString());
        } catch (Exception e) {
            return null;
        } finally {
            if (con != null) con.disconnect();
        }
    }

    static String fill(String t, JSONObject d) {
        StringBuilder out = new StringBuilder();
        int i = 0;
        while (i < t.length()) {
            int a = t.indexOf('{', i);
            if (a < 0) { out.append(t.substring(i)); break; }
            int b = t.indexOf('}', a);
            if (b < 0) { out.append(t.substring(i)); break; }
            out.append(t, i, a);
            String[] f = t.substring(a + 1, b).split(":");
            double v = d.optDouble(f[0], Double.NaN);
            String fmt = f.length > 1 ? f[1] : "0";
            if (Double.isNaN(v)) out.append("–");
            else if ("hm".equals(fmt)) {
                // erst auf Minuten runden, sonst entsteht „7:60“
                long m = Math.round(v / 60);
                out.append(m / 60).append(":").append(String.format(Locale.US, "%02d", m % 60));
            }
            else if ("1".equals(fmt)) out.append(String.format(Locale.GERMANY, "%.1f", v));
            else out.append(Math.round(v));
            i = b + 1;
        }
        return out.toString();
    }

    static void notify(Context c, int id, String channel, String title, String body, String url) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(channel) == null) {
            nm.createNotificationChannel(new NotificationChannel(channel, "Fitness Hub", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url), c, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        NotificationCompat.Builder nb = new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_stat_fh)
            .setColor(0xFF4CC38A)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(pi)
            .setAutoCancel(true);
        try {
            NotificationManagerCompat.from(c).notify(id, nb.build());
        } catch (SecurityException e) {
            // keine Benachrichtigungs-Berechtigung
        }
    }
}

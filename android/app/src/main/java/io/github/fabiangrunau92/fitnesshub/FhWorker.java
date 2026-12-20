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
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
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

    static void schedule(Context c, boolean on) {
        WorkManager wm = WorkManager.getInstance(c);
        if (!on) {
            wm.cancelUniqueWork("fh-bg");
            return;
        }
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(FhWorker.class, 30, TimeUnit.MINUTES).build();
        wm.enqueueUniquePeriodicWork("fh-bg", ExistingPeriodicWorkPolicy.UPDATE, r);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        SharedPreferences sp = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String cfgS = sp.getString("bg_cfg", null);
        if (cfgS == null) return Result.success();
        try {
            JSONObject cfg = new JSONObject(cfgS);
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
            else if ("hm".equals(fmt)) out.append((int) (v / 3600)).append(":").append(String.format(Locale.US, "%02d", (int) Math.round((v % 3600) / 60)));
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

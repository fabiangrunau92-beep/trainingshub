package io.github.fabiangrunau92.fitnesshub;

import android.annotation.TargetApi;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsGroupedByDurationResponse;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.HeartRateRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Sendet den Puls je Stunde von gestern und heute alle 2 Stunden an das eigene Intervals-Konto, auch bei geschlossener App.
 * Nur auf dem Handy, auf dem der Schalter an ist. Format wie utils/pulseCode.ts. Braucht Android 14 und die Freigabe,
 * Gesundheitsdaten im Hintergrund zu lesen; sonst sendet die App beim Öffnen. Das Feld legt die App beim ersten Senden an.
 */
public class FhPulseWorker extends Worker {

    static final String BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    private static final String HEART = "android.permission.health.READ_HEART_RATE";
    private static final String NAME = "fh-pulse";

    public FhPulseWorker(@NonNull Context c, @NonNull WorkerParameters p) {
        super(c, p);
    }

    static boolean allowed(Context c) {
        return Build.VERSION.SDK_INT >= 34
            && c.checkSelfPermission(BACKGROUND) == PackageManager.PERMISSION_GRANTED
            && c.checkSelfPermission(HEART) == PackageManager.PERMISSION_GRANTED;
    }

    static void schedule(Context c, boolean on) {
        WorkManager wm = WorkManager.getInstance(c);
        if (!on) {
            wm.cancelUniqueWork(NAME);
            return;
        }
        Constraints cs = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).setRequiresBatteryNotLow(true).build();
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(FhPulseWorker.class, 2, TimeUnit.HOURS).setConstraints(cs).build();
        // KEEP: jedes Öffnen der App ruft schedule auf und darf den Takt nicht neu beginnen
        wm.enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, r);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        SharedPreferences sp = c.getSharedPreferences(FhWorker.PREFS, Context.MODE_PRIVATE);
        String cfgS = FhSecret.get(c, "pulse_cfg");
        if (cfgS == null || !allowed(c)) return Result.success();
        try {
            String body = read(c);
            if (body == null) return Result.success();
            JSONObject cfg = new JSONObject(cfgS);
            // Marke samt Konto: ein neues Konto bekommt die Werte auch dann, wenn sie unverändert sind
            String mark = FhWorker.acct(cfg) + "|" + body;
            if (mark.equals(sp.getString("pulse_sent", null))) return Result.success();
            if (put(cfg.optString("auth"), cfg.optString("athlete", "0"), body)) sp.edit().putString("pulse_sent", mark).apply();
        } catch (Exception e) {
            // nächster Lauf in 2 Stunden, spätestens beim Öffnen der App
        }
        return Result.success();
    }

    /** Ø-Puls je Stunde ab gestern 0 Uhr als Körper für wellness-bulk; null = nichts gemessen */
    @TargetApi(34)
    private String read(Context c) throws Exception {
        HealthConnectManager hc = c.getSystemService(HealthConnectManager.class);
        if (hc == null) return null;
        ZoneId zone = ZoneId.systemDefault();
        Instant from = LocalDate.now(zone).minusDays(1).atStartOfDay(zone).toInstant();
        AggregateRecordsRequest<Long> req = new AggregateRecordsRequest.Builder<Long>(new TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(Instant.now()).build())
            .addAggregationType(HeartRateRecord.BPM_AVG)
            .build();
        CompletableFuture<List<AggregateRecordsGroupedByDurationResponse<Long>>> f = new CompletableFuture<>();
        hc.aggregateGroupByDuration(req, Duration.ofHours(1), Runnable::run, new OutcomeReceiver<List<AggregateRecordsGroupedByDurationResponse<Long>>, HealthConnectException>() {
            @Override
            public void onResult(List<AggregateRecordsGroupedByDurationResponse<Long>> l) {
                f.complete(l);
            }

            @Override
            public void onError(@NonNull HealthConnectException e) {
                f.completeExceptionally(e);
            }
        });
        TreeMap<String, String[]> days = new TreeMap<>();
        for (AggregateRecordsGroupedByDurationResponse<Long> r : f.get(60, TimeUnit.SECONDS)) {
            Long v = r.get(HeartRateRecord.BPM_AVG);
            if (v == null || v < 25 || v > 240) continue;
            ZonedDateTime t = r.getStartTime().atZone(zone);
            String[] h = days.computeIfAbsent(t.toLocalDate().toString(), k -> new String[24]);
            h[t.getHour()] = String.format(Locale.US, "%02x", v);
        }
        if (days.isEmpty()) return null;
        JSONArray out = new JSONArray();
        for (String d : days.keySet()) {
            StringBuilder s = new StringBuilder();
            for (String x : days.get(d)) s.append(x == null ? "--" : x);
            out.put(new JSONObject().put("id", d).put("FhPuls", s.toString()));
        }
        return out.toString();
    }

    private boolean put(String auth, String athlete, String body) {
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL("https://intervals.icu/api/v1/athlete/" + athlete + "/wellness-bulk").openConnection();
            con.setRequestMethod("PUT");
            con.setConnectTimeout(15000);
            con.setReadTimeout(20000);
            con.setDoOutput(true);
            con.setRequestProperty("Authorization", "Basic " + auth);
            con.setRequestProperty("Content-Type", "application/json");
            try (OutputStream os = con.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
            }
            return con.getResponseCode() == 200;
        } catch (Exception e) {
            return false;
        } finally {
            if (con != null) con.disconnect();
        }
    }
}

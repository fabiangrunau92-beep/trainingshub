package io.github.fabiangrunau92.zeppbridge;

import android.annotation.TargetApi;
import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsGroupedByDurationResponse;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.HeartRateVariabilityRmssdRecord;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.RestingHeartRateRecord;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.SleepSessionRecord.StageType;
import android.health.connect.datatypes.StepsRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** Liest Health Connect (Android 14+). Gibt es Werte von Zepp, zählen nur diese, sonst alle. */
@TargetApi(34)
final class Health {

    static final String BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    static final String HEART = "android.permission.health.READ_HEART_RATE";
    static final String SLEEP = "android.permission.health.READ_SLEEP";
    static final String RHR = "android.permission.health.READ_RESTING_HEART_RATE";
    static final String HRV = "android.permission.health.READ_HEART_RATE_VARIABILITY";
    static final String STEPS = "android.permission.health.READ_STEPS";
    static final String[] READ = { HEART, SLEEP, RHR, HRV, STEPS };
    private static final String ZEPP = "com.huami.watch.hmwatchmanager";

    static boolean has(Context c, String p) {
        return c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean any(Context c) {
        for (String p : READ) if (has(c, p)) return true;
        return false;
    }

    static final class Night {
        Instant start, end, written;
        double asleep;
    }

    private final Context c;
    private final HealthConnectManager hc;
    private final ZoneId zone = ZoneId.systemDefault();
    /** wann der Schlaf von heute in Health Connect ankam; null = noch nicht da */
    Instant sleepArrived;
    Instant lastPulse;
    /** die Nacht läuft vielleicht noch: Werte von heute sind erst ein Zwischenstand */
    boolean asleep;

    Health(Context c) {
        this.c = c;
        hc = Build.VERSION.SDK_INT >= 34 ? c.getSystemService(HealthConnectManager.class) : null;
    }

    boolean available() {
        return hc != null;
    }

    private static <T> OutcomeReceiver<T, HealthConnectException> to(CompletableFuture<T> f) {
        return new OutcomeReceiver<T, HealthConnectException>() {
            @Override
            public void onResult(T r) {
                f.complete(r);
            }

            @Override
            public void onError(HealthConnectException e) {
                f.completeExceptionally(e);
            }
        };
    }

    private static DataOrigin zepp() {
        return new DataOrigin.Builder().setPackageName(ZEPP).build();
    }

    private <T extends Record> List<T> read(Class<T> k, Instant from) throws Exception {
        List<T> l = read(k, from, true);
        return l.isEmpty() ? read(k, from, false) : l;
    }

    private <T extends Record> List<T> read(Class<T> k, Instant from, boolean onlyZepp) throws Exception {
        List<T> out = new ArrayList<>();
        long page = -1;
        do {
            ReadRecordsRequestUsingFilters.Builder<T> b = new ReadRecordsRequestUsingFilters.Builder<>(k)
                .setTimeRangeFilter(new TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(Instant.now()).build())
                .setPageSize(1000);
            if (onlyZepp) b.addDataOrigins(zepp());
            if (page != -1) b.setPageToken(page);
            else b.setAscending(true);
            CompletableFuture<ReadRecordsResponse<T>> f = new CompletableFuture<>();
            hc.readRecords(b.build(), Runnable::run, to(f));
            ReadRecordsResponse<T> r = f.get(60, TimeUnit.SECONDS);
            out.addAll(r.getRecords());
            page = r.getNextPageToken();
        } while (page != -1);
        return out;
    }

    /** Ø-Puls je Stunde ab dem Tag, je Tag 24 Werte */
    Map<String, Integer[]> pulse(LocalDate from) throws Exception {
        Map<String, Integer[]> m = new TreeMap<>();
        if (!has(c, HEART)) return m;
        pulse(from, true, m);
        if (m.isEmpty()) pulse(from, false, m);
        return m;
    }

    private void pulse(LocalDate from, boolean onlyZepp, Map<String, Integer[]> m) throws Exception {
        AggregateRecordsRequest.Builder<Long> b = new AggregateRecordsRequest.Builder<Long>(
            new TimeInstantRangeFilter.Builder().setStartTime(from.atStartOfDay(zone).toInstant()).setEndTime(Instant.now()).build())
            .addAggregationType(HeartRateRecord.BPM_AVG);
        if (onlyZepp) b.addDataOriginsFilter(zepp());
        CompletableFuture<List<AggregateRecordsGroupedByDurationResponse<Long>>> f = new CompletableFuture<>();
        hc.aggregateGroupByDuration(b.build(), Duration.ofHours(1), Runnable::run, to(f));
        for (AggregateRecordsGroupedByDurationResponse<Long> r : f.get(60, TimeUnit.SECONDS)) {
            Long v = r.get(HeartRateRecord.BPM_AVG);
            if (v == null || v < 25 || v > 240) continue;
            ZonedDateTime t = r.getStartTime().atZone(zone);
            m.computeIfAbsent(t.toLocalDate().toString(), k -> new Integer[24])[t.getHour()] = v.intValue();
            lastPulse = r.getStartTime();
        }
    }

    /** Schritte je Stunde ab dem Tag, nur von Zepp: Das Handy zählt selbst mit und käme sonst als fremde Reihe dazu */
    Map<String, Integer[]> steps(LocalDate from) throws Exception {
        Map<String, Integer[]> m = new TreeMap<>();
        if (!has(c, STEPS)) return m;
        AggregateRecordsRequest<Long> q = new AggregateRecordsRequest.Builder<Long>(
            new TimeInstantRangeFilter.Builder().setStartTime(from.atStartOfDay(zone).toInstant()).setEndTime(Instant.now()).build())
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).addDataOriginsFilter(stepsFrom()).build();
        CompletableFuture<List<AggregateRecordsGroupedByDurationResponse<Long>>> f = new CompletableFuture<>();
        hc.aggregateGroupByDuration(q, Duration.ofHours(1), Runnable::run, to(f));
        for (AggregateRecordsGroupedByDurationResponse<Long> r : f.get(60, TimeUnit.SECONDS)) {
            Long v = r.get(StepsRecord.STEPS_COUNT_TOTAL);
            if (v == null || v <= 0) continue;
            ZonedDateTime t = r.getStartTime().atZone(zone);
            Integer[] h = m.computeIfAbsent(t.toLocalDate().toString(), k -> new Integer[24]);
            // bei der Zeitumstellung kommt eine Stunde doppelt vor
            h[t.getHour()] = (h[t.getHour()] == null ? 0 : h[t.getHour()]) + v.intValue();
        }
        return m;
    }

    /** nur der Test im Emulator setzt hier die eigene App ein */
    static String stepsApp = ZEPP;

    private static DataOrigin stepsFrom() {
        return new DataOrigin.Builder().setPackageName(stepsApp).build();
    }

    /** Zeitpunkt des neuesten Pulswerts nach `from`, 0 = keiner */
    private long lastSample(Instant from) throws Exception {
        long t = 0;
        if (has(c, HEART)) for (HeartRateRecord r : read(HeartRateRecord.class, from))
            for (HeartRateRecord.HeartRateSample s : r.getSamples()) t = Math.max(t, s.getTime().toEpochMilli());
        return t;
    }

    /** Schlaf, Ruhepuls, HRV je Tag. Eine Nacht zählt zum Tag des Aufwachens. */
    Map<String, EnumMap<Rules.Metric, Double>> days(LocalDate from) throws Exception {
        Map<String, EnumMap<Rules.Metric, Double>> out = new TreeMap<>();
        Instant start = from.minusDays(1).atStartOfDay(zone).toInstant();
        Map<String, Night> nights = new TreeMap<>();
        if (has(c, SLEEP)) {
            for (Night n : nights(read(SleepSessionRecord.class, start))) {
                String d = n.end.atZone(zone).toLocalDate().toString();
                Night o = nights.get(d);
                if (o == null || n.asleep > o.asleep) nights.put(d, n);
            }
            Night today = nights.get(LocalDate.now(zone).toString());
            sleepArrived = today == null ? null : today.written;
            asleep = today != null && !Rules.over(today.end.toEpochMilli(), lastSample(today.end), Instant.now().toEpochMilli());
            for (Map.Entry<String, Night> e : nights.entrySet())
                put(out, e.getKey(), Rules.Metric.SLEEP, e.getValue().asleep);
        }
        if (has(c, RHR)) for (RestingHeartRateRecord r : read(RestingHeartRateRecord.class, start))
            put(out, r.getTime().atZone(zone).toLocalDate().toString(), Rules.Metric.RHR, (double) r.getBeatsPerMinute());
        if (has(c, HRV)) {
            Map<String, double[]> night = new TreeMap<>(), day = new TreeMap<>();
            for (HeartRateVariabilityRmssdRecord r : read(HeartRateVariabilityRmssdRecord.class, start)) {
                String d = r.getTime().atZone(zone).toLocalDate().toString();
                add(day, d, r.getHeartRateVariabilityMillis());
                for (Map.Entry<String, Night> e : nights.entrySet()) {
                    Night n = e.getValue();
                    if (!r.getTime().isBefore(n.start) && !r.getTime().isAfter(n.end)) add(night, e.getKey(), r.getHeartRateVariabilityMillis());
                }
            }
            day.putAll(night);
            for (Map.Entry<String, double[]> e : day.entrySet()) put(out, e.getKey(), Rules.Metric.HRV, (double) Math.round(e.getValue()[0] / e.getValue()[1]));
        }
        out.keySet().removeIf(d -> d.compareTo(from.toString()) < 0);
        return out;
    }

    private static void add(Map<String, double[]> m, String d, double v) {
        double[] a = m.computeIfAbsent(d, k -> new double[2]);
        a[0] += v;
        a[1]++;
    }

    private static void put(Map<String, EnumMap<Rules.Metric, Double>> m, String d, Rules.Metric k, double v) {
        if (k.ok(v)) m.computeIfAbsent(d, x -> new EnumMap<>(Rules.Metric.class)).put(k, v);
    }

    /** Teile einer Nacht mit höchstens 90 Minuten Pause gehören zusammen; Wachzeiten zählen nicht als Schlaf */
    private static List<Night> nights(List<SleepSessionRecord> l) {
        l.sort(Comparator.comparing(SleepSessionRecord::getStartTime));
        List<Night> out = new ArrayList<>();
        Night n = null;
        for (SleepSessionRecord r : l) {
            double s = Duration.between(r.getStartTime(), r.getEndTime()).getSeconds();
            for (SleepSessionRecord.Stage g : r.getStages())
                if (g.getType() == StageType.STAGE_TYPE_AWAKE || g.getType() == StageType.STAGE_TYPE_AWAKE_IN_BED || g.getType() == StageType.STAGE_TYPE_AWAKE_OUT_OF_BED)
                    s -= Duration.between(g.getStartTime(), g.getEndTime()).getSeconds();
            Instant w = r.getMetadata().getLastModifiedTime();
            if (n != null && r.getStartTime().isBefore(n.end)) {
                // überlappende Aufzeichnung: die längere gilt
                if (s > n.asleep) {
                    n.start = r.getStartTime();
                    n.asleep = s;
                    n.written = w;
                }
                if (r.getEndTime().isAfter(n.end)) n.end = r.getEndTime();
                continue;
            }
            if (n == null || Duration.between(n.end, r.getStartTime()).toMinutes() > 90) {
                n = new Night();
                n.start = r.getStartTime();
                out.add(n);
            }
            n.asleep += s;
            n.end = r.getEndTime();
            n.written = w;
        }
        return out;
    }
}

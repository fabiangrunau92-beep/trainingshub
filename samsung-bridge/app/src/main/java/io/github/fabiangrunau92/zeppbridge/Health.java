package io.github.fabiangrunau92.zeppbridge;

import android.annotation.TargetApi;
import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsGroupedByDurationResponse;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.changelog.ChangeLogTokenRequest;
import android.health.connect.changelog.ChangeLogTokenResponse;
import android.health.connect.changelog.ChangeLogsRequest;
import android.health.connect.changelog.ChangeLogsResponse;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.BloodGlucoseRecord;
import android.health.connect.datatypes.BloodPressureRecord;
import android.health.connect.datatypes.BodyFatRecord;
import android.health.connect.datatypes.HeartRateRecord;
import android.health.connect.datatypes.HeartRateVariabilityRmssdRecord;
import android.health.connect.datatypes.HydrationRecord;
import android.health.connect.datatypes.InstantRecord;
import android.health.connect.datatypes.IntervalRecord;
import android.health.connect.datatypes.NutritionRecord;
import android.health.connect.datatypes.OxygenSaturationRecord;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.RespiratoryRateRecord;
import android.health.connect.datatypes.RestingHeartRateRecord;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.SleepSessionRecord.StageType;
import android.health.connect.datatypes.StepsRecord;
import android.health.connect.datatypes.Vo2MaxRecord;
import android.health.connect.datatypes.WeightRecord;
import android.health.connect.datatypes.units.Mass;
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
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.function.ToDoubleFunction;

/** Liest Health Connect (Android 14+). Je Wert zählt genau eine Quelle. */
@TargetApi(34)
final class Health {

    static final String BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
    static final String HEART = "android.permission.health.READ_HEART_RATE";
    static final String SLEEP = "android.permission.health.READ_SLEEP";
    static final String RHR = "android.permission.health.READ_RESTING_HEART_RATE";
    static final String HRV = "android.permission.health.READ_HEART_RATE_VARIABILITY";
    static final String STEPS = "android.permission.health.READ_STEPS";
    static final String[] READ = { HEART, SLEEP, RHR, HRV, STEPS };
    static final String ZEPP = "com.huami.watch.hmwatchmanager";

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

    private static Class<? extends Record> type(Value v) {
        return switch (v) {
            case PULSE, SLEEP_HR -> HeartRateRecord.class;
            case STEPS -> StepsRecord.class;
            case SLEEP -> SleepSessionRecord.class;
            case RHR -> RestingHeartRateRecord.class;
            case HRV -> HeartRateVariabilityRmssdRecord.class;
            case SPO2 -> OxygenSaturationRecord.class;
            case RESP -> RespiratoryRateRecord.class;
            case VO2 -> Vo2MaxRecord.class;
            case WEIGHT -> WeightRecord.class;
            case BODY_FAT -> BodyFatRecord.class;
            case BP -> BloodPressureRecord.class;
            case GLUCOSE -> BloodGlucoseRecord.class;
            case WATER -> HydrationRecord.class;
            case FOOD -> NutritionRecord.class;
        };
    }

    /** eingeschaltete und freigegebene Werte; ändert sich die Auswahl, gilt das alte Lesezeichen nicht mehr */
    String watched() {
        StringBuilder s = new StringBuilder();
        for (Value v : Value.values()) if (v.on(c)) s.append(v.name()).append(' ');
        return s.toString();
    }

    /** Lesezeichen in Health Connect, ab dem später nach Änderungen gefragt wird */
    String bookmark() throws Exception {
        ChangeLogTokenRequest.Builder b = new ChangeLogTokenRequest.Builder();
        for (Value v : Value.values()) if (v.on(c)) b.addRecordType(type(v));
        CompletableFuture<ChangeLogTokenResponse> f = new CompletableFuture<>();
        hc.getChangeLogToken(b.build(), Runnable::run, to(f));
        return f.get(60, TimeUnit.SECONDS).getToken();
    }

    /** eine einzige kleine Frage statt aller Werte der letzten zwei Wochen */
    boolean changed(String bookmark) throws Exception {
        CompletableFuture<ChangeLogsResponse> f = new CompletableFuture<>();
        hc.getChangeLogs(new ChangeLogsRequest.Builder(bookmark).setPageSize(1).build(), Runnable::run, to(f));
        ChangeLogsResponse r = f.get(60, TimeUnit.SECONDS);
        return !r.getUpsertedRecords().isEmpty() || !r.getDeletedLogs().isEmpty() || r.hasMorePages();
    }

    /** Was welche App liefert: Paketname → Werte und Zeitpunkt des neuesten Eintrags */
    final Map<String, EnumMap<Value, Long>> apps = new TreeMap<>();

    private void saw(Value v, String pkg, long at) {
        apps.computeIfAbsent(pkg, k -> new EnumMap<>(Value.class)).merge(v, at, Math::max);
    }

    private static long time(Record r) {
        return (r instanceof InstantRecord i ? i.getTime() : ((IntervalRecord) r).getEndTime()).toEpochMilli();
    }

    private static DataOrigin origin(String pkg) {
        return new DataOrigin.Builder().setPackageName(pkg).build();
    }

    /** Einträge nur einer App: die gewählte, sonst Zepp (bei Werten der Uhr), sonst die mit den meisten Tagen. Nie gemischt. */
    private <T extends Record> List<T> read(Value v, Class<T> k, Instant from) throws Exception {
        Map<String, List<T>> by = new TreeMap<>();
        for (T r : read(k, from, null)) {
            String p = r.getMetadata().getDataOrigin().getPackageName();
            by.computeIfAbsent(p, x -> new ArrayList<>()).add(r);
            saw(v, p, time(r));
        }
        Map<String, Integer> days = new TreeMap<>();
        for (Map.Entry<String, List<T>> e : by.entrySet()) days.put(e.getKey(), (int) e.getValue().stream().map(r -> time(r) / 86400000L).distinct().count());
        String p = Rules.pick(Conf.source(c, v), v.watch ? ZEPP : null, days);
        return p == null ? new ArrayList<>() : by.get(p);
    }

    private <T extends Record> List<T> read(Class<T> k, Instant from, DataOrigin only) throws Exception {
        List<T> out = new ArrayList<>();
        long page = -1;
        do {
            ReadRecordsRequestUsingFilters.Builder<T> b = new ReadRecordsRequestUsingFilters.Builder<>(k)
                .setTimeRangeFilter(new TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(Instant.now()).build())
                .setPageSize(1000);
            if (only != null) b.addDataOrigins(only);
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

    private AggregateRecordsRequest<Long> heart(Instant from, Instant to, String pkg) {
        AggregateRecordsRequest.Builder<Long> b = new AggregateRecordsRequest.Builder<Long>(new TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build())
            .addAggregationType(HeartRateRecord.BPM_AVG);
        if (pkg != null) b.addDataOriginsFilter(origin(pkg));
        return b.build();
    }

    private List<AggregateRecordsGroupedByDurationResponse<Long>> hours(Instant from, String pkg) throws Exception {
        CompletableFuture<List<AggregateRecordsGroupedByDurationResponse<Long>>> f = new CompletableFuture<>();
        hc.aggregateGroupByDuration(heart(from, Instant.now(), pkg), Duration.ofHours(1), Runnable::run, to(f));
        return f.get(60, TimeUnit.SECONDS);
    }

    /** Quelle des Pulses, steht nach pulse() fest */
    private String pulseApp;

    /** Ø-Puls je Stunde ab dem Tag, je Tag 24 Werte */
    Map<String, Integer[]> pulse(LocalDate day) throws Exception {
        Map<String, Integer[]> m = new TreeMap<>();
        if (!has(c, HEART)) return m;
        Instant from = day.atStartOfDay(zone).toInstant();
        List<AggregateRecordsGroupedByDurationResponse<Long>> l = hours(from, null);
        Map<String, Integer> n = new TreeMap<>();
        for (AggregateRecordsGroupedByDurationResponse<Long> r : l) {
            if (r.get(HeartRateRecord.BPM_AVG) == null) continue;
            Set<DataOrigin> o = r.getDataOrigins(HeartRateRecord.BPM_AVG);
            for (DataOrigin d : o) {
                n.merge(d.getPackageName(), 1, Integer::sum);
                saw(Value.PULSE, d.getPackageName(), r.getStartTime().toEpochMilli());
            }
        }
        pulseApp = Rules.pick(Conf.source(c, Value.PULSE), ZEPP, n);
        if (pulseApp == null) return m;
        if (n.size() > 1) l = hours(from, pulseApp);
        for (AggregateRecordsGroupedByDurationResponse<Long> r : l) {
            Long v = r.get(HeartRateRecord.BPM_AVG);
            if (v == null || v < 25 || v > 240) continue;
            ZonedDateTime t = r.getStartTime().atZone(zone);
            m.computeIfAbsent(t.toLocalDate().toString(), k -> new Integer[24])[t.getHour()] = v.intValue();
            lastPulse = r.getStartTime();
        }
        return m;
    }

    /** Ø-Puls einer Nacht, null = nichts gemessen */
    private Long asleepPulse(Night n) throws Exception {
        CompletableFuture<AggregateRecordsResponse<Long>> f = new CompletableFuture<>();
        hc.aggregate(heart(n.start, n.end, pulseApp), Runnable::run, to(f));
        return f.get(60, TimeUnit.SECONDS).get(HeartRateRecord.BPM_AVG);
    }

    /** nur der Test im Emulator setzt hier die eigene App ein */
    static String stepsApp = ZEPP;

    /**
     * Schritte je Stunde ab dem Tag, nur von Zepp: Das Handy zählt selbst mit und käme sonst als fremde Reihe dazu.
     * Aus den Einträgen statt als Summe von Health Connect, denn die lässt Apps weg, die nicht in der Reihenfolge der Quellen stehen.
     */
    Map<String, Integer[]> steps(LocalDate from) throws Exception {
        if (!Value.STEPS.on(c)) return new TreeMap<>();
        String want = Conf.source(c, Value.STEPS);
        if (want.isEmpty()) want = stepsApp;
        List<long[]> l = new ArrayList<>();
        for (StepsRecord r : read(StepsRecord.class, from.atStartOfDay(zone).toInstant(), null)) {
            String p = r.getMetadata().getDataOrigin().getPackageName();
            saw(Value.STEPS, p, r.getEndTime().toEpochMilli());
            if (p.equals(want)) l.add(new long[] { r.getStartTime().toEpochMilli(), r.getEndTime().toEpochMilli(), r.getCount() });
        }
        Map<String, Integer[]> m = Rules.stepsByHour(l, zone);
        m.keySet().removeIf(d -> d.compareTo(from.toString()) < 0);
        return m;
    }

    /** Zeitpunkt des neuesten Pulswerts nach `from`, 0 = keiner */
    private long lastSample(Instant from) throws Exception {
        long t = 0;
        if (has(c, HEART)) for (HeartRateRecord r : read(HeartRateRecord.class, from, pulseApp == null ? null : origin(pulseApp)))
            for (HeartRateRecord.HeartRateSample s : r.getSamples()) t = Math.max(t, s.getTime().toEpochMilli());
        return t;
    }

    /** alle Tageswerte; erst pulse() aufrufen. Eine Nacht zählt zum Tag des Aufwachens. */
    Map<String, EnumMap<Rules.Metric, Double>> days(LocalDate from) throws Exception {
        Map<String, EnumMap<Rules.Metric, Double>> out = new TreeMap<>();
        Instant start = from.minusDays(1).atStartOfDay(zone).toInstant();
        Map<String, Night> nights = new TreeMap<>();
        if (has(c, SLEEP)) {
            for (Night n : nights(read(Value.SLEEP, SleepSessionRecord.class, start))) {
                String d = n.end.atZone(zone).toLocalDate().toString();
                Night o = nights.get(d);
                if (o == null || n.asleep > o.asleep) nights.put(d, n);
            }
            Night today = nights.get(LocalDate.now(zone).toString());
            sleepArrived = today == null ? null : today.written;
            asleep = today != null && !Rules.over(today.end.toEpochMilli(), lastSample(today.end), Instant.now().toEpochMilli());
            String recent = LocalDate.now(zone).minusDays(2).toString();
            for (Map.Entry<String, Night> e : nights.entrySet()) {
                if (Value.SLEEP.on(c)) put(out, e.getKey(), Rules.Metric.SLEEP, e.getValue().asleep);
                // ältere Nächte ändern sich nicht mehr, das spart Rechenzeit
                if (Value.SLEEP_HR.on(c) && pulseApp != null && e.getKey().compareTo(recent) >= 0 && e.getValue().asleep >= 3 * 3600) {
                    Long v = asleepPulse(e.getValue());
                    if (v != null) put(out, e.getKey(), Rules.Metric.SLEEP_HR, v);
                }
            }
        }
        if (Value.RHR.on(c)) for (RestingHeartRateRecord r : read(Value.RHR, RestingHeartRateRecord.class, start))
            put(out, day(r.getTime()), Rules.Metric.RHR, (double) r.getBeatsPerMinute());
        mean(out, nights, Value.HRV, HeartRateVariabilityRmssdRecord.class, start, HeartRateVariabilityRmssdRecord::getHeartRateVariabilityMillis);
        mean(out, nights, Value.SPO2, OxygenSaturationRecord.class, start, r -> r.getPercentage().getValue());
        mean(out, nights, Value.RESP, RespiratoryRateRecord.class, start, RespiratoryRateRecord::getRate);
        last(out, Value.VO2, Vo2MaxRecord.class, start, Vo2MaxRecord::getVo2MillilitersPerMinuteKilogram);
        last(out, Value.WEIGHT, WeightRecord.class, start, r -> r.getWeight().getInGrams() / 1000);
        last(out, Value.BODY_FAT, BodyFatRecord.class, start, r -> r.getPercentage().getValue());
        last(out, Value.GLUCOSE, BloodGlucoseRecord.class, start, r -> r.getLevel().getInMillimolesPerLiter());
        if (Value.BP.on(c)) for (BloodPressureRecord r : read(Value.BP, BloodPressureRecord.class, start)) {
            put(out, day(r.getTime()), Rules.Metric.SYS, r.getSystolic().getInMillimetersOfMercury());
            put(out, day(r.getTime()), Rules.Metric.DIA, r.getDiastolic().getInMillimetersOfMercury());
        }
        EnumMap<Rules.Metric, Map<String, double[]>> sum = new EnumMap<>(Rules.Metric.class);
        if (Value.WATER.on(c)) for (HydrationRecord r : read(Value.WATER, HydrationRecord.class, start))
            add(sum.computeIfAbsent(Rules.Metric.WATER, k -> new TreeMap<>()), day(r.getStartTime()), r.getVolume().getInLiters());
        if (Value.FOOD.on(c)) for (NutritionRecord r : read(Value.FOOD, NutritionRecord.class, start)) {
            String d = day(r.getStartTime());
            if (r.getEnergy() != null) add(sum.computeIfAbsent(Rules.Metric.KCAL, k -> new TreeMap<>()), d, r.getEnergy().getInCalories() / 1000);
            grams(sum, Rules.Metric.CARBS, d, r.getTotalCarbohydrate());
            grams(sum, Rules.Metric.PROTEIN, d, r.getProtein());
            grams(sum, Rules.Metric.FAT, d, r.getTotalFat());
        }
        for (Map.Entry<Rules.Metric, Map<String, double[]>> m : sum.entrySet())
            for (Map.Entry<String, double[]> e : m.getValue().entrySet()) put(out, e.getKey(), m.getKey(), e.getValue()[0]);
        out.keySet().removeIf(d -> d.compareTo(from.toString()) < 0);
        return out;
    }

    private String day(Instant t) {
        return t.atZone(zone).toLocalDate().toString();
    }

    private static void grams(EnumMap<Rules.Metric, Map<String, double[]>> sum, Rules.Metric m, String d, Mass v) {
        if (v != null) add(sum.computeIfAbsent(m, k -> new TreeMap<>()), d, v.getInGrams());
    }

    /** letzter Messwert des Tages */
    private <T extends InstantRecord> void last(Map<String, EnumMap<Rules.Metric, Double>> out, Value v, Class<T> k, Instant start, ToDoubleFunction<T> f) throws Exception {
        if (v.on(c)) for (T r : read(v, k, start)) put(out, day(r.getTime()), v.metrics[0], f.applyAsDouble(r));
    }

    /** Mittel der Nacht, ohne Nachtwerte Mittel des Tages */
    private <T extends InstantRecord> void mean(Map<String, EnumMap<Rules.Metric, Double>> out, Map<String, Night> nights, Value v, Class<T> k, Instant start, ToDoubleFunction<T> f) throws Exception {
        if (!v.on(c)) return;
        Map<String, double[]> night = new TreeMap<>(), day = new TreeMap<>();
        for (T r : read(v, k, start)) {
            double x = f.applyAsDouble(r);
            add(day, day(r.getTime()), x);
            for (Map.Entry<String, Night> e : nights.entrySet()) {
                Night n = e.getValue();
                if (!r.getTime().isBefore(n.start) && !r.getTime().isAfter(n.end)) add(night, e.getKey(), x);
            }
        }
        day.putAll(night);
        for (Map.Entry<String, double[]> e : day.entrySet()) put(out, e.getKey(), v.metrics[0], e.getValue()[0] / e.getValue()[1]);
    }

    private static void add(Map<String, double[]> m, String d, double v) {
        double[] a = m.computeIfAbsent(d, k -> new double[2]);
        a[0] += v;
        a[1]++;
    }

    private static void put(Map<String, EnumMap<Rules.Metric, Double>> m, String d, Rules.Metric k, double v) {
        if (k.ok(v)) m.computeIfAbsent(d, x -> new EnumMap<>(Rules.Metric.class)).put(k, k.round(v));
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

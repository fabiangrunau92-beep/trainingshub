
===== Rules.java =====


/** Reine Regeln ohne Android, damit sie sich testen lassen. */
final class Rules {

    /**
     * Tageswerte für Felder in Intervals: Feldname, erlaubte Abweichung beim Vergleich, sinnvoller Bereich, Nachkommastellen.
     * strict: Intervals holt den Wert auch selbst von Zepp, geschrieben wird erst nach bestandenem Vergleich.
     * night: gehört zur Nacht und wird erst gesendet, wenn sie vorbei ist.
     */
    enum Metric {
        SLEEP("sleepSecs", "Schlaf", 15 * 60, 3 * 3600, 16 * 3600, 0, true, true),
        RHR("restingHR", "Ruhepuls", 2, 25, 120, 0, true, true),
        HRV("hrv", "HRV", 3, 5, 250, 0, true, true),
        SLEEP_HR("avgSleepingHR", "Puls im Schlaf", 3, 25, 150, 0, false, true),
        WEIGHT("weight", "Gewicht", 0.5, 25, 300, 1, false, false),
        BODY_FAT("bodyFat", "Körperfett", 1, 2, 70, 1, false, false),
        SPO2("spO2", "Sauerstoff im Blut", 1.5, 60, 100, 1, false, true),
        RESP("respiration", "Atemfrequenz", 1.5, 4, 60, 1, false, true),
        VO2("vo2max", "VO2max", 1.5, 10, 95, 1, false, false),
        SYS("systolic", "Blutdruck oben", 5, 60, 260, 0, false, false),
        DIA("diastolic", "Blutdruck unten", 5, 30, 180, 0, false, false),
        GLUCOSE("bloodGlucose", "Blutzucker", 0.5, 1, 35, 1, false, false),
        WATER("hydrationVolume", "Getrunken", 0.3, 0.05, 15, 2, false, false),
        KCAL("kcalConsumed", "Gegessen", 100, 1, 15000, 0, false, false),
        CARBS("carbohydrates", "Kohlenhydrate", 15, 1, 2000, 0, false, false),
        PROTEIN("protein", "Eiweiß", 10, 1, 1000, 0, false, false),
        FAT("fatTotal", "Fett", 10, 1, 1000, 0, false, false);

        final String field, label;
        final double tol, min, max;
        final int dec;
        final boolean strict, night;

        Metric(String field, String label, double tol, double min, double max, int dec, boolean strict, boolean night) {
            this.field = field;
            this.label = label;
            this.tol = tol;
            this.min = min;
            this.max = max;
            this.dec = dec;
            this.strict = strict;
            this.night = night;
        }

        boolean ok(Double v) {
            return v != null && v >= min && v <= max;
        }

        double round(double v) {
            double f = Math.pow(10, dec);
            return Math.round(v * f) / f;
        }

        boolean same(Double a, Double b) {
            return a != null && b != null && Math.abs(a - b) < 0.5 * Math.pow(10, -dec);
        }
    }

    /** Quelle eines Werts: gewählte App, sonst die bevorzugte, sonst die mit den meisten Tagen; null = keine */
    static String pick(String want, String prefer, Map<String, Integer> days) {
        if (!want.isEmpty()) return days.containsKey(want) ? want : null;
        if (prefer != null && days.containsKey(prefer)) return prefer;
        String best = null;
        for (Map.Entry<String, Integer> e : days.entrySet()) if (best == null || e.getValue() > days.get(best)) best = e.getKey();
        return best;
    }

    enum Check { WAIT, OK, DIFF }

    /** so viele Tage müssen zum Vergleich da sein */
    static final int NEED = 3;

    /**
     * Passt der Wert aus Health Connect zu dem, was Intervals direkt von Zepp hat? Nur dann darf die App Lücken füllen,
     * sonst stünden zwei verschieden gemessene Reihen in einem Feld. Paare: {Health Connect, Intervals}.
     */
    static Check check(Metric m, List<double[]> pairs) {
        if (pairs.size() < NEED) return Check.WAIT;
        int hit = 0;
        for (double[] p : pairs) if (Math.abs(p[0] - p[1]) <= m.tol) hit++;
        return hit >= Math.ceil(pairs.size() * 0.8) ? Check.OK : Check.DIFF;
    }

    /**
     * Schreiben nur in ein leeres Feld oder über einen Wert, den die App selbst geschrieben hat und der sich geändert hat.
     */
    static boolean write(Metric m, Check c, Double hc, Double there, Double mine) {
        if (c == Check.DIFF || (m.strict && c != Check.OK) || !m.ok(hc)) return false;
        if (there == null || there <= 0) return true;
        return m.same(there, mine) && !m.same(there, hc);
    }

    // ---------- Takt und Akku ----------

    /** gewählter Abstand in Minuten für diese Stunde; 0 = Pause. Nacht ist von 22 Uhr bis zum Morgenfenster. */
    static int every(int hour, int from, int to, int morning, int day, int night) {
        return hour >= from && hour < to ? morning : hour >= 22 || hour < from ? night : day;
    }

    /** etwas Spielraum, weil Android die Läufe verschiebt */
    static boolean due(int every, long agoMs) {
        return every > 0 && (agoMs < 0 || agoMs >= every * 48000L);
    }

    static double runsPerDay(int from, int to, int morning, int day, int night) {
        double n = 0;
        for (int h = 0; h < 24; h++) {
            int e = every(h, from, to, morning, day, night);
            if (e > 0) n += 60.0 / e;
        }
        return n;
    }

    /** Annahme: So lange ein Lauf dauert und 6 Sekunden danach (Funk) zieht das Handy etwa 250 mA mehr */
    static final double MA = 250, TAIL = 6;

    static double mah(double runs, double secondsPerRun) {
        return runs * (secondsPerRun + TAIL) * MA / 3600;
    }

    /**
     * Ist die Nacht zu Ende? Gleicht Zepp nachts ab, endet der Schlaf scheinbar beim letzten Messwert (1.1.: 4:13 statt 8:23 h).
     * Fertig ist er erst, wenn danach noch mindestens 15 Minuten Puls gemessen wurde; ohne Puls nach 90 Minuten.
     */
    static boolean over(long end, long lastPulse, long now) {
        return now - end >= 90 * 60000L || lastPulse - end >= 15 * 60000L;
    }

    // Puls je Stunde, gleiches Format wie src/utils/pulseCode.ts in Fitness Hub

    static final String PULSE = "FhPuls";

    static String encode(Integer[] h) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 24; i++) s.append(h[i] != null && h[i] >= 25 && h[i] <= 240 ? String.format(Locale.US, "%02x", h[i]) : "--");
        return s.toString();
    }

    static boolean valid(String s) {
        return s != null && s.matches("(?:[0-9a-f]{2}|--){24}");
    }

    static boolean empty(String s) {
        return s.replace("-", "").isEmpty();
    }

    /** eigene Stunden gelten; was nur in Intervals steht, bleibt erhalten */
    static String merge(String own, String there) {
        if (!valid(there)) return own;
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 48; i += 2) {
            String o = own.substring(i, i + 2);
            s.append(o.equals("--") ? there.substring(i, i + 2) : o);
        }
        return s.toString();
    }

    // Schritte je Stunde, gleiches Format wie src/utils/stepCode.ts in Fitness Hub: 24 × 4 Hexadezimalziffern

    static final String STEPS = "FhSchritte";

    static String encodeSteps(Integer[] h) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 24; i++) s.append(h[i] != null && h[i] > 0 && h[i] <= 30000 ? String.format(Locale.US, "%04x", h[i]) : "----");
        return s.toString();
    }

    static String mergeSteps(String own, String there) {
        if (there == null || !there.matches("(?:[0-9a-f]{4}|----){24}")) return own;
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < 96; i += 4) {
            String o = own.substring(i, i + 4);
            s.append(o.equals("----") ? there.substring(i, i + 4) : o);
        }
        return s.toString();
    }

    /**
     * Einträge {Beginn, Ende, Schritte} auf die Stunden verteilen, anteilig nach Zeit. Überschneiden sich Einträge,
     * zählt die gemeinsame Zeit nur einmal; es gilt der frühere, bei gleichem Beginn der längere.
     */
    static Map<String, Integer[]> stepsByHour(List<long[]> in, ZoneId zone) {
        List<long[]> l = new ArrayList<>(in);
        l.sort((a, b) -> a[0] != b[0] ? Long.compare(a[0], b[0]) : Long.compare(b[1], a[1]));
        Map<String, double[]> sum = new TreeMap<>();
        long done = Long.MIN_VALUE;
        for (long[] r : l) {
            long len = Math.max(1, r[1] - r[0]), end = r[0] + len;
            for (long t = Math.max(r[0], done); t < end; ) {
                ZonedDateTime z = Instant.ofEpochMilli(t).atZone(zone);
                long next = Math.min(end, z.truncatedTo(ChronoUnit.HOURS).plusHours(1).toInstant().toEpochMilli());
                sum.computeIfAbsent(z.toLocalDate().toString(), k -> new double[24])[z.getHour()] += (double) r[2] * (next - t) / len;
                t = next;
            }
            done = Math.max(done, end);
        }
        Map<String, Integer[]> out = new TreeMap<>();
        for (Map.Entry<String, double[]> e : sum.entrySet()) {
            Integer[] h = new Integer[24];
            double total = 0;
            long given = 0;
            // fortlaufend runden, damit die Tagessumme stimmt
            for (int i = 0; i < 24; i++) {
                total += e.getValue()[i];
                int v = (int) (Math.round(total) - given);
                given += v;
                if (v > 0) h[i] = v;
            }
            out.put(e.getKey(), h);
        }
        return out;
    }

    static int sum(Integer[] h) {
        int n = 0;
        if (h != null) for (Integer v : h) if (v != null) n += v;
        return n;
    }

    private Rules() {}
}

===== Value.java =====


/** Was die App übertragen kann: je Zeile ein Schalter, eine Freigabe in Health Connect und eine wählbare Quelle. */
enum Value {
    PULSE("Puls je Stunde", "HEART_RATE", true),
    STEPS("Schritte je Stunde", "STEPS", true),
    SLEEP("Schlaf", "SLEEP", true, Metric.SLEEP),
    RHR("Ruhepuls", "RESTING_HEART_RATE", true, Metric.RHR),
    HRV("HRV", "HEART_RATE_VARIABILITY", true, Metric.HRV),
    SLEEP_HR("Puls im Schlaf", "HEART_RATE", true, Metric.SLEEP_HR),
    SPO2("Sauerstoff im Blut", "OXYGEN_SATURATION", true, Metric.SPO2),
    RESP("Atemfrequenz", "RESPIRATORY_RATE", true, Metric.RESP),
    VO2("VO2max", "VO2_MAX", true, Metric.VO2),
    WEIGHT("Gewicht", "WEIGHT", false, Metric.WEIGHT),
    BODY_FAT("Körperfett", "BODY_FAT", false, Metric.BODY_FAT),
    BP("Blutdruck", "BLOOD_PRESSURE", false, Metric.SYS, Metric.DIA),
    GLUCOSE("Blutzucker", "BLOOD_GLUCOSE", false, Metric.GLUCOSE),
    WATER("Trinken", "HYDRATION", false, Metric.WATER),
    FOOD("Essen", "NUTRITION", false, Metric.KCAL, Metric.CARBS, Metric.PROTEIN, Metric.FAT);

    final String label, permission;
    /** ohne eigene Wahl zählt zuerst Zepp; sonst die App, die an den meisten Tagen liefert */
    final boolean watch;
    final Metric[] metrics;

    Value(String label, String permission, boolean watch, Metric... metrics) {
        this.label = label;
        this.permission = "android.permission.health.READ_" + permission;
        this.watch = watch;
        this.metrics = metrics;
    }

    boolean on(Context c) {
        return Health.has(c, permission) && !Conf.off(c, this);
    }

    static Value of(Metric m) {
        for (Value v : values()) for (Metric x : v.metrics) if (x == m) return v;
        throw new IllegalArgumentException();
    }
}

===== Conf.java =====


/** Einstellungen. Jede wird irgendwo gelesen; neue nur mit Wirkung. */
final class Conf {

    static final String MORNING = "every_morning", DAY = "every_day", NIGHT = "every_night", FROM = "from", TO = "to",
        WIFI = "wifi", LOW = "low", STALE = "stale", NUDGE = "nudge", AUTO = "auto_update";

    static SharedPreferences sp(Context c) {
        return c.getSharedPreferences("conf", Context.MODE_PRIVATE);
    }

    static int num(Context c, String k) {
        int d = switch (k) {
            case MORNING -> 15;
            case DAY -> 60;
            case NIGHT -> 0;
            case FROM -> 4;
            case TO -> 11;
            case STALE -> 6;
            default -> throw new IllegalArgumentException(k);
        };
        return sp(c).getInt(k, d);
    }

    static void num(Context c, String k, int v) {
        sp(c).edit().putInt(k, v).apply();
    }

    static boolean is(Context c, String k) {
        return sp(c).getBoolean(k, false);
    }

    static void is(Context c, String k, boolean v) {
        sp(c).edit().putBoolean(k, v).apply();
    }

    static boolean off(Context c, Value v) {
        return sp(c).getStringSet("off", Set.of()).contains(v.name());
    }

    static void off(Context c, Value v, boolean off) {
        Set<String> s = new HashSet<>(sp(c).getStringSet("off", Set.of()));
        if (off) s.add(v.name());
        else s.remove(v.name());
        sp(c).edit().putStringSet("off", s).apply();
    }

    /** gewählte Quelle (Paketname), leer = automatisch */
    static String source(Context c, Value v) {
        return sp(c).getString("src_" + v.name(), "");
    }

    static void source(Context c, Value v, String pkg) {
        sp(c).edit().putString("src_" + v.name(), pkg).apply();
    }

    static int every(Context c, int hour) {
        return Rules.every(hour, num(c, FROM), num(c, TO), num(c, MORNING), num(c, DAY), num(c, NIGHT));
    }

    static double runs(Context c) {
        return Rules.runsPerDay(num(c, FROM), num(c, TO), num(c, MORNING), num(c, DAY), num(c, NIGHT));
    }

    private Conf() {}
}

===== Power.java =====


/**
 * Misst jeden Lauf (Dauer, Datenmenge) und rechnet daraus den Akkubedarf. Android sagt Apps ihren echten
 * Verbrauch nicht, deshalb ist das eine Schätzung; den Messwert zeigt nur die Akku-Seite von Android.
 */
final class Power {

    private final long wall = SystemClock.elapsedRealtime(), bytes = traffic();

    private static long traffic() {
        long a = TrafficStats.getUidRxBytes(Process.myUid()), b = TrafficStats.getUidTxBytes(Process.myUid());
        return a < 0 || b < 0 ? 0 : a + b;
    }

    void done(Context c) {
        synchronized (Power.class) {
            try {
                JSONObject all = all(c);
                String day = LocalDate.now().toString(), old = LocalDate.now().minusDays(7).toString();
                JSONObject d = all.optJSONObject(day);
                if (d == null) all.put(day, d = new JSONObject());
                d.put("runs", d.optInt("runs") + 1);
                d.put("ms", d.optLong("ms") + SystemClock.elapsedRealtime() - wall);
                d.put("bytes", d.optLong("bytes") + Math.max(0, traffic() - bytes));
                List<String> gone = new ArrayList<>();
                for (Iterator<String> i = all.keys(); i.hasNext(); ) {
                    String k = i.next();
                    if (k.compareTo(old) < 0) gone.add(k);
                }
                for (String k : gone) all.remove(k);
                Sync.prefs(c).edit().putString("use", all.toString()).apply();
            } catch (org.json.JSONException ignored) {
            }
        }
    }

    static JSONObject all(Context c) {
        try {
            return new JSONObject(Sync.prefs(c).getString("use", "{}"));
        } catch (org.json.JSONException e) {
            return new JSONObject();
        }
    }

    static JSONObject today(Context c) {
        JSONObject d = all(c).optJSONObject(LocalDate.now().toString());
        return d == null ? new JSONObject() : d;
    }

    /** mittlere Dauer eines Laufs in Sekunden; ohne Messung 5 */
    static double seconds(Context c) {
        JSONObject a = all(c);
        double ms = 0, n = 0;
        for (Iterator<String> i = a.keys(); i.hasNext(); ) {
            JSONObject d = a.optJSONObject(i.next());
            if (d == null) continue;
            ms += d.optLong("ms");
            n += d.optInt("runs");
        }
        return n == 0 ? 5 : Math.min(120, ms / n / 1000);
    }

    /** Akkugröße in mAh aus Ladung und Ladestand; 4400, wenn das Gerät sie nicht nennt */
    static double capacity(Context c) {
        BatteryManager b = c.getSystemService(BatteryManager.class);
        double charge = b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER) / 1000.0, level = b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
        double full = level >= 20 ? charge / level * 100 : 0;
        return full >= 2000 && full <= 12000 ? full : 4400;
    }

    /** Prozent des Akkus am Tag bei so vielen Läufen */
    static double percent(Context c, double runs) {
        double mah = Rules.mah(runs, seconds(c)) + (Conf.is(c, Conf.NUDGE) ? Rules.mah(2, Nudge.SECONDS) : 0);
        return mah / capacity(c) * 100;
    }
}

===== Nudge.java =====


/**
 * Intervals holt Schlafpunkte, HRV und Schritte erst dann bei Zepp ab, wenn jemand die Website besucht.
 */
final class Nudge {

    static final String SITE = "https://intervals.icu/";
    static final int SECONDS = 25;

    /** nur intervals.icu selbst darf in diesem Fenster laufen */
    static boolean inside(Uri u) {
        String h = u.getHost();
        return "https".equals(u.getScheme()) && h != null && (h.equals("intervals.icu") || h.endsWith(".intervals.icu"));
    }

    static boolean loginPage(String url) {
        String p = url == null ? null : Uri.parse(url).getPath();
        return p != null && (p.contains("login") || p.contains("signup") || p.contains("sign-in"));
    }

    @SuppressLint("SetJavaScriptEnabled")
    static void prepare(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
    }

    /** morgens, sobald die Nacht da ist (spätestens 11 Uhr), und abends ab 20 Uhr für die Schritte */
    static boolean due(Context c, boolean nightArrived) {
        if (!Conf.is(c, Conf.NUDGE)) return false;
        int h = LocalTime.now().getHour();
        String slot = h >= 20 ? "b" : h >= 11 || (nightArrived && h >= Conf.num(c, Conf.FROM)) ? "a" : null;
        return slot != null && !(LocalDate.now() + slot).equals(Sync.prefs(c).getString("nudgeSlot", ""));
    }

    /** nicht auf dem Haupt-Thread aufrufen; „ok“, „login“ oder „net“ */
    static String run(Context c) {
        Handler ui = new Handler(Looper.getMainLooper());
        AtomicReference<WebView> web = new AtomicReference<>();
        AtomicReference<String> res = new AtomicReference<>("net");
        CountDownLatch end = new CountDownLatch(1);
        ui.post(() -> {
            try {
                WebView w = new WebView(c);
                web.set(w);
                prepare(w);
                w.layout(0, 0, 1080, 1920);
                w.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                        return !inside(r.getUrl());
                    }

                    @Override
                    public void onPageFinished(WebView v, String url) {
                        if (!"login".equals(res.get())) res.set("ok");
                    }

                    @Override
                    public void onReceivedError(WebView v, WebResourceRequest r, android.webkit.WebResourceError e) {
                        if (r.isForMainFrame()) {
                            res.set("net");
                            end.countDown();
                        }
                    }
                });
                w.loadUrl(SITE);
            } catch (Exception e) {
                end.countDown();
            }
        });
        try {
            end.await(SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        CountDownLatch closed = new CountDownLatch(1);
        ui.post(() -> {
            WebView w = web.get();
            if (w != null) {
                if ("ok".equals(res.get()) && loginPage(w.getUrl())) res.set("login");
                w.stopLoading();
                w.destroy();
            }
            closed.countDown();
        });
        try {
            closed.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        String r = res.get();
        var ed = Sync.prefs(c).edit().putString("nudge", r).putLong("nudgeAt", System.currentTimeMillis());
        // ohne Netz beim nächsten Lauf noch einmal
        if (!"net".equals(r)) ed.putString("nudgeSlot", LocalDate.now() + (LocalTime.now().getHour() >= 20 ? "b" : "a"));
        ed.apply();
        return r;
    }

    private Nudge() {}
}

===== SyncWorker.java =====


/** Läuft im eingestellten Takt, auch nach einem Neustart des Handys; Android darf den Zeitpunkt verschieben. Kein Wecker-Recht. */
public class SyncWorker extends Worker {

    public SyncWorker(@NonNull Context c, @NonNull WorkerParameters p) {
        super(c, p);
    }

    /** bei jedem Öffnen und nach jeder Änderung; gleiche Einstellungen lassen den laufenden Takt in Ruhe */
    static void schedule(Context c) {
        int min = 24 * 60;
        for (int h = 0; h < 24; h++) {
            int e = Conf.every(c, h);
            if (e > 0) min = Math.min(min, e);
        }
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("sync", ExistingPeriodicWorkPolicy.UPDATE,
            new PeriodicWorkRequest.Builder(SyncWorker.class, Math.max(15, min), TimeUnit.MINUTES)
                .setConstraints(new Constraints.Builder()
                    .setRequiredNetworkType(Conf.is(c, Conf.WIFI) ? NetworkType.UNMETERED : NetworkType.CONNECTED)
                    .setRequiresBatteryNotLow(Conf.is(c, Conf.LOW))
                    .build())
                .build());
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        SharedPreferences sp = Sync.prefs(c);
        if (!Rules.due(Conf.every(c, LocalTime.now().getHour()), System.currentTimeMillis() - sp.getLong("okAt", 0))) return Result.success();
        // ohne diese Freigabe darf die App nur lesen, solange sie offen ist
        if (Health.has(c, Health.BACKGROUND) && Sync.run(c, false)) {
            JSONObject st = Sync.status(c);
            stale(c, sp, st);
            if (Nudge.due(c, st.has("sleepAt") && !st.optBoolean("asleep"))) Nudge.run(c);
        }
        update(c, sp);
        return Result.success();
    }

    /** einmal am Tag melden, wenn Zepp zu lange nichts geliefert hat */
    private static void stale(Context c, SharedPreferences sp, JSONObject st) {
        int max = Conf.num(c, Conf.STALE), h = LocalTime.now().getHour();
        String day = LocalDate.now().toString();
        if (max == 0 || h < 8 || h >= 22 || day.equals(sp.getString("staleDay", ""))) return;
        long last = sp.getLong("pulseAt", 0);
        if (last == 0 || System.currentTimeMillis() - last < (max + 1) * 3600000L) return;
        sp.edit().putString("staleDay", day).apply();
        Notes.show(c, 1, "Zepp liefert gerade nichts", "Letzter Puls " + new SimpleDateFormat("d.M. H", Locale.GERMANY).format(new Date(last)) + " Uhr. Tippen öffnet Zepp, dann gleicht es ab.", Notes.zepp(c));
    }

    /** einmal am Tag nach einer neuen Fassung sehen */
    private static void update(Context c, SharedPreferences sp) {
        if (System.currentTimeMillis() - sp.getLong("updAt", 0) < 20 * 3600000L) return;
        try {
            JSONObject v = Updater.check(c);
            if (v == null) return;
            if (Conf.is(c, Conf.AUTO) && c.getPackageManager().canRequestPackageInstalls()) Updater.install(c, Updater.load(c, v));
            else if (sp.getLong("updTold", 0) != v.getLong("code")) {
                sp.edit().putLong("updTold", v.getLong("code")).apply();
                Notes.show(c, 2, "Update für die Zepp-Brücke", "Tippen und in „Mehr“ laden", new android.content.Intent(c, MainActivity.class));
            }
        } catch (Exception e) {
            // morgen wieder
        }
    }
}

===== Sync.java =====


/** Ein Durchgang: lesen, mit Intervals vergleichen, nur Fehlendes schreiben, zurücklesen. */
final class Sync {

    static final String PREFS = "bridge";
    /** so viele Tage beim ersten Mal; danach reichen die letzten drei */
    private static final int FIRST = 30, NEXT = 3, COMPARE = 14;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Ergebnis steht in den Einstellungen der App („status“), damit auch Läufe im Hintergrund sichtbar sind */
    static boolean run(Context c) {
        return run(c, true);
    }

    static JSONObject status(Context c) {
        try {
            return new JSONObject(prefs(c).getString("status", "{}"));
        } catch (org.json.JSONException e) {
            return new JSONObject();
        }
    }

    /** ohne force bleibt das Netz aus, wenn Health Connect seit dem letzten Mal nichts Neues hat: das spart am meisten Akku */
    static synchronized boolean run(Context c, boolean force) {
        SharedPreferences sp = prefs(c);
        String key = Secret.get(c);
        if (key.isEmpty()) return false;
        boolean ok = false;
        Power power = new Power();
        try {
            // Werte von heute bleiben sichtbar, wenn nur dieser Durchgang scheitert
            JSONObject st = new JSONObject(sp.getString("status", "{}"));
            String day = LocalDate.now().toString();
            if (!day.equals(st.optString("day"))) st = new JSONObject().put("day", day);
            st.remove("error");
            st.put("at", System.currentTimeMillis());
            try {
                work(c, sp, new Intervals(key), st, force);
                ok = true;
            } catch (Intervals.Refused e) {
                st.put("error", e.getMessage());
                // Feld beim nächsten Mal neu prüfen
                sp.edit().remove("field").remove("fieldSteps").remove("print").apply();
            } catch (IOException e) {
                st.put("error", "Keine Verbindung zu Intervals, nächster Versuch später.");
            } catch (Exception e) {
                android.util.Log.w("ZeppBridge", e);
                st.put("error", e instanceof IllegalStateException ? e.getMessage() : "Health Connect ließ sich nicht lesen (" + e.getClass().getSimpleName() + ").");
            }
            SharedPreferences.Editor ed = sp.edit().putString("status", st.toString());
            if (ok) ed.putLong("okAt", System.currentTimeMillis());
            ed.apply();
        } catch (org.json.JSONException ignored) {
        }
        power.done(c);
        return ok;
    }

    private static Double num(JSONObject o, String k) {
        return o == null || o.isNull(k) ? null : (Double) o.optDouble(k);
    }

    private static Map<String, JSONObject> byDay(JSONArray a) {
        Map<String, JSONObject> m = new HashMap<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) m.put(o.optString("id"), o);
        }
        return m;
    }

    private static void work(Context c, SharedPreferences sp, Intervals iv, JSONObject st, boolean force) throws Exception {
        Health h = new Health(c);
        if (!h.available()) throw new IllegalStateException("Diese App braucht Android 14 oder neuer.");
        if (!Health.any(c)) throw new IllegalStateException("Health Connect ist noch nicht freigegeben.");
        LocalDate today = LocalDate.now();
        boolean first = !sp.getBoolean("first", false);
        Map<String, Integer[]> pulse = h.pulse(today.minusDays(first ? FIRST - 1 : NEXT - 1));
        if (!Value.PULSE.on(c)) pulse = Map.of();
        Map<String, Integer[]> steps = h.steps(today.minusDays(NEXT - 1));
        Map<String, EnumMap<Rules.Metric, Double>> days = h.days(today.minusDays(COMPARE - 1));
        if (h.sleepArrived != null) st.put("sleepAt", h.sleepArrived.toEpochMilli());
        if (h.lastPulse != null) {
            st.put("pulseAt", h.lastPulse.toEpochMilli());
            sp.edit().putLong("pulseAt", h.lastPulse.toEpochMilli()).apply();
        }
        JSONObject apps = new JSONObject();
        for (Map.Entry<String, EnumMap<Value, Long>> e : h.apps.entrySet()) {
            JSONObject o = new JSONObject();
            for (Map.Entry<Value, Long> v : e.getValue().entrySet()) o.put(v.getKey().name(), v.getValue());
            apps.put(e.getKey(), o);
        }
        sp.edit().putString("apps", apps.toString()).apply();

        StringBuilder all = new StringBuilder(today.toString()).append(h.asleep).append(days);
        for (Map.Entry<String, Integer[]> e : pulse.entrySet()) all.append(e.getKey()).append(Rules.encode(e.getValue()));
        for (Map.Entry<String, Integer[]> e : steps.entrySet()) all.append(e.getKey()).append(Rules.encodeSteps(e.getValue()));
        String print = Integer.toHexString(all.toString().hashCode()) + all.length();
        boolean fresh = System.currentTimeMillis() - sp.getLong("netAt", 0) < 3 * 3600000L;
        if (!force && fresh && st.has("metrics") && print.equals(sp.getString("print", ""))) {
            st.put("quiet", true);
            return;
        }
        st.remove("quiet");

        String oldest = today.minusDays(first ? FIRST - 1 : COMPARE - 1).toString();
        Map<String, JSONObject> there = byDay(iv.wellness(oldest, today.toString()));
        JSONObject mine = new JSONObject(sp.getString("mine", "{}"));
        Map<String, JSONObject> put = new HashMap<>();

        for (Map.Entry<String, Integer[]> e : pulse.entrySet()) {
            JSONObject o = there.get(e.getKey());
            String old = o == null ? null : o.optString(Rules.PULSE, "");
            String s = Rules.merge(Rules.encode(e.getValue()), old);
            if (!Rules.empty(s) && !s.equals(old)) body(put, e.getKey()).put(Rules.PULSE, s);
        }

        for (Map.Entry<String, Integer[]> e : steps.entrySet()) {
            JSONObject o = there.get(e.getKey());
            String old = o == null ? null : o.optString(Rules.STEPS, "");
            String s = Rules.mergeSteps(Rules.encodeSteps(e.getValue()), old);
            if (!Rules.empty(s) && !s.equals(old)) body(put, e.getKey()).put(Rules.STEPS, s);
        }

        // was Intervals heute schon abgelehnt hat, hält die übrigen Werte nicht auf
        Set<String> refused = new HashSet<>();
        if (today.toString().equals(sp.getString("refusedDay", ""))) refused.addAll(sp.getStringSet("refused", Set.of()));
        JSONObject ms = new JSONObject();
        for (Rules.Metric m : Rules.Metric.values()) {
            List<double[]> pairs = new ArrayList<>();
            for (Map.Entry<String, EnumMap<Rules.Metric, Double>> e : days.entrySet()) {
                Double a = e.getValue().get(m), b = num(there.get(e.getKey()), m.field);
                // selbst Geschriebenes beweist nichts; der laufende Tag kann sich noch ändern
                if (a == null || b == null || b <= 0 || e.getKey().equals(today.toString()) || m.same(b, num(mine, e.getKey() + m.field))) continue;
                pairs.add(new double[] { a, b });
            }
            Rules.Check k = Rules.check(m, pairs);
            for (Map.Entry<String, EnumMap<Rules.Metric, Double>> e : days.entrySet()) {
                Double v = e.getValue().get(m);
                if (h.asleep && m.night && e.getKey().equals(today.toString())) continue;
                if (refused.contains(m.name())) continue;
                if (Rules.write(m, k, v, num(there.get(e.getKey()), m.field), num(mine, e.getKey() + m.field))) body(put, e.getKey()).put(m.field, m.dec == 0 ? (Object) Math.round(v) : (Object) m.round(v));
            }
            EnumMap<Rules.Metric, Double> t = days.get(today.toString());
            JSONObject x = new JSONObject().put("check", k.name()).put("n", pairs.size());
            int seen = 0;
            double diff = 0;
            for (EnumMap<Rules.Metric, Double> v : days.values()) if (v.get(m) != null) seen++;
            for (double[] p : pairs) diff += Math.abs(p[0] - p[1]) / pairs.size();
            if (refused.contains(m.name())) x.put("refused", true);
            x.put("seen", seen).put("diff", diff);
            if (t != null && t.get(m) != null) x.put("hc", t.get(m));
            Double tv = num(there.get(today.toString()), m.field);
            if (tv != null && tv > 0) x.put("iv", tv);
            ms.put(m.name(), x);
        }

        int sent = 0;
        if (!put.isEmpty()) {
            boolean withPulse = false, withSteps = false;
            JSONArray a = new JSONArray();
            for (Map.Entry<String, JSONObject> e : put.entrySet()) {
                withPulse |= e.getValue().has(Rules.PULSE);
                withSteps |= e.getValue().has(Rules.STEPS);
                a.put(e.getValue());
            }
            if (withPulse && !sp.getBoolean("field", false)) {
                iv.ensureField(Rules.PULSE, "Puls", "den Puls");
                sp.edit().putBoolean("field", true).apply();
            }
            if (withSteps && !sp.getBoolean("fieldSteps", false)) {
                iv.ensureField(Rules.STEPS, "Schritte", "die Schritte");
                sp.edit().putBoolean("fieldSteps", true).apply();
            }
            try {
                iv.put(a);
            } catch (Intervals.Refused e) {
                // ein einzelnes Feld kann Intervals stören: Zusatzwerte für heute weglassen, das Wichtige noch einmal senden
                boolean extra = false;
                for (JSONObject b : put.values()) for (Rules.Metric m : Rules.Metric.values()) if (!m.strict && b.has(m.field)) {
                    b.remove(m.field);
                    refused.add(m.name());
                    extra = true;
                }
                if (!extra || e.code == 401 || e.code == 403 || e.code == 429 || e.code >= 500) throw e;
                sp.edit().putString("refusedDay", today.toString()).putStringSet("refused", refused).apply();
                iv.put(a);
            }
            // erst was Intervals wirklich hat, gilt als übertragen
            Map<String, JSONObject> now = byDay(iv.wellness(oldest, today.toString()));
            for (Map.Entry<String, JSONObject> e : put.entrySet()) {
                JSONObject got = now.get(e.getKey()), b = e.getValue();
                if (b.has(Rules.PULSE) && (got == null || !b.getString(Rules.PULSE).equals(got.optString(Rules.PULSE)))) {
                    sp.edit().remove("field").apply();
                    throw new IllegalStateException("Intervals hat den Puls nicht gespeichert.");
                }
                if (b.has(Rules.STEPS) && (got == null || !b.getString(Rules.STEPS).equals(got.optString(Rules.STEPS)))) {
                    sp.edit().remove("fieldSteps").apply();
                    throw new IllegalStateException("Intervals hat die Schritte nicht gespeichert.");
                }
                for (Rules.Metric m : Rules.Metric.values()) if (b.has(m.field)) {
                    if (!m.same(num(got, m.field), num(b, m.field))) {
                        if (m.strict) throw new IllegalStateException("Intervals hat " + m.label + " nicht gespeichert.");
                        refused.add(m.name());
                        sp.edit().putString("refusedDay", today.toString()).putStringSet("refused", refused).apply();
                        continue;
                    }
                    mine.put(e.getKey() + m.field, b.get(m.field));
                    if (e.getKey().equals(today.toString())) ms.getJSONObject(m.name()).put("iv", b.get(m.field)).put("mine", true);
                }
                sent++;
            }
            // alte Einträge weg
            List<String> old = new ArrayList<>();
            for (java.util.Iterator<String> i = mine.keys(); i.hasNext(); ) {
                String k = i.next();
                if (k.substring(0, 10).compareTo(oldest) < 0) old.add(k);
            }
            for (String k : old) mine.remove(k);
        }
        SharedPreferences.Editor ed = sp.edit().putString("mine", mine.toString()).putString("print", print).putLong("netAt", System.currentTimeMillis());
        if (!pulse.isEmpty()) ed.putBoolean("first", true);
        // Protokoll: wann der Schlaf von heute zum ersten Mal da war
        if (h.sleepArrived != null && !today.toString().equals(sp.getString("seenDay", ""))) ed.putString("seenDay", today.toString()).putLong("seenAt", Instant.now().toEpochMilli());
        ed.apply();
        JSONObject day = there.get(today.toString());
        st.put("score", num(day, "sleepScore") != null);
        st.put("asleep", h.asleep).put("metrics", ms).put("sent", sent).put("pulseDays", pulse.size()).put("steps", Rules.sum(steps.get(today.toString())));
    }

    private static JSONObject body(Map<String, JSONObject> m, String d) throws org.json.JSONException {
        JSONObject o = m.get(d);
        if (o == null) m.put(d, o = new JSONObject().put("id", d));
        return o;
    }

    private Sync() {}
}

===== Health.java =====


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

package io.github.fabiangrunau92.zeppbridge;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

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
     * Was Zepp oder Fabian eingetragen haben, bleibt immer stehen.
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

    /**
     * Mitdenken: Ist die Nacht vollständig da, reicht auch morgens der ruhige Takt. Fehlt noch etwas davon,
     * gilt der schnelle auch außerhalb des Morgens, etwa nach dem Schlaf am Tag nach einem Nachtdienst.
     */
    static int adapt(int every, int morning, int day, boolean complete, boolean waiting) {
        if (every == 0) return 0;
        if (waiting) return Math.min(every, morning);
        return complete ? Math.max(every, day == 0 ? 60 : day) : every;
    }

    /** etwas Spielraum, weil Android die Läufe verschiebt */
    static boolean due(int every, long agoMs) {
        return every > 0 && (agoMs < 0 || agoMs >= every * 48000L);
    }

    /** so viele Tage zurück wird gelesen: die üblichen und dazu die Zeit seit dem letzten Abgleich */
    static int span(long agoMs, int usual, int max) {
        return (int) Math.max(usual, Math.min(max, usual + Math.max(0, agoMs) / 86400000L));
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

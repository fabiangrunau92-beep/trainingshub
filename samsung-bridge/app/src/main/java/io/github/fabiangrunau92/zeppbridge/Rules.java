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

    /** Tageswerte, die Intervals sonst selbst von Zepp holt: Feldname, erlaubte Abweichung, sinnvoller Bereich */
    enum Metric {
        SLEEP("sleepSecs", "Schlaf", 15 * 60, 3 * 3600, 16 * 3600),
        RHR("restingHR", "Ruhepuls", 2, 25, 120),
        HRV("hrv", "HRV", 3, 5, 250);

        final String field, label;
        final double tol, min, max;

        Metric(String field, String label, double tol, double min, double max) {
            this.field = field;
            this.label = label;
            this.tol = tol;
            this.min = min;
            this.max = max;
        }

        boolean ok(Double v) {
            return v != null && v >= min && v <= max;
        }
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

    static boolean same(Double a, Double b) {
        return a != null && b != null && Math.abs(a - b) < 0.5;
    }

    /**
     * Schreiben nur in ein leeres Feld oder über einen Wert, den die App selbst geschrieben hat und der sich geändert hat.
     * Was Zepp oder Fabian eingetragen haben, bleibt immer stehen.
     */
    static boolean write(Metric m, Check c, Double hc, Double there, Double mine) {
        if (c != Check.OK || !m.ok(hc)) return false;
        if (there == null || there <= 0) return true;
        return same(there, mine) && !same(there, hc);
    }

    /** von 4 bis 11 Uhr bei jedem Aufruf (etwa alle 15 min), damit die Nacht beim Aufstehen da ist; sonst stündlich */
    static boolean due(int hour, long agoMs) {
        return (hour >= 4 && hour < 11) || agoMs < 0 || agoMs >= 50 * 60000L;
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

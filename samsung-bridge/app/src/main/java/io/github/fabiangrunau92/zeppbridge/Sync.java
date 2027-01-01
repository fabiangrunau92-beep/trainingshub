package io.github.fabiangrunau92.zeppbridge;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Ein Durchgang: lesen, mit Intervals vergleichen, nur Fehlendes schreiben, zurücklesen. */
final class Sync {

    static final String PREFS = "bridge";
    /** so viele Tage beim ersten Mal; danach reichen die letzten drei */
    private static final int FIRST = 30, NEXT = 3, COMPARE = 14;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Ergebnis steht in den Einstellungen der App („status“), damit auch Läufe im Hintergrund sichtbar sind */
    static synchronized boolean run(Context c) {
        SharedPreferences sp = prefs(c);
        String key = Secret.get(c);
        if (key.isEmpty()) return false;
        boolean ok = false;
        try {
            // Werte von heute bleiben sichtbar, wenn nur dieser Durchgang scheitert
            JSONObject st = new JSONObject(sp.getString("status", "{}"));
            String day = LocalDate.now().toString();
            if (!day.equals(st.optString("day"))) st = new JSONObject().put("day", day);
            st.remove("error");
            st.put("at", System.currentTimeMillis());
            try {
                work(c, sp, new Intervals(key), st);
                ok = true;
            } catch (Intervals.Refused e) {
                st.put("error", e.getMessage());
                // Feld beim nächsten Mal neu prüfen
                sp.edit().remove("field").remove("fieldSteps").apply();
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

    private static void work(Context c, SharedPreferences sp, Intervals iv, JSONObject st) throws Exception {
        Health h = new Health(c);
        if (!h.available()) throw new IllegalStateException("Diese App braucht Android 14 oder neuer.");
        if (!Health.any(c)) throw new IllegalStateException("Health Connect ist noch nicht freigegeben.");
        LocalDate today = LocalDate.now();
        boolean first = !sp.getBoolean("first", false);
        Map<String, Integer[]> pulse = h.pulse(today.minusDays(first ? FIRST - 1 : NEXT - 1));
        Map<String, Integer[]> steps = h.steps(today.minusDays(NEXT - 1));
        Map<String, EnumMap<Rules.Metric, Double>> days = h.days(today.minusDays(COMPARE - 1));
        if (h.sleepArrived != null) st.put("sleepAt", h.sleepArrived.toEpochMilli());
        if (h.lastPulse != null) st.put("pulseAt", h.lastPulse.toEpochMilli());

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

        JSONObject ms = new JSONObject();
        for (Rules.Metric m : Rules.Metric.values()) {
            List<double[]> pairs = new ArrayList<>();
            for (Map.Entry<String, EnumMap<Rules.Metric, Double>> e : days.entrySet()) {
                Double a = e.getValue().get(m), b = num(there.get(e.getKey()), m.field);
                // selbst Geschriebenes beweist nichts; der laufende Tag kann sich noch ändern
                if (a == null || b == null || b <= 0 || e.getKey().equals(today.toString()) || Rules.same(b, num(mine, e.getKey() + m.field))) continue;
                pairs.add(new double[] { a, b });
            }
            Rules.Check k = Rules.check(m, pairs);
            for (Map.Entry<String, EnumMap<Rules.Metric, Double>> e : days.entrySet()) {
                Double v = e.getValue().get(m);
                if (h.asleep && e.getKey().equals(today.toString())) continue;
                if (Rules.write(m, k, v, num(there.get(e.getKey()), m.field), num(mine, e.getKey() + m.field))) body(put, e.getKey()).put(m.field, Math.round(v));
            }
            EnumMap<Rules.Metric, Double> t = days.get(today.toString());
            JSONObject x = new JSONObject().put("check", k.name()).put("n", pairs.size());
            int seen = 0;
            double diff = 0;
            for (EnumMap<Rules.Metric, Double> v : days.values()) if (v.get(m) != null) seen++;
            for (double[] p : pairs) diff += Math.abs(p[0] - p[1]) / pairs.size();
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
            iv.put(a);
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
                    if (!Rules.same(num(got, m.field), num(b, m.field))) throw new IllegalStateException("Intervals hat " + m.label + " nicht gespeichert.");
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
        SharedPreferences.Editor ed = sp.edit().putString("mine", mine.toString());
        if (!pulse.isEmpty()) ed.putBoolean("first", true);
        // Protokoll: wann der Schlaf von heute zum ersten Mal da war
        if (h.sleepArrived != null && !today.toString().equals(sp.getString("seenDay", ""))) ed.putString("seenDay", today.toString()).putLong("seenAt", Instant.now().toEpochMilli());
        ed.apply();
        st.put("asleep", h.asleep).put("metrics", ms).put("sent", sent).put("pulseDays", pulse.size()).put("steps", Rules.sum(steps.get(today.toString())));
    }

    private static JSONObject body(Map<String, JSONObject> m, String d) throws org.json.JSONException {
        JSONObject o = m.get(d);
        if (o == null) m.put(d, o = new JSONObject().put("id", d));
        return o;
    }

    private Sync() {}
}

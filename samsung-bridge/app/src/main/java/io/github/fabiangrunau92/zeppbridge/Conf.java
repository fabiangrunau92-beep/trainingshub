package io.github.fabiangrunau92.zeppbridge;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.HashSet;
import java.util.Set;

/** Einstellungen. Jede wird irgendwo gelesen; neue nur mit Wirkung. */
final class Conf {

    static final String MORNING = "every_morning", DAY = "every_day", NIGHT = "every_night", FROM = "from", TO = "to",
        WIFI = "wifi", LOW = "low", STALE = "stale", NUDGE = "nudge", AUTO = "auto_update", SMART = "smart";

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
        return sp(c).getBoolean(k, SMART.equals(k));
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

    /** Abstand jetzt; berücksichtigt, was von der letzten Nacht noch fehlt */
    static int now(Context c, org.json.JSONObject st) {
        int e = every(c, java.time.LocalTime.now().getHour());
        org.json.JSONObject ms = st.optJSONObject("metrics");
        if (!is(c, SMART) || ms == null || !java.time.LocalDate.now().toString().equals(st.optString("day"))) return e;
        boolean all = !st.optBoolean("asleep"), sleep = false;
        for (Rules.Metric m : Rules.Metric.values()) {
            org.json.JSONObject x = ms.optJSONObject(m.name());
            if (!m.strict || x == null || !Value.of(m).on(c)) continue;
            if (m == Rules.Metric.SLEEP) sleep = x.has("iv") || x.has("hc");
            // was nie kommt oder nicht passt, hält den schnellen Takt nicht wach
            if (x.optInt("seen") > 0 && !x.has("iv") && !"DIFF".equals(x.optString("check"))) all = false;
        }
        boolean recent = System.currentTimeMillis() - st.optLong("sleepAt") < 4 * 3600000L;
        return Rules.adapt(e, num(c, MORNING), num(c, DAY), all && sleep, !all && sleep && recent);
    }

    static double runs(Context c) {
        return Rules.runsPerDay(num(c, FROM), num(c, TO), num(c, MORNING), num(c, DAY), num(c, NIGHT));
    }

    private Conf() {}
}

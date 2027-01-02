package io.github.fabiangrunau92.zeppbridge;

import android.content.Context;
import android.net.TrafficStats;
import android.os.BatteryManager;
import android.os.Process;
import android.os.SystemClock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.json.JSONObject;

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

package io.github.fabiangrunau92.zeppbridge;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.text.SimpleDateFormat;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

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
        if (!Rules.due(Conf.now(c, Sync.status(c)), System.currentTimeMillis() - sp.getLong("okAt", 0))) return Result.success();
        // ohne diese Freigabe darf die App nur lesen, solange sie offen ist
        if (Health.has(c, Health.BACKGROUND) && Sync.run(c, false)) {
            JSONObject st = Sync.status(c);
            stale(c, sp, st);
            if (Nudge.due(c, st.has("sleepAt") && !st.optBoolean("asleep"))) {
                if ("login".equals(Nudge.run(c))) Notes.show(c, 4, "Anmeldung bei Intervals abgelaufen", "Tippen und in „Mehr“ neu anmelden", new android.content.Intent(c, MainActivity.class).putExtra("tab", 3));
            }
        } else stuck(c, sp);
        update(c, sp);
        return Result.success();
    }

    /** einmal am Tag melden, wenn die Übertragung selbst klemmt: Schlüssel abgelehnt, Freigabe entzogen, Netz weg */
    private static void stuck(Context c, SharedPreferences sp) {
        int max = Conf.num(c, Conf.STALE), h = LocalTime.now().getHour();
        String day = LocalDate.now().toString();
        long ok = sp.getLong("okAt", 0);
        if (max == 0 || ok == 0 || h < 8 || h >= 22 || day.equals(sp.getString("stuckDay", "")) || System.currentTimeMillis() - ok < max * 3600000L) return;
        sp.edit().putString("stuckDay", day).apply();
        String why = Health.has(c, Health.BACKGROUND) ? Sync.status(c).optString("error", "") : "Das Lesen im Hintergrund ist nicht mehr erlaubt.";
        Notes.show(c, 3, "Die Brücke überträgt gerade nicht", why.isEmpty() ? "Tippen zum Nachsehen" : why, new android.content.Intent(c, MainActivity.class));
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
                Notes.show(c, 2, "Update für die Zepp-Brücke", "Tippen und in „Mehr“ laden", new android.content.Intent(c, MainActivity.class).putExtra("tab", 3));
            }
        } catch (Exception e) {
            // morgen wieder
        }
    }
}

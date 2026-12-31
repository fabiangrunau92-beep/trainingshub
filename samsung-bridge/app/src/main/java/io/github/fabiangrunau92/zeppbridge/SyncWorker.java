package io.github.fabiangrunau92.zeppbridge;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.time.LocalTime;
import java.util.concurrent.TimeUnit;

/** Morgens etwa alle 15 Minuten, sonst etwa stündlich, auch nach einem Neustart des Handys; Android darf den Zeitpunkt verschieben. Kein Wecker-Recht. */
public class SyncWorker extends Worker {

    public SyncWorker(@NonNull Context c, @NonNull WorkerParameters p) {
        super(c, p);
    }

    static void schedule(Context c) {
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("sync", ExistingPeriodicWorkPolicy.UPDATE,
            new PeriodicWorkRequest.Builder(SyncWorker.class, 15, TimeUnit.MINUTES)
                .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build());
    }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        long ago = System.currentTimeMillis() - Sync.prefs(c).getLong("okAt", 0);
        if (!Rules.due(LocalTime.now().getHour(), ago)) return Result.success();
        // ohne diese Freigabe darf die App nur lesen, solange sie offen ist
        if (Health.has(c, Health.BACKGROUND)) Sync.run(c);
        return Result.success();
    }
}

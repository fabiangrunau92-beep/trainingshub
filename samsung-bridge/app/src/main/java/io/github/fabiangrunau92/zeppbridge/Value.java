package io.github.fabiangrunau92.zeppbridge;

import android.content.Context;
import io.github.fabiangrunau92.zeppbridge.Rules.Metric;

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

package io.github.fabiangrunau92.zeppbridge;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.IntConsumer;
import java.util.function.IntFunction;
import org.json.JSONObject;

/** Vier Reiter: Heute (ist alles da?), Werte (was und woher), Takt (wie oft, was kostet es), Mehr (Updates, Intervals, Einrichtung). */
public class MainActivity extends Activity {

    private static final int INK = 0xFFE9EEF8, DIM = 0xFFA9B6CC, CARD = 0xFF141D31, LINE = 0xFF2A3754, BLUE = 0xFF5CC8FF, GREEN = 0xFF5BE0A0, YELLOW = 0xFFFFD166, ROSE = 0xFFFF8FA8;
    private static final String[] TABS = { "Heute", "Werte", "Takt", "Mehr" };

    static volatile boolean visible;

    private LinearLayout col, bar;
    private ScrollView scroll;
    private boolean busy, setup;
    private int tab;
    /** was gerade im Hintergrund läuft (Update, Website), leer = nichts */
    private String job = "";

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        tab = b != null ? b.getInt("tab") : getIntent().getIntExtra("tab", 0);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(getColor(R.color.bg));
        scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        FrameLayout f = new FrameLayout(this);
        col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int w = Math.min(getResources().getDisplayMetrics().widthPixels, dp(600));
        f.addView(col, new FrameLayout.LayoutParams(w, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL));
        scroll.addView(f);
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        bar = new LinearLayout(this);
        bar.setBackgroundColor(CARD);
        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(root);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            // oben am Rahmen, nicht im Inhalt: sonst scrollt er unter die Uhrzeit
            root.setPadding(0, in.getSystemWindowInsetTop(), 0, 0);
            col.setPadding(dp(16), dp(20), dp(16), dp(24));
            bar.setPadding(0, 0, 0, in.getSystemWindowInsetBottom());
            return in;
        });
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        b.putInt("tab", tab);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        tab = i.getIntExtra("tab", tab);
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        draw();
        if (ready()) {
            SyncWorker.schedule(this);
            // zurück aus einer Freigabe oder nach kurzem Wechsel nicht jedes Mal neu übertragen
            if (System.currentTimeMillis() - Sync.prefs(this).getLong("okAt", 0) > 60000L) sync();
        }
    }

    @Override
    protected void onPause() {
        visible = false;
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        if (tab > 0) go(0);
        else super.onBackPressed();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        // erst die Werte, dann getrennt das Lesen im Hintergrund: so verlangt es Android
        if (code == 1 && Health.any(this) && !Health.has(this, Health.BACKGROUND)) requestPermissions(new String[] { Health.BACKGROUND }, 2);
        draw();
        if (code != 3 && ready()) sync();
    }

    private String key() {
        return Secret.get(this);
    }

    private boolean ready() {
        return Build.VERSION.SDK_INT >= 34 && !key().isEmpty() && Health.any(this);
    }

    private void go(int t) {
        tab = t;
        setup = false;
        draw();
        scroll.scrollTo(0, 0);
    }

    private void sync() {
        if (busy) return;
        busy = true;
        draw();
        work(() -> Sync.run(getApplicationContext()), () -> busy = false);
    }

    private interface Job {
        void run() throws Exception;
    }

    /** im Hintergrund arbeiten, danach neu zeichnen; Fehler als kurzer Satz */
    private void work(Job j, Runnable end) {
        new Thread(() -> {
            String bad = null;
            try {
                j.run();
            } catch (IllegalStateException e) {
                bad = e.getMessage();
            } catch (Exception e) {
                bad = "Hat nicht geklappt (" + e.getClass().getSimpleName() + ").";
            }
            String say = bad;
            runOnUiThread(() -> {
                end.run();
                if (isDestroyed()) return;
                if (say != null) Toast.makeText(this, say, Toast.LENGTH_LONG).show();
                draw();
            });
        }).start();
    }

    // ---------- Aufbau ----------

    private void draw() {
        // nicht neu zeichnen, während der Schlüssel getippt wird
        View foc = getCurrentFocus();
        if (foc instanceof EditText && ((EditText) foc).length() > 0) return;
        col.removeAllViews();
        bar.removeAllViews();
        if (Build.VERSION.SDK_INT < 34) {
            title("Zepp-Brücke", null);
            text(card(), "Diese App braucht Android 14 oder neuer.", 16, ROSE, true);
            return;
        }
        if (!ready()) {
            bar.setVisibility(View.GONE);
            title("Zepp-Brücke", "Bringt die Werte deiner Uhr und anderer Apps aus Health Connect nach Intervals. Zwei Schritte fehlen mindestens noch.");
            steps(true);
            return;
        }
        bar.setVisibility(View.VISIBLE);
        for (int i = 0; i < TABS.length; i++) {
            int n = i;
            TextView t = new TextView(this);
            t.setText(TABS[i]);
            t.setTextSize(15);
            t.setGravity(Gravity.CENTER);
            t.setTextColor(i == tab ? BLUE : DIM);
            t.setTypeface(i == tab ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
            t.setMinHeight(dp(56));
            t.setSelected(i == tab);
            LinearLayout cell = new LinearLayout(this);
            cell.setOrientation(LinearLayout.VERTICAL);
            View mark = new View(this);
            mark.setBackgroundColor(i == tab ? BLUE : Color.TRANSPARENT);
            cell.addView(mark, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));
            cell.addView(t, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            tap(cell, v -> go(n));
            bar.addView(cell, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        }
        switch (tab) {
            case 1 -> values();
            case 2 -> pace();
            case 3 -> more();
            default -> today();
        }
    }

    // ---------- Heute ----------

    private void today() {
        SharedPreferences sp = Sync.prefs(this);
        JSONObject st = Sync.status(this);
        String err = st.optString("error", "");
        long ok = sp.getLong("okAt", 0), pulse = sp.getLong("pulseAt", 0);
        boolean fresh = java.time.LocalDate.now().toString().equals(st.optString("day"));
        JSONObject ms = fresh ? st.optJSONObject("metrics") : null;
        boolean night = ms != null && here(ms, Rules.Metric.SLEEP);
        long quiet = System.currentTimeMillis() - pulse;
        // der Pulswert steht für den Beginn seiner Stunde, deshalb eine Stunde Zugabe
        boolean zeppLate = pulse > 0 && quiet > 4 * 3600000L;

        title("Heute", null);
        LinearLayout c = card();
        String head, sub;
        int color;
        String btn = "Jetzt übertragen";
        Runnable act = this::sync;
        if (busy) {
            head = "Überträgt gerade";
            sub = "Health Connect lesen, mit Intervals abgleichen.";
            color = BLUE;
        } else if (!err.isEmpty()) {
            head = "Nicht übertragen";
            sub = err;
            color = ROSE;
            btn = "Noch einmal versuchen";
            if (err.contains("API-Schlüssel")) {
                btn = "Zur Einrichtung";
                act = () -> {
                    go(3);
                    setup = true;
                    draw();
                };
            }
        } else if (!Health.has(this, Health.BACKGROUND)) {
            head = "Läuft nur, wenn du sie öffnest";
            sub = "Das Lesen im Hintergrund ist noch nicht erlaubt.";
            color = YELLOW;
            btn = "Erlauben";
            act = () -> requestPermissions(new String[] { Health.BACKGROUND }, 2);
        } else if (zeppLate) {
            head = "Zepp liefert gerade nichts";
            sub = "Der letzte Puls ist von " + when(pulse) + ". Meist reicht es, Zepp kurz zu öffnen.";
            color = YELLOW;
            btn = "Zepp öffnen";
            act = () -> open(Notes.zepp(this));
        } else if (st.optBoolean("asleep")) {
            head = "Wartet auf das Ende der Nacht";
            sub = "Schlaf ist da, könnte aber noch ein Zwischenstand sein.";
            color = BLUE;
        } else if (!night) {
            head = ok == 0 ? "Noch nicht übertragen" : "Puls ist da, Schlaf noch nicht";
            sub = ok == 0 ? "Der erste Lauf kann eine Minute dauern." : "Die Brücke sieht von selbst wieder nach.";
            color = YELLOW;
        } else if (!missing(ms).isEmpty()) {
            head = "Schlaf ist da, " + missing(ms) + " noch nicht";
            sub = "Zepp hat das noch nicht an Health Connect gegeben. Die Brücke sieht von selbst wieder nach.";
            color = YELLOW;
        } else {
            head = "Die Nacht ist angekommen";
            sub = "Schlaf von heute steht in Intervals.";
            color = GREEN;
        }
        text(c, head, 22, color, true);
        text(c, sub, 15, INK, false);
        chain(c, pulse, ok, night, !err.isEmpty(), zeppLate);
        Runnable a = act;
        Button b = button(c, btn, v -> a.run());
        b.setEnabled(!busy);
        b.setAlpha(busy ? .5f : 1);

        if (ms != null) {
            LinearLayout l = section("Was steht in Intervals?", "Grün: steht in Intervals. „Von hier“ heißt, die Brücke hat den Wert gesendet.\n\nSchlaf, Ruhepuls und HRV holt Intervals auch selbst bei Zepp. Die Brücke füllt dort nur Lücken und nur, wenn beide Reihen an mindestens drei Tagen zusammenpassen. Was Zepp oder du eingetragen hast, bleibt stehen.\n\nPuls und Schritte je Stunde liegen in eigenen Feldern, die Fitness Hub liest.");
            if (Value.PULSE.on(this)) line(l, "Puls je Stunde", st.has("pulseAt") ? "bis " + clock(st.optLong("pulseAt")) : "noch keiner", st.has("pulseAt") ? GREEN : YELLOW, v -> go(1));
            if (Value.STEPS.on(this)) {
                int n = st.optInt("steps");
                line(l, "Schritte", n > 0 ? String.format(Locale.GERMANY, "%,d", n) : "noch keine", n > 0 ? GREEN : YELLOW, v -> go(1));
            }
            for (Rules.Metric m : Rules.Metric.values()) {
                JSONObject x = ms.optJSONObject(m.name());
                if (x == null || !Value.of(m).on(this)) continue;
                // Zusatzwerte erst zeigen, wenn eine App sie liefert
                if (!m.strict && x.optInt("seen") == 0 && !x.has("iv")) continue;
                boolean iv = x.has("iv");
                line(l, m.label, iv ? fmt(m, x.optDouble("iv")) : shortly(x, m, st.optBoolean("asleep")), iv ? GREEN : YELLOW, v -> info(m.label, explain(m, x, st.optBoolean("asleep"))));
            }
        }
        mornings(sp);
    }

    private static boolean here(JSONObject ms, Rules.Metric m) {
        JSONObject x = ms.optJSONObject(m.name());
        return x != null && x.has("iv");
    }

    /** Nachtwerte, die Zepp sonst liefert und die heute noch fehlen */
    private String missing(JSONObject ms) {
        StringBuilder s = new StringBuilder();
        for (Rules.Metric m : new Rules.Metric[] { Rules.Metric.RHR, Rules.Metric.HRV }) {
            JSONObject x = ms.optJSONObject(m.name());
            if (x != null && Value.of(m).on(this) && x.optInt("seen") > 0 && !x.has("iv") && !x.has("hc")) s.append(s.length() == 0 ? "" : " und ").append(m.label);
        }
        return s.toString();
    }

    /** der Weg der Werte: drei Stationen mit ihrem letzten Lebenszeichen */
    private void chain(LinearLayout c, long pulse, long ok, boolean night, boolean err, boolean late) {
        LinearLayout r = new LinearLayout(this);
        station(r, "Zepp", pulse > 0 ? "Puls " + clock(pulse) : "noch nichts", pulse == 0 || late ? YELLOW : GREEN, 0);
        station(r, "Brücke", ok > 0 ? clock(ok) : "noch nie", err ? ROSE : ok > 0 ? GREEN : YELLOW, 1);
        station(r, "Intervals", night ? "Nacht da" : "Nacht fehlt", night ? GREEN : YELLOW, 2);
        c.addView(r, wide(16));
    }

    private void station(LinearLayout r, String name, String sub, int color, int at) {
        LinearLayout s = new LinearLayout(this);
        s.setOrientation(LinearLayout.VERTICAL);
        LinearLayout p = new LinearLayout(this);
        p.setGravity(Gravity.CENTER_VERTICAL);
        for (int i = 0; i < 3; i++) {
            View v = new View(this);
            boolean dot = i == 1;
            v.setBackgroundColor(dot ? color : (at == 0 && i == 0) || (at == 2 && i == 2) ? Color.TRANSPARENT : LINE);
            p.addView(v, dot ? new LinearLayout.LayoutParams(dp(14), dp(14)) : new LinearLayout.LayoutParams(0, dp(2), 1));
        }
        s.addView(p, wide(0));
        for (TextView t : new TextView[] { text(s, name, 14, INK, true), text(s, sub, 13, DIM, false) }) t.setGravity(Gravity.CENTER);
        r.addView(s, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
    }

    private String shortly(JSONObject x, Rules.Metric m, boolean asleep) {
        return x.optBoolean("refused") ? "nicht angenommen"
            : !x.has("hc") ? "heute noch keiner"
            : asleep && m.night ? "wartet"
            : m.strict && "WAIT".equals(x.optString("check")) ? "vergleicht, " + x.optInt("n") + " von " + Rules.NEED
            : "DIFF".equals(x.optString("check")) ? "passt nicht zu Zepp"
            : "wird gesendet";
    }

    private String explain(Rules.Metric m, JSONObject x, boolean asleep) {
        String hc = x.has("hc") ? "In Health Connect steht heute " + fmt(m, x.optDouble("hc")) + "." : x.optInt("seen") == 0 ? "In Health Connect steht kein Wert der letzten zwei Wochen." : "In Health Connect steht heute noch kein Wert.";
        String iv = x.has("iv") ? "In Intervals steht " + fmt(m, x.optDouble("iv")) + (x.optBoolean("mine") ? ", zuletzt von hier gesendet." : ".") : "In Intervals steht heute noch nichts.";
        String k = x.optString("check"), cmp = x.optInt("n") == 0 ? "" : "\n\nVergleich an " + x.optInt("n") + (x.optInt("n") == 1 ? " Tag" : " Tagen") + ": im Schnitt " + (m == Rules.Metric.SLEEP ? Math.round(x.optDouble("diff") / 60) + " min" : num(x.optDouble("diff"), Math.max(1, m.dec))) + " Abstand. " + ("OK".equals(k) ? "Das passt, Lücken werden gefüllt." : "DIFF".equals(k) ? "Das passt nicht zusammen, deshalb wird nichts gesendet." : "Ab drei Tagen entscheidet die Brücke.");
        String why = x.optBoolean("refused") ? "\n\nIntervals hat den Wert heute nicht angenommen. Morgen folgt der nächste Versuch." : asleep && m.night && !x.has("iv") ? "\n\nGesendet wird erst, wenn die Nacht sicher vorbei ist." : "";
        return hc + "\n" + iv + cmp + why;
    }

    private static String num(double v, int dec) {
        return String.format(Locale.GERMANY, "%." + dec + "f", v);
    }

    private static String fmt(Rules.Metric m, double v) {
        if (m == Rules.Metric.SLEEP) return (int) (v / 3600) + ":" + String.format(Locale.GERMANY, "%02d", (int) (v % 3600 / 60)) + " h";
        String unit = switch (m) {
            case HRV -> " ms";
            case WEIGHT -> " kg";
            case BODY_FAT, SPO2 -> " %";
            case WATER -> " l";
            case KCAL -> " kcal";
            case CARBS, PROTEIN, FAT -> " g";
            case GLUCOSE -> " mmol/l";
            case SYS, DIA -> " mmHg";
            case RHR, SLEEP_HR, RESP -> " /min";
            default -> "";
        };
        return num(v, m.dec) + unit;
    }

    /** wann Schlaf und HRV an den letzten Morgen in Intervals standen */
    private void mornings(SharedPreferences sp) {
        JSONObject log;
        try {
            log = new JSONObject(sp.getString("arrived", "{}"));
        } catch (org.json.JSONException e) {
            return;
        }
        if (log.length() == 0) return;
        LinearLayout l = section("Wann war die Nacht da?", "Uhrzeit, zu der die Brücke Schlaf und HRV zum ersten Mal in Intervals gesehen hat. So siehst du, ob ein anderer Takt etwas bringt.\n\nZepp gibt die HRV oft später weiter als den Schlaf. Schneller als Zepp kann die Brücke nicht sein.");
        for (int i = 0; i < 7; i++) {
            java.time.LocalDate d = java.time.LocalDate.now().minusDays(i);
            JSONObject t = log.optJSONObject(d.toString());
            if (t == null) continue;
            text(l, i == 0 ? "Heute" : i == 1 ? "Gestern" : d.format(java.time.format.DateTimeFormatter.ofPattern("EEEE, d.M.", Locale.GERMANY)), 14, DIM, false).setPadding(0, dp(8), 0, 0);
            for (Rules.Metric m : new Rules.Metric[] { Rules.Metric.SLEEP, Rules.Metric.HRV })
                line(l, m.label, t.has(m.name()) ? clock(t.optLong(m.name())) : "nicht gesehen", t.has(m.name()) ? INK : YELLOW, null);
        }
    }

    // ---------- Werte ----------

    private void values() {
        title("Werte", null);
        JSONObject apps = apps();
        List<String> miss = new ArrayList<>();
        for (Value v : Value.values()) if (!Health.has(this, v.permission) && !miss.contains(v.permission)) miss.add(v.permission);
        if (!miss.isEmpty()) {
            LinearLayout c = card();
            text(c, "Mehr Werte freigeben", 17, INK, true);
            text(c, miss.size() + (miss.size() == 1 ? " Freigabe fehlt" : " Freigaben fehlen") + " noch. Die Brücke liest nur, sie schreibt nie in Health Connect.", 15, DIM, false);
            button(c, "Alle freigeben", v -> requestPermissions(miss.toArray(new String[0]), 1));
        }
        LinearLayout l = section("Was wird übertragen?", "Antippen wählt die Quelle. Je Wert zählt immer genau eine App, damit sich zwei Messungen nicht vermischen.\n\n„Automatisch“ nimmt bei Werten der Uhr Zepp, sonst die App, die an den meisten Tagen liefert.");
        for (Value v : Value.values()) value(l, v, apps);

        Button again = button(l, "Letzte 30 Tage nachtragen", v -> {
            Sync.prefs(this).edit().remove("first").apply();
            sync();
        });
        again.setEnabled(!busy);

        LinearLayout a = section("Welche Apps liefern?", "Jede App, die in Health Connect schreibt, kann Quelle sein. Dafür muss sie dort die Erlaubnis zum Schreiben haben. Gezeigt werden Apps mit Werten aus den letzten zwei Wochen.\n\nEine App, die nicht in Health Connect schreibt, kann die Brücke nicht lesen.");
        List<String> pk = new ArrayList<>();
        apps.keys().forEachRemaining(pk::add);
        if (pk.isEmpty()) text(a, "Noch keine Werte gefunden.", 15, DIM, false);
        for (String p : pk) {
            JSONObject o = apps.optJSONObject(p);
            if (o == null) continue;
            StringBuilder s = new StringBuilder();
            long at = 0;
            for (Value v : Value.values()) if (o.has(v.name())) {
                s.append(s.length() == 0 ? "" : ", ").append(v.label);
                at = Math.max(at, o.optLong(v.name()));
            }
            text(a, app(p), 16, INK, true).setPadding(0, dp(10), 0, 0);
            text(a, s + "\nzuletzt " + when(at), 14, DIM, false);
        }
        button(a, "Health Connect öffnen", v -> open(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")));
    }

    private JSONObject apps() {
        try {
            return new JSONObject(Sync.prefs(this).getString("apps", "{}"));
        } catch (org.json.JSONException e) {
            return new JSONObject();
        }
    }

    private void value(LinearLayout l, Value v, JSONObject apps) {
        boolean may = Health.has(this, v.permission);
        Map<String, Long> from = new TreeMap<>();
        for (Iterator<String> i = apps.keys(); i.hasNext(); ) {
            String p = i.next();
            // der Puls im Schlaf kommt aus dem Puls
            long at = apps.optJSONObject(p) == null ? 0 : apps.optJSONObject(p).optLong((v == Value.SLEEP_HR ? Value.PULSE : v).name());
            if (at > 0) from.put(p, at);
        }
        String src = Conf.source(this, v);
        String sub = !may ? "nicht freigegeben" : Conf.off(this, v) ? "aus" : v == Value.SLEEP_HR ? "aus dem Puls der Nacht gerechnet"
            : !src.isEmpty() ? app(src) + (from.containsKey(src) ? ", " + when(from.get(src)) : ", liefert nichts")
            : from.isEmpty() ? "liefert noch keine App" : v.watch && from.containsKey(Health.ZEPP) ? "Zepp, " + when(from.get(Health.ZEPP))
            : v == Value.STEPS ? "Zepp liefert noch nichts" : "automatisch, " + from.size() + (from.size() == 1 ? " App" : " Apps");
        LinearLayout r = new LinearLayout(this);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(dp(60));
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        text(t, v.label, 16, INK, false);
        text(t, sub, 14, DIM, false);
        r.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        r.addView(toggle(v.label, may && !Conf.off(this, v), on -> {
            if (!may) requestPermissions(new String[] { v.permission }, 1);
            else {
                Conf.off(this, v, !on);
                Sync.prefs(this).edit().remove("print").apply();
                draw();
            }
        }));
        if (may && v != Value.SLEEP_HR) tap(r, x -> {
            List<String> pk = new ArrayList<>(from.keySet());
            if (!src.isEmpty() && !pk.contains(src)) pk.add(src);
            pk.add(0, "");
            choose(v.label + ": Quelle", pk.size(), pk.indexOf(src), i -> i == 0 ? "Automatisch" : app(pk.get(i)) + (from.containsKey(pk.get(i)) ? "\nzuletzt " + when(from.get(pk.get(i))) : "\nliefert gerade nichts"), i -> {
                Conf.source(this, v, pk.get(i));
                Sync.prefs(this).edit().remove("print").apply();
                sync();
            });
        });
        l.addView(r, wide(4));
    }

    private String app(String pkg) {
        try {
            return getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg.equals(Health.ZEPP) ? "Zepp" : pkg.equals("android") ? "Dieses Handy" : pkg;
        }
    }

    // ---------- Takt ----------

    /** morgens, tagsüber, nachts in Minuten */
    private static final int[][] PRESET = { { 30, 180, 0 }, { 15, 60, 0 }, { 15, 15, 60 } };
    private static final String[] NAME = { "Sparsam", "Ausgewogen", "Schnell" };

    private void pace() {
        title("Takt", null);
        int mo = Conf.num(this, Conf.MORNING), da = Conf.num(this, Conf.DAY), ni = Conf.num(this, Conf.NIGHT), from = Conf.num(this, Conf.FROM), to = Conf.num(this, Conf.TO);
        LinearLayout c = section("Wie oft nachsehen?", "Die Prozentzahl ist geschätzt: Zahl der Läufe × gemessene Dauer eines Laufs plus 6 Sekunden Funk, mit angenommenen 250 mA Mehrverbrauch. Android verrät Apps ihren echten Verbrauch nicht.\n\nAndroid darf jeden Lauf verschieben, besonders wenn das Handy lange still liegt. Kürzer als 15 Minuten geht ohne Dauerbetrieb nicht.\n\nHat Health Connect nichts Neues, bleibt das Netz aus. Öfter nachsehen kostet dann kaum etwas.");
        text(c, "Rechts: geschätzter Akku am Tag", 15, DIM, false);
        for (int i = 0; i < 3; i++) {
            int[] p = PRESET[i];
            boolean on = mo == p[0] && da == p[1] && ni == p[2];
            LinearLayout r = new LinearLayout(this);
            r.setOrientation(LinearLayout.VERTICAL);
            r.setPadding(dp(14), dp(12), dp(14), dp(12));
            LinearLayout h = new LinearLayout(this);
            half(h, NAME[i], 17, on ? BLUE : INK, true, Gravity.START);
            half(h, percent(Power.percent(this, Rules.runsPerDay(from, to, p[0], p[1], p[2]))), 16, on ? BLUE : INK, true, Gravity.END);
            r.addView(h, wide(0));
            text(r, "morgens " + every(p[0]) + ", tagsüber " + every(p[1]) + ", nachts " + every(p[2]), 14, DIM, false);
            tap(r, v -> {
                Conf.num(this, Conf.MORNING, p[0]);
                Conf.num(this, Conf.DAY, p[1]);
                Conf.num(this, Conf.NIGHT, p[2]);
                changed();
            });
            r.setBackground(ripple(0, on ? BLUE : LINE));
            r.setSelected(on);
            c.addView(r, wide(10));
        }

        LinearLayout e = section("Selbst einstellen", "„Morgens“ ist das Fenster, in dem die Nacht ankommen soll. „Nachts“ geht von 22 Uhr bis zum Beginn dieses Fensters.\n\n„Mitdenken“: Sind Schlaf, Ruhepuls und HRV da, reicht auch morgens der ruhige Takt. Fehlt nach dem Schlaf noch etwas, sieht die Brücke bis zu vier Stunden lang im Morgentakt nach, auch mittags nach einem Nachtdienst. Die Prozente oben rechnen ohne Mitdenken.");
        every(e, "Morgens", Conf.MORNING, new int[] { 15, 30, 60 }, x -> Rules.runsPerDay(from, to, x, da, ni));
        every(e, "Tagsüber", Conf.DAY, new int[] { 15, 30, 60, 120, 180, 0 }, x -> Rules.runsPerDay(from, to, mo, x, ni));
        every(e, "Nachts", Conf.NIGHT, new int[] { 30, 60, 120, 0 }, x -> Rules.runsPerDay(from, to, mo, da, x));
        sw(e, "Mitdenken", "Schnell, bis die Nacht vollständig da ist, danach ruhig", Conf.SMART);
        line(e, "Morgens ab", from + " Uhr", BLUE, v -> choose("Morgens ab", 8, from - 1, i -> i + 1 + " Uhr", i -> {
            Conf.num(this, Conf.FROM, i + 1);
            changed();
        }));
        line(e, "Morgens bis", to + " Uhr", BLUE, v -> choose("Morgens bis", 8, to - 9, i -> i + 9 + " Uhr", i -> {
            Conf.num(this, Conf.TO, i + 9);
            changed();
        }));

        LinearLayout s = section("Wann lieber nicht?", "Mit „Nur im WLAN“ kommen die Werte erst an, wenn das Handy im WLAN ist.\n\n„Bei schwachem Akku“ hält an, sobald Android den Akku als niedrig meldet.");
        sw(s, "Nur im WLAN", "Mobilfunk bleibt unberührt", Conf.WIFI);
        sw(s, "Pause bei schwachem Akku", "Weiter, sobald geladen wird", Conf.LOW);

        JSONObject t = Power.today(this);
        LinearLayout u = section("Was hat es heute gekostet?", "Läufe, Dauer und Daten sind gemessen, nur die Prozente sind geschätzt. Den Wert, den Android selbst misst, findest du in der App-Info unter „Akku“.");
        int n = t.optInt("runs");
        line(u, "Läufe", String.valueOf(n), INK, null);
        line(u, "Zusammen", Math.round(t.optLong("ms") / 1000.0) + " s", INK, null);
        line(u, "Daten", num(t.optLong("bytes") / 1e6, 2) + " MB", INK, null);
        line(u, "Akku, geschätzt", percent(Rules.mah(1, 0) * n / Power.capacity(this) * 100 + t.optLong("ms") / 3600000.0 * Rules.MA / Power.capacity(this) * 100), INK, null);
        button(u, "Akku-Seite von Android", v -> open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
    }

    private void every(LinearLayout l, String name, String k, int[] opt, java.util.function.IntToDoubleFunction runs) {
        int now = Conf.num(this, k), at = -1;
        for (int i = 0; i < opt.length; i++) if (opt[i] == now) at = i;
        int cur = at;
        line(l, name, every(now), BLUE, v -> choose(name, opt.length, cur, i -> up(every(opt[i])) + "\ninsgesamt " + pct(runs.applyAsDouble(opt[i])), i -> {
            Conf.num(this, k, opt[i]);
            changed();
        }));
    }

    private void changed() {
        SyncWorker.schedule(this);
        draw();
    }

    private static String every(int min) {
        return min == 0 ? "Pause" : min < 60 ? "alle " + min + " min" : min == 60 ? "jede Stunde" : "alle " + min / 60 + " h";
    }

    private static String up(String s) {
        return s.substring(0, 1).toUpperCase(Locale.GERMANY) + s.substring(1);
    }

    private String pct(double runs) {
        return percent(Power.percent(this, runs)) + " am Tag";
    }

    private static String percent(double p) {
        return p < 0.1 ? "unter 0,1 %" : "etwa " + num(p, 1) + " %";
    }

    // ---------- Mehr ----------

    private void more() {
        title("Mehr", null);
        // Offenes und Aufgeklapptes zuerst
        if (open() > 0 || setup) setup();
        SharedPreferences sp = Sync.prefs(this);

        LinearLayout u = section("Updates", "Geladen wird von der GitHub-Seite des Projekts. Die App prüft Prüfsumme, Paket und Nummer, Android prüft die Signatur. Beim ersten Mal fragt Android, ob die Brücke Apps installieren darf.");
        JSONObject up = Updater.found(this);
        String own;
        try {
            own = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            own = "";
        }
        if (up != null) {
            text(u, "Fassung 1.0." + up.optLong("code") + " ist da", 17, GREEN, true);
            if (!up.optString("notes").isEmpty()) text(u, up.optString("notes"), 15, INK, false);
        }
        long seen = sp.getLong("updAt", 0);
        text(u, "Installiert ist " + own + (up == null && seen > 0 ? ". Das war am " + day(seen) + " um " + clock(seen) + " die neueste." : "."), 15, DIM, false);
        String say = sp.getString("updSay", "");
        if (!say.isEmpty()) text(u, say, 15, YELLOW, false);
        boolean may = getPackageManager().canRequestPackageInstalls();
        String uj = job.startsWith("upd") ? job.substring(3) : null;
        Button b = button(u, uj != null ? uj : up == null ? "Nach Update suchen" : !may ? "Installieren erlauben" : "Laden und installieren", v -> {
            if (up == null) start("updSucht …", () -> Updater.check(getApplicationContext()));
            else if (!may) open(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            else start("updLädt …", () -> Updater.install(getApplicationContext(), Updater.load(getApplicationContext(), up)));
        });
        b.setEnabled(job.isEmpty());
        sw(u, "Updates selbst laden", "Einmal am Tag. Android kann trotzdem nachfragen.", Conf.AUTO);

        LinearLayout n = section("Intervals anstoßen", "Intervals holt Schlafpunkte, HRV und Schritte bei Zepp, wenn jemand die Website besucht. So beschreiben es Nutzer im Forum von Intervals.\n\nIst der Schalter an, ruft die Brücke die Seite mit deiner Anmeldung unsichtbar auf: morgens, sobald die Nacht da ist, und abends ab 20 Uhr. Ob das bei dir früher Werte bringt, zeigt erst der Versuch.\n\nE-Mail und Passwort gibst du auf der echten Seite ein, die App liest sie nicht. Die Anmeldung mit Google klappt in solchen Fenstern meist nicht.");
        text(n, "Versuch: holt auch das, was Intervals selbst bei Zepp abfragt.", 15, DIM, false);
        sw(n, "Zweimal am Tag besuchen", percent(Rules.mah(2, Nudge.SECONDS) / Power.capacity(this) * 100) + " Akku am Tag", Conf.NUDGE);
        if (Conf.is(this, Conf.NUDGE)) {
            String r = sp.getString("nudge", "");
            if (!r.isEmpty()) line(n, "Letzter Besuch", "ok".equals(r) ? when(sp.getLong("nudgeAt", 0)) : "login".equals(r) ? "Anmeldung fehlt" : "keine Verbindung", "ok".equals(r) ? GREEN : YELLOW, null);
            button(n, "Bei Intervals anmelden", v -> startActivity(new Intent(this, LoginActivity.class)));
            Button t = button(n, job.startsWith("web") ? "Besucht die Seite …" : "Jetzt besuchen", v -> start("web", () -> {
                Nudge.run(getApplicationContext());
                Sync.run(getApplicationContext());
            }));
            t.setEnabled(job.isEmpty());
        }

        LinearLayout w = section("Hinweise", "Je Ursache höchstens eine Mitteilung am Tag und nur zwischen 8 und 22 Uhr. Dieselbe Zeit gilt, wenn die Brücke selbst nicht mehr übertragen kann, zum Beispiel weil eine Freigabe fehlt.");
        int stale = Conf.num(this, Conf.STALE);
        int[] opt = { 3, 6, 12, 24, 0 };
        line(w, "Melden, wenn Zepp nichts liefert", stale == 0 ? "aus" : "nach " + stale + " h", BLUE, v -> {
            int at = 0;
            for (int i = 0; i < opt.length; i++) if (opt[i] == stale) at = i;
            choose("Melden, wenn Zepp nichts liefert", opt.length, at, i -> opt[i] == 0 ? "Nie" : "Nach " + opt[i] + " Stunden ohne Puls", i -> {
                Conf.num(this, Conf.STALE, opt[i]);
                draw();
            });
        });
        if (!notify(this)) button(w, "Mitteilungen erlauben", v -> requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 3));

        if (open() == 0 && !setup) setup();
    }

    private void setup() {
        int open = open();
        LinearLayout s = section("Einrichtung", null);
        text(s, open == 0 ? "Alles erledigt." : open == 1 ? "Ein Schritt ist noch offen." : open + " Schritte sind noch offen.", 15, open == 0 ? GREEN : YELLOW, false);
        if (open > 0 || setup) steps(setup);
        if (!setup) button(s, "Alle Schritte zeigen", v -> {
            setup = true;
            draw();
        });
    }

    private void start(String name, Job j) {
        if (!job.isEmpty()) return;
        job = name;
        Sync.prefs(this).edit().remove("updSay").apply();
        draw();
        work(j, () -> job = "");
    }

    static boolean notify(android.content.Context c) {
        return c.getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
    }

    // ---------- Einrichtung ----------

    private boolean core() {
        for (String p : Health.READ) if (!Health.has(this, p)) return false;
        return true;
    }

    private boolean battery() {
        return getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
    }

    private int open() {
        return (key().isEmpty() ? 1 : 0) + (core() ? 0 : 1) + (Health.has(this, Health.BACKGROUND) ? 0 : 1) + (battery() ? 0 : 1) + (getPackageManager().isAutoRevokeWhitelisted() ? 0 : 1);
    }

    /** alle zeigen oder nur die offenen */
    private void steps(boolean all) {
        if (all || key().isEmpty()) stepKey();
        if (all || !core()) stepHealth();
        if (all || !Health.has(this, Health.BACKGROUND)) simple("3", "Lesen im Hintergrund erlauben", Health.has(this, Health.BACKGROUND), "Ohne diese Freigabe überträgt die App nur, wenn du sie öffnest.", "Erlauben", () -> requestPermissions(new String[] { Health.BACKGROUND }, 2));
        if (all || !battery()) simple("4", "Akku nicht einschränken", battery(), "Sonst kann Samsung die App schlafen legen.", "Erlauben", () -> open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))));
        boolean kept = getPackageManager().isAutoRevokeWhitelisted();
        if (all || !kept) simple("5", "Pausieren bei Nichtnutzung ausschalten", kept, "Android entzieht lange ungeöffneten Apps sonst die Freigaben. Auf der nächsten Seite den Schalter ganz unten ausschalten.", "App-Info öffnen", () -> open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
    }

    private void simple(String n, String title, boolean done, String why, String btn, Runnable go) {
        LinearLayout c = step(n, title, done);
        if (done) return;
        text(c, why, 15, DIM, false);
        button(c, btn, v -> go.run());
    }

    private void stepKey() {
        LinearLayout c = step("1", "API-Schlüssel von Intervals", !key().isEmpty());
        if (!key().isEmpty()) {
            button(c, "Schlüssel ändern", v -> {
                Secret.clear(this);
                Sync.prefs(this).edit().remove("field").remove("fieldSteps").remove("status").remove("print").remove("okAt").apply();
                go(0);
            });
            return;
        }
        text(c, "Auf intervals.icu unter Settings › Developer Settings kopieren und hier einfügen. Er bleibt verschlüsselt auf diesem Handy.", 15, DIM, false);
        EditText e = new EditText(this);
        e.setHint("API-Schlüssel");
        e.setHintTextColor(DIM);
        e.setTextColor(INK);
        e.setTextSize(16);
        e.setSingleLine(true);
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        c.addView(e, wide(8));
        button(c, "Speichern", v -> {
            String k = e.getText().toString().trim();
            if (k.isEmpty()) return;
            try {
                Secret.put(this, k);
            } catch (Exception x) {
                Toast.makeText(this, "Der Schlüssel ließ sich nicht speichern.", Toast.LENGTH_LONG).show();
                return;
            }
            e.setText("");
            e.clearFocus();
            onResume();
        });
    }

    private void stepHealth() {
        int n = 0;
        for (String p : Health.READ) if (Health.has(this, p)) n++;
        LinearLayout c = step("2", "Health Connect freigeben", core());
        if (core()) return;
        text(c, n > 0 ? n + " von " + Health.READ.length + " Werten sind frei." : "Nur lesen: Puls, Schlaf, Ruhepuls, HRV und Schritte. Weitere Werte kannst du später unter „Werte“ dazunehmen.", 15, DIM, false);
        button(c, "Freigeben", v -> requestPermissions(Health.READ, 1));
        button(c, "Health Connect öffnen", v -> open(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")));
    }

    private void open(Intent i) {
        try {
            startActivity(i);
        } catch (Exception e) {
            startActivity(new Intent(Settings.ACTION_SETTINGS));
        }
    }

    // ---------- Bausteine ----------

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private static String clock(long t) {
        return new SimpleDateFormat("H:mm", Locale.GERMANY).format(new Date(t));
    }

    private static String day(long t) {
        return new SimpleDateFormat("d.M.", Locale.GERMANY).format(new Date(t));
    }

    private static String when(long t) {
        return (day(t).equals(day(System.currentTimeMillis())) ? "heute " : day(t) + " ") + clock(t);
    }

    private LinearLayout.LayoutParams wide(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        return p;
    }

    private GradientDrawable box(int fill, int stroke) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(dp(4));
        if (stroke != 0) g.setStroke(dp(1), stroke);
        return g;
    }

    private RippleDrawable ripple(int fill, int stroke) {
        return new RippleDrawable(ColorStateList.valueOf(0x335CC8FF), box(fill, stroke), box(Color.WHITE, 0));
    }

    private void tap(View v, View.OnClickListener l) {
        v.setBackground(ripple(0, 0));
        v.setClickable(true);
        v.setFocusable(true);
        v.setOnClickListener(l);
    }

    private void title(String s, String sub) {
        text(col, s, 26, INK, true);
        if (sub != null) text(col, sub, 15, DIM, false);
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(16));
        c.setBackground(box(CARD, 0));
        col.addView(c, wide(12));
        return c;
    }

    /** Karte mit Überschrift; Erklärung nur hinter dem i */
    private LinearLayout section(String title, String why) {
        LinearLayout c = card(), h = new LinearLayout(this);
        h.setGravity(Gravity.CENTER_VERTICAL);
        half(h, title, 18, INK, true, Gravity.START);
        if (why != null) {
            TextView i = new TextView(this);
            i.setText("i");
            i.setTextSize(15);
            i.setTypeface(Typeface.create(Typeface.SERIF, Typeface.BOLD_ITALIC));
            i.setTextColor(BLUE);
            i.setGravity(Gravity.CENTER);
            i.setContentDescription("Erklärung zu " + title);
            tap(i, v -> info(title, why));
            i.setBackground(new InsetDrawable(ripple(0, LINE), dp(8)));
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(dp(48), dp(48));
            // der Rahmen schließt bündig mit den Werten darunter ab, die Tippfläche bleibt groß
            p.setMarginEnd(-dp(8));
            h.addView(i, p);
        }
        c.addView(h, wide(0));
        return c;
    }

    private void info(String title, String s) {
        show(new AlertDialog.Builder(this).setTitle(title).setMessage(s).setPositiveButton("Gut", null).create());
    }

    private void show(AlertDialog d) {
        d.show();
        if (d.getWindow() != null) d.getWindow().setBackgroundDrawable(new InsetDrawable(box(CARD, LINE), dp(20)));
        TextView m = d.findViewById(android.R.id.message);
        if (m != null) {
            m.setTextSize(16);
            m.setTextColor(INK);
            m.setLineSpacing(0, 1.2f);
        }
    }

    /** Auswahl in einem Tipp; zweite Zeile je Eintrag ist klein */
    private void choose(String title, int n, int now, IntFunction<String> name, IntConsumer pick) {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(12), dp(8), dp(12), dp(8));
        ScrollView s = new ScrollView(this);
        s.addView(l);
        AlertDialog d = new AlertDialog.Builder(this).setTitle(title).setView(s).setNegativeButton("Schließen", null).create();
        for (int i = 0; i < n; i++) {
            int k = i;
            String[] t = name.apply(i).split("\n", 2);
            LinearLayout r = new LinearLayout(this);
            r.setOrientation(LinearLayout.VERTICAL);
            r.setGravity(Gravity.CENTER_VERTICAL);
            r.setMinimumHeight(dp(52));
            r.setPadding(dp(12), dp(6), dp(12), dp(6));
            text(r, t[0], 16, i == now ? BLUE : INK, i == now);
            if (t.length > 1) text(r, t[1], 14, DIM, false);
            tap(r, v -> {
                d.dismiss();
                pick.accept(k);
            });
            if (i == now) r.setBackground(ripple(0, BLUE));
            l.addView(r, wide(4));
        }
        show(d);
    }

    private LinearLayout step(String n, String title, boolean done) {
        LinearLayout c = card();
        text(c, (done ? "✓  " : n + "  ") + title, 17, done ? GREEN : INK, true);
        return c;
    }

    private TextView text(LinearLayout l, String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.15f);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        l.addView(t, wide(l == col ? 0 : 2));
        return t;
    }

    private void half(LinearLayout r, String s, int sp, int color, boolean bold, int side) {
        TextView t = text(r, s, sp, color, bold);
        t.setGravity(side | Gravity.CENTER_VERTICAL);
        t.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
    }

    /** Name links, Wert rechts; beide brechen in ihrer Hälfte um, auch bei großer Schrift */
    private void line(LinearLayout l, String name, String value, int color, View.OnClickListener on) {
        LinearLayout r = new LinearLayout(this);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(dp(on == null ? 34 : 48));
        half(r, name, 16, INK, false, Gravity.START);
        View gap = new View(this);
        r.addView(gap, new LinearLayout.LayoutParams(dp(12), 1));
        half(r, value, 16, color, true, Gravity.END);
        if (on != null) tap(r, on);
        l.addView(r, wide(2));
    }

    private void sw(LinearLayout l, String name, String sub, String k) {
        LinearLayout r = new LinearLayout(this);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(dp(60));
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        text(t, name, 16, INK, false);
        text(t, sub, 14, DIM, false);
        r.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        r.addView(toggle(name, Conf.is(this, k), on -> {
            Conf.is(this, k, on);
            changed();
        }));
        l.addView(r, wide(6));
    }

    private Switch toggle(String name, boolean on, java.util.function.Consumer<Boolean> f) {
        Switch s = new Switch(this);
        s.setContentDescription(name);
        s.setChecked(on);
        s.setMinHeight(dp(48));
        s.setPadding(dp(12), 0, 0, 0);
        s.setOnCheckedChangeListener((v, x) -> f.accept(x));
        return s;
    }

    private Button button(LinearLayout c, String s, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(BLUE);
        b.setMinHeight(dp(48));
        b.setStateListAnimator(null);
        b.setBackground(ripple(0, BLUE));
        b.setOnClickListener(l);
        c.addView(b, wide(14));
        return b;
    }
}

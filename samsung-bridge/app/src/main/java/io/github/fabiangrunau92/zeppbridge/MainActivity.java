package io.github.fabiangrunau92.zeppbridge;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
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
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

/** Eine Seite: oben der Stand von heute, darunter die Einrichtung. Fertige Schritte klappen zusammen. */
public class MainActivity extends Activity {

    private static final int INK = Color.WHITE, DIM = 0xFFA9B6CC, CARD = 0xFF141D31, BLUE = 0xFF5CC8FF, GREEN = 0xFF5BE0A0, ROSE = 0xFFFF8FA8;
    private LinearLayout col;
    private boolean busy;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        sv.setBackgroundColor(getColor(R.color.bg));
        FrameLayout f = new FrameLayout(this);
        col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        int w = Math.min(getResources().getDisplayMetrics().widthPixels, dp(600));
        f.addView(col, new FrameLayout.LayoutParams(w, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL));
        sv.addView(f);
        setContentView(sv);
        sv.setOnApplyWindowInsetsListener((v, in) -> {
            col.setPadding(dp(16), in.getSystemWindowInsetTop() + dp(20), dp(16), in.getSystemWindowInsetBottom() + dp(24));
            return in;
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        draw();
        if (ready()) {
            SyncWorker.schedule(this);
            sync();
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        // erst die Werte, dann getrennt das Lesen im Hintergrund: so verlangt es Android
        if (code == 1 && Health.any(this) && !Health.has(this, Health.BACKGROUND)) requestPermissions(new String[] { Health.BACKGROUND }, 2);
        draw();
    }

    private String key() {
        return Secret.get(this);
    }

    private boolean ready() {
        return Build.VERSION.SDK_INT >= 34 && !key().isEmpty() && Health.any(this);
    }

    private void sync() {
        if (busy) return;
        busy = true;
        draw();
        new Thread(() -> {
            Sync.run(getApplicationContext());
            runOnUiThread(() -> {
                busy = false;
                if (!isDestroyed()) draw();
            });
        }).start();
    }

    // ---------- Seite ----------

    private void draw() {
        // nicht neu zeichnen, während der Schlüssel getippt wird
        View foc = getCurrentFocus();
        if (foc instanceof EditText && ((EditText) foc).length() > 0) return;
        col.removeAllViews();
        text(col, "Zepp-Brücke", 26, INK, true);
        text(col, "Überträgt Werte aus Health Connect an Intervals.", 15, DIM, false);
        if (Build.VERSION.SDK_INT < 34) {
            text(card(), "Diese App braucht Android 14 oder neuer.", 16, ROSE, true);
            return;
        }
        if (ready()) today();
        text(col, "Einrichtung", 18, INK, true).setPadding(0, dp(24), 0, 0);
        stepKey();
        stepHealth();
        stepBackground();
        stepBattery();
        stepPause();
    }

    private void today() {
        LinearLayout c = card();
        SharedPreferences sp = Sync.prefs(this);
        JSONObject st;
        try {
            st = new JSONObject(sp.getString("status", "{}"));
        } catch (Exception e) {
            st = new JSONObject();
        }
        String err = st.optString("error", "");
        long ok = sp.getLong("okAt", 0);
        text(c, busy ? "Überträgt gerade …" : !err.isEmpty() ? "Nicht übertragen" : ok > 0 ? "Übertragen" : "Noch nicht übertragen", 20, busy ? BLUE : !err.isEmpty() ? ROSE : GREEN, true);
        if (!busy && !err.isEmpty()) text(c, err, 15, INK, false);
        if (ok > 0) text(c, "Zuletzt geklappt: " + when(ok), 15, DIM, false);
        JSONObject ms = st.optJSONObject("metrics");
        if (ms != null) {
            row(c, "Puls je Stunde", st.has("pulseAt") ? "bis " + new SimpleDateFormat("H", Locale.GERMANY).format(new Date(st.optLong("pulseAt"))) + " Uhr" : "kein Puls in Health Connect", st.has("pulseAt"));
            int n = st.optInt("steps");
            boolean may = Health.has(this, Health.STEPS);
            row(c, "Schritte heute", n > 0 ? String.format(Locale.GERMANY, "%,d", n) : may ? "heute noch keine von Zepp in Health Connect" : "noch nicht freigegeben, siehe Schritt 2", n > 0);
            for (Rules.Metric m : Rules.Metric.values()) metric(c, m, ms.optJSONObject(m.name()), st.optBoolean("asleep"));
            row(c, "Schlaf von Zepp angekommen", st.has("sleepAt") ? when(st.optLong("sleepAt")) : "heute noch nicht", st.has("sleepAt"));
        }
        Button b = button(c, "Jetzt übertragen", v -> sync());
        b.setEnabled(!busy);
    }

    private void metric(LinearLayout c, Rules.Metric m, JSONObject x, boolean asleep) {
        if (x == null) return;
        String ch = x.optString("check");
        boolean iv = x.has("iv"), hc = x.has("hc");
        String s = iv ? fmt(m, x.optDouble("iv")) + (x.optBoolean("mine") ? ", von hier gesendet" : ", steht in Intervals")
            : x.optInt("seen") == 0 ? "Zepp liefert keine Werte an Health Connect"
            : !hc ? "heute nicht in Health Connect"
            : asleep ? "wartet, bis die Nacht vorbei ist"
            : "WAIT".equals(ch) ? "wartet, Vergleich " + x.optInt("n") + " von " + Rules.NEED + " Tagen"
            : "DIFF".equals(ch) ? "nicht gesendet, im Schnitt " + (m == Rules.Metric.SLEEP ? Math.round(x.optDouble("diff") / 60) + " min" : String.valueOf(Math.round(x.optDouble("diff")))) + " neben dem Wert in Intervals" : "wird gesendet";
        row(c, m.label, s, iv);
    }

    private static String fmt(Rules.Metric m, double v) {
        return m == Rules.Metric.SLEEP ? (int) (v / 3600) + ":" + String.format(Locale.GERMANY, "%02d", (int) (v % 3600 / 60)) + " h" : Math.round(v) + (m == Rules.Metric.HRV ? " ms" : "");
    }

    private void stepKey() {
        LinearLayout c = step("1", "API-Schlüssel von Intervals", !key().isEmpty());
        if (!key().isEmpty()) {
            button(c, "Schlüssel ändern", v -> {
                Secret.clear(this);
                Sync.prefs(this).edit().remove("field").remove("status").apply();
                draw();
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
                android.widget.Toast.makeText(this, "Der Schlüssel ließ sich nicht speichern.", android.widget.Toast.LENGTH_LONG).show();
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
        LinearLayout c = step("2", "Health Connect freigeben", n == Health.READ.length);
        if (n == Health.READ.length) return;
        text(c, n > 0 ? n + " von " + Health.READ.length + " Werten sind frei." : "Nur lesen: Puls, Schlaf, Ruhepuls, HRV und Schritte.", 15, DIM, false);
        button(c, "Freigeben", v -> requestPermissions(Health.READ, 1));
        button(c, "Health Connect öffnen", v -> open(new Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")));
    }

    private void stepBackground() {
        boolean on = Health.has(this, Health.BACKGROUND);
        LinearLayout c = step("3", "Lesen im Hintergrund erlauben", on);
        if (on) return;
        text(c, "Ohne diese Freigabe überträgt die App nur, wenn du sie öffnest.", 15, DIM, false);
        button(c, "Erlauben", v -> requestPermissions(new String[] { Health.BACKGROUND }, 2));
    }

    private void stepBattery() {
        boolean on = getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName());
        LinearLayout c = step("4", "Akku nicht einschränken", on);
        if (on) return;
        text(c, "Sonst kann Samsung die App schlafen legen.", 15, DIM, false);
        button(c, "Erlauben", v -> open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName()))));
    }

    private void stepPause() {
        boolean on = getPackageManager().isAutoRevokeWhitelisted();
        LinearLayout c = step("5", "Pausieren bei Nichtnutzung ausschalten", on);
        if (on) return;
        text(c, "Android entzieht lange ungeöffneten Apps sonst die Freigaben. Auf der nächsten Seite den Schalter ganz unten ausschalten.", 15, DIM, false);
        button(c, "App-Info öffnen", v -> open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))));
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

    private static String when(long t) {
        boolean today = new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date()).equals(new SimpleDateFormat("yyyyMMdd", Locale.US).format(new Date(t)));
        return (today ? "heute " : new SimpleDateFormat("d.M. ", Locale.GERMANY).format(new Date(t))) + new SimpleDateFormat("H:mm", Locale.GERMANY).format(new Date(t));
    }

    private LinearLayout.LayoutParams wide(int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        return p;
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(14), dp(16), dp(14));
        GradientDrawable g = new GradientDrawable();
        g.setColor(CARD);
        g.setCornerRadius(dp(6));
        c.setBackground(g);
        col.addView(c, wide(12));
        return c;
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

    /** Name über dem Wert statt nebeneinander: bricht auch bei großer Schrift sauber um */
    private void row(LinearLayout c, String name, String value, boolean good) {
        text(c, name, 14, DIM, false).setPadding(0, dp(8), 0, 0);
        text(c, value, 16, good ? INK : ROSE, false);
    }

    private Button button(LinearLayout c, String s, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(BLUE);
        b.setMinHeight(dp(48));
        GradientDrawable g = new GradientDrawable();
        g.setStroke(dp(1), BLUE);
        g.setCornerRadius(dp(6));
        b.setBackground(g);
        b.setOnClickListener(l);
        c.addView(b, wide(12));
        return b;
    }
}

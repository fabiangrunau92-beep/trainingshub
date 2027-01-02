package io.github.fabiangrunau92.zeppbridge;

import android.annotation.SuppressLint;
import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Intervals holt Schlafpunkte, HRV und Schritte erst dann bei Zepp ab, wenn jemand die Website besucht.
 * Diese Klasse ruft sie dafür mit Fabians eigener Anmeldung unsichtbar auf, höchstens zweimal am Tag.
 */
final class Nudge {

    static final String SITE = "https://intervals.icu/";
    static final int SECONDS = 25;

    /** nur intervals.icu selbst darf in diesem Fenster laufen */
    static boolean inside(Uri u) {
        String h = u.getHost();
        return "https".equals(u.getScheme()) && h != null && (h.equals("intervals.icu") || h.endsWith(".intervals.icu"));
    }

    static boolean loginPage(String url) {
        String p = url == null ? null : Uri.parse(url).getPath();
        return p != null && (p.contains("login") || p.contains("signup") || p.contains("sign-in"));
    }

    @SuppressLint("SetJavaScriptEnabled")
    static void prepare(WebView w) {
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
    }

    /** morgens, sobald die Nacht da ist (spätestens 11 Uhr), und abends ab 20 Uhr für die Schritte */
    static boolean due(Context c, boolean nightArrived) {
        if (!Conf.is(c, Conf.NUDGE)) return false;
        int h = LocalTime.now().getHour();
        String slot = h >= 20 ? "b" : h >= 11 || (nightArrived && h >= Conf.num(c, Conf.FROM)) ? "a" : null;
        return slot != null && !(LocalDate.now() + slot).equals(Sync.prefs(c).getString("nudgeSlot", ""));
    }

    /** nicht auf dem Haupt-Thread aufrufen; „ok“, „login“ oder „net“ */
    static String run(Context c) {
        Handler ui = new Handler(Looper.getMainLooper());
        AtomicReference<WebView> web = new AtomicReference<>();
        AtomicReference<String> res = new AtomicReference<>("net");
        CountDownLatch end = new CountDownLatch(1);
        ui.post(() -> {
            try {
                WebView w = new WebView(c);
                web.set(w);
                prepare(w);
                w.layout(0, 0, 1080, 1920);
                w.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                        return !inside(r.getUrl());
                    }

                    @Override
                    public void onPageFinished(WebView v, String url) {
                        if (!"login".equals(res.get())) res.set("ok");
                    }

                    @Override
                    public void onReceivedError(WebView v, WebResourceRequest r, android.webkit.WebResourceError e) {
                        if (r.isForMainFrame()) {
                            res.set("net");
                            end.countDown();
                        }
                    }
                });
                w.loadUrl(SITE);
            } catch (Exception e) {
                end.countDown();
            }
        });
        try {
            end.await(SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        CountDownLatch closed = new CountDownLatch(1);
        ui.post(() -> {
            WebView w = web.get();
            if (w != null) {
                if ("ok".equals(res.get()) && loginPage(w.getUrl())) res.set("login");
                w.stopLoading();
                w.destroy();
            }
            closed.countDown();
        });
        try {
            closed.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        String r = res.get();
        var ed = Sync.prefs(c).edit().putString("nudge", r).putLong("nudgeAt", System.currentTimeMillis());
        // danach auf jeden Fall nachsehen, was Intervals geholt hat
        if ("ok".equals(r)) ed.remove("print");
        // ohne Netz beim nächsten Lauf noch einmal
        if (!"net".equals(r)) ed.putString("nudgeSlot", LocalDate.now() + (LocalTime.now().getHour() >= 20 ? "b" : "a"));
        ed.apply();
        return r;
    }

    private Nudge() {}
}

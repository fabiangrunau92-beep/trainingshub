package io.github.fabiangrunau92.zeppbridge;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.os.Build;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import org.json.JSONObject;

/** Neue Fassung suchen, laden, prüfen (SHA-256, Paket, Nummer) und Android zum Installieren geben. Die Signatur prüft Android. */
final class Updater {

    static volatile String base = "https://github.com/fabiangrunau92-beep/trainingshub/releases/download/apk-zepp-bruecke/";

    static long own(Context c) throws Exception {
        return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).getLongVersionCode();
    }

    private static HttpURLConnection open(String file) throws IOException {
        HttpURLConnection con = (HttpURLConnection) new URL(base + file).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(60000);
        con.setUseCaches(false);
        if (con.getResponseCode() != 200) {
            con.disconnect();
            throw new IOException("HTTP " + con.getResponseCode());
        }
        return con;
    }

    /** gefundene neuere Fassung merken; null = aktuell */
    static JSONObject check(Context c) throws Exception {
        HttpURLConnection con = open("version.json");
        JSONObject v;
        try (InputStream in = con.getInputStream()) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            for (int n; (n = in.read(buf)) > 0 && b.size() < 100000; ) b.write(buf, 0, n);
            v = new JSONObject(b.toString("UTF-8"));
        } finally {
            con.disconnect();
        }
        boolean newer = v.getLong("code") > own(c);
        var ed = Sync.prefs(c).edit().putLong("updAt", System.currentTimeMillis());
        if (newer) ed.putString("upd", v.toString());
        else ed.remove("upd");
        ed.apply();
        return newer ? v : null;
    }

    static JSONObject found(Context c) {
        try {
            JSONObject v = new JSONObject(Sync.prefs(c).getString("upd", ""));
            return v.getLong("code") > own(c) ? v : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** laden und prüfen; wirft mit verständlichem Grund */
    static File load(Context c, JSONObject v) throws Exception {
        File f = new File(c.getCacheDir(), "update.apk");
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        HttpURLConnection con = open("ZeppBruecke-latest.apk");
        try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(f)) {
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) {
                md.update(buf, 0, n);
                out.write(buf, 0, n);
            }
        } finally {
            con.disconnect();
        }
        StringBuilder h = new StringBuilder();
        for (byte b : md.digest()) h.append(String.format("%02x", b));
        PackageInfo p = h.toString().equals(v.getString("sha256")) ? c.getPackageManager().getPackageArchiveInfo(f.getPath(), 0) : null;
        if (p == null || !c.getPackageName().equals(p.packageName) || p.getLongVersionCode() != v.getLong("code")) {
            f.delete();
            throw new IllegalStateException("Die geladene Datei passt nicht zur angekündigten Fassung. Bitte später noch einmal versuchen.");
        }
        return f;
    }

    static void install(Context c, File f) throws Exception {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams s = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        s.setAppPackageName(c.getPackageName());
        // ab dem zweiten Mal kommt das Update dann ohne Rückfrage, wenn Android es erlaubt
        if (Build.VERSION.SDK_INT >= 31) s.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(s);
        try (PackageInstaller.Session ses = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(f); OutputStream out = ses.openWrite("app", 0, f.length())) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                ses.fsync(out);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            ses.commit(PendingIntent.getBroadcast(c, 1, new Intent(c, Result.class), flags).getIntentSender());
        }
    }

    /** Antwort von Android: Rückfrage zeigen oder Ergebnis merken */
    public static class Result extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            String say = "";
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                say = "Android fragt nach deiner Zustimmung.";
                Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (ask != null) {
                    ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    if (MainActivity.visible) c.startActivity(ask);
                    else Notes.show(c, 2, "Update für die Zepp-Brücke", "Tippen zum Installieren", ask);
                }
            } else if (st != PackageInstaller.STATUS_SUCCESS) {
                say = st == PackageInstaller.STATUS_FAILURE_ABORTED ? "Installation abgebrochen." : "Android hat das Update nicht installiert (Code " + st + ").";
            }
            Sync.prefs(c).edit().putString("updSay", say).apply();
        }
    }

    private Updater() {}
}

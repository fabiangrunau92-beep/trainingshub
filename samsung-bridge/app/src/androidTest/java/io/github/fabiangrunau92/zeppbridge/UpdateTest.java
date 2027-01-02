package io.github.fabiangrunau92.zeppbridge;

import static org.junit.Assert.*;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.*;
import java.net.*;
import java.nio.file.Files;
import java.security.MessageDigest;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Update aus der App. Läuft getrennt: Gelingt es, beendet Android den Testprozess; emulator.sh prüft danach die Nummer. */
@RunWith(AndroidJUnit4.class)
public class UpdateTest {
    @Test
    public void laedtPrueftUndInstalliert() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        byte[] apk = Files.readAllBytes(new File("/data/local/tmp/next.apk").toPath());
        StringBuilder sha = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(apk)) sha.append(String.format("%02x", b));
        JSONObject v = new JSONObject().put("code", Updater.own(c)).put("sha256", "00");
        ServerSocket srv = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
        new Thread(() -> {
            while (!srv.isClosed()) try (Socket s = srv.accept()) {
                BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream()));
                String line = r.readLine();
                while (!r.readLine().isEmpty()) ;
                byte[] o = line.contains("version.json") ? v.toString().getBytes() : apk;
                s.getOutputStream().write(("HTTP/1.1 200 OK\r\nContent-Length: " + o.length + "\r\nConnection: close\r\n\r\n").getBytes());
                s.getOutputStream().write(o);
                s.getOutputStream().flush();
            } catch (Exception ignored) {
            }
        }).start();
        Updater.base = "http://127.0.0.1:" + srv.getLocalPort() + "/";
        assertNull("gleiche Nummer ist kein Update", Updater.check(c));
        v.put("code", Updater.own(c) + 1);
        JSONObject up = Updater.check(c);
        assertNotNull(up);
        try {
            Updater.load(c, up);
            fail("falsche Prüfsumme muss abgelehnt werden");
        } catch (IllegalStateException e) {
            assertFalse(new File(c.getCacheDir(), "update.apk").exists());
        }
        v.put("sha256", sha.toString());
        File f = Updater.load(c, Updater.check(c));
        System.out.println("UPDATE-BEREIT");
        android.util.Log.i("ZeppBridge", "UPDATE-BEREIT");
        Updater.install(c, f);
        Thread.sleep(20000);
    }
}

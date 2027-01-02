package io.github.fabiangrunau92.zeppbridge;

import static org.junit.Assert.*;

import android.content.Context;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.InsertRecordsResponse;
import android.health.connect.datatypes.*;
import android.health.connect.datatypes.Record;
import android.os.OutcomeReceiver;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;

/** Ganzer Weg im Emulator: echte Einträge in Health Connect, Testserver statt Intervals. */
@RunWith(AndroidJUnit4.class)
public class SyncTest {
    final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
    final Map<String, JSONObject> days = new ConcurrentHashMap<>();
    final List<String> calls = Collections.synchronizedList(new ArrayList<>());
    final JSONArray items = new JSONArray();
    volatile int refuse;
    /** dieses Feld lehnt der Testserver ab wie Intervals einen unbekannten Wert */
    volatile String bad = "";
    ServerSocket srv;

    @Before
    public void server() throws Exception {
        String pkg = c.getPackageName();
        for (String t : new String[] { "HEART_RATE", "SLEEP", "RESTING_HEART_RATE", "HEART_RATE_VARIABILITY", "STEPS", "WEIGHT", "OXYGEN_SATURATION", "HYDRATION", "NUTRITION" })
            for (String rw : new String[] { "READ_", "WRITE_" })
                InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(pkg, "android.permission.health." + rw + t);
        InstrumentationRegistry.getInstrumentation().getUiAutomation().grantRuntimePermission(pkg, Health.BACKGROUND);
        srv = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
        Intervals.base = "http://127.0.0.1:" + srv.getLocalPort();
        new Thread(() -> {
            while (!srv.isClosed()) try (Socket s = srv.accept()) {
                handle(s);
            } catch (Exception ignored) {
            }
        }).start();
        Health.stepsApp = pkg;
        Conf.sp(c).edit().clear().commit();
        Sync.prefs(c).edit().clear().putString("key", "test").commit();
    }

    @After
    public void stop() throws Exception {
        srv.close();
    }

    void handle(Socket s) throws Exception {
        BufferedReader r = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.ISO_8859_1));
        String line = r.readLine();
        int len = 0;
        for (String h; !(h = r.readLine()).isEmpty(); ) if (h.toLowerCase(Locale.US).startsWith("content-length:")) len = Integer.parseInt(h.substring(15).trim());
        char[] b = new char[len];
        for (int n = 0; n < len; ) n += r.read(b, n, len - n);
        // Content-Length zählt Bytes, nicht Zeichen
        String in = new String(new String(b).getBytes(StandardCharsets.ISO_8859_1), StandardCharsets.UTF_8);
        String m = line.split(" ")[0], p = line.split(" ")[1];
        calls.add(m + " " + p.split("\\?")[0]);
        String out = "{}";
        int code = refuse > 0 ? refuse : 200;
        if (p.startsWith("/custom-item")) {
            if (m.equals("POST")) items.put(new JSONObject(in));
            out = items.toString();
        } else if (m.equals("PUT") && !bad.isEmpty() && in.contains(bad)) {
            code = 422;
        } else if (m.equals("PUT")) {
            JSONArray a = new JSONArray(in);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i), d = days.computeIfAbsent(o.getString("id"), k -> new JSONObject());
                for (Iterator<String> k = o.keys(); k.hasNext(); ) {
                    String x = k.next();
                    d.put(x, o.get(x));
                }
            }
        } else out = new JSONArray(days.values()).toString();
        byte[] o = out.getBytes(StandardCharsets.UTF_8);
        s.getOutputStream().write(("HTTP/1.1 " + code + " X\r\nContent-Length: " + o.length + "\r\nConnection: close\r\n\r\n").getBytes());
        s.getOutputStream().write(o);
        s.getOutputStream().flush();
    }

    void insert(List<Record> l) throws Exception {
        CompletableFuture<InsertRecordsResponse> f = new CompletableFuture<>();
        c.getSystemService(HealthConnectManager.class).insertRecords(l, Runnable::run, new OutcomeReceiver<InsertRecordsResponse, HealthConnectException>() {
            public void onResult(InsertRecordsResponse r) { f.complete(r); }
            public void onError(HealthConnectException e) { f.completeExceptionally(e); }
        });
        f.get(60, TimeUnit.SECONDS);
    }

    @Test
    public void fuelltLueckenUndUeberschreibtNichts() throws Exception {
        ZoneId z = ZoneId.systemDefault();
        LocalDate today = LocalDate.now(z);
        Metadata meta = new Metadata.Builder().build();
        List<Record> l = new ArrayList<>();
        Instant now = Instant.now();
        for (int i = 0; i < 5; i++) {
            // Nacht endet 1 h vor jetzt; an Vortagen zur selben Zeit
            Instant end = now.minus(Duration.ofDays(i)).minusSeconds(3600), start = end.minusSeconds(8 * 3600);
            l.add(new SleepSessionRecord.Builder(meta, start, end)
                .setStages(List.of(new SleepSessionRecord.Stage(start, start.plusSeconds(1800), SleepSessionRecord.StageType.STAGE_TYPE_AWAKE),
                    new SleepSessionRecord.Stage(start.plusSeconds(1800), end, SleepSessionRecord.StageType.STAGE_TYPE_SLEEPING_LIGHT))).build());
            l.add(new RestingHeartRateRecord.Builder(meta, end, 50 + i).build());
            l.add(new HeartRateVariabilityRmssdRecord.Builder(meta, end.minusSeconds(600), 40 + i).build());
            l.add(new HeartRateRecord.Builder(meta, end, end.plusSeconds(60), List.of(new HeartRateRecord.HeartRateSample(60 + i, end))).build());
            String d = end.atZone(z).toLocalDate().toString();
            // Intervals: heute leer, gestern Ruhepuls von Zepp leicht anders, HRV überall deutlich anders gemessen
            if (i > 0) days.put(d, new JSONObject().put("id", d).put("sleepSecs", 27000).put("restingHR", 51 + i).put("hrv", 60 + i));
        }
        Instant st = now.minusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.HOURS);
        // Gewicht und Sauerstoff nur heute, Sauerstoff wird vom Testserver abgelehnt
        l.add(new WeightRecord.Builder(meta, now.minusSeconds(1800), android.health.connect.datatypes.units.Mass.fromGrams(71340)).build());
        l.add(new OxygenSaturationRecord.Builder(meta, now.minusSeconds(4000), android.health.connect.datatypes.units.Percentage.fromValue(96)).build());
        bad = "spO2";
        l.add(new StepsRecord.Builder(meta, st, st.plusSeconds(60), 1234).build());
        // Health Connect kennt die eben erteilte Freigabe manchmal erst nach ein paar Sekunden
        for (int n = 0; ; n++) try {
            insert(l);
            break;
        } catch (java.util.concurrent.ExecutionException e) {
            if (n == 9 || !String.valueOf(e.getMessage()).contains("SecurityException")) throw e;
            Thread.sleep(2000);
        }
        String t = now.minusSeconds(3600).atZone(z).toLocalDate().toString();
        String y = now.minusSeconds(3600 + 86400).atZone(z).toLocalDate().toString();

        // nach dem Schlaf noch kein Puls: könnte ein Zwischenstand sein
        assertTrue(Sync.run(c));
        assertFalse(days.get(t).has("sleepSecs"));
        assertFalse(days.get(t).has("restingHR"));
        Instant p = now.minusSeconds(300);
        insert(List.of(new HeartRateRecord.Builder(meta, p, p.plusSeconds(60), List.of(new HeartRateRecord.HeartRateSample(60, p))).build()));
        boolean ok = Sync.run(c);
        assertTrue(Sync.prefs(c).getString("status", "") + calls, ok);
        // die lesbare Ablage einer früheren Fassung ist übernommen und weg
        assertEquals("test", Secret.get(c));
        assertFalse(Sync.prefs(c).contains("key"));
        assertFalse(Sync.prefs(c).getString("keyEnc", "test").contains("test"));
        JSONObject d = days.get(t);
        assertEquals("Wachzeit zählt nicht", 27000, d.getInt("sleepSecs"));
        assertEquals(50, d.getInt("restingHR"));
        assertFalse("abweichende HRV bleibt draußen", d.has("hrv"));
        int h = now.minusSeconds(3600).atZone(z).getHour();
        assertEquals("3c", d.getString("FhPuls").substring(h * 2, h * 2 + 2));
        assertEquals("Zepp-Wert bleibt", 52, days.get(y).getInt("restingHR"));
        assertTrue(d.getString("FhSchritte"), d.getString("FhSchritte").contains("04d2"));
        assertEquals(96, d.getString("FhSchritte").length());
        assertFalse("das Feld von Zepp bleibt unberührt", d.has("steps"));
        assertEquals("Nachtpuls aus dem Puls", 60, d.optInt("avgSleepingHR", 60));
        JSONObject ms = Sync.status(c).getJSONObject("metrics");
        assertFalse("abgelehnter Wert hält die anderen nicht auf", d.has("spO2"));
        assertTrue(ms.getJSONObject("SPO2").getBoolean("refused"));
        // abgelehnt wurden alle Zusatzwerte gemeinsam, morgen folgt ein neuer Versuch
        Sync.prefs(c).edit().putStringSet("refused", Set.of("SPO2")).commit();
        assertTrue(Sync.run(c));
        assertEquals(71.3, days.get(now.minusSeconds(1800).atZone(z).toLocalDate().toString()).getDouble("weight"), 1e-9);
        assertTrue(Sync.prefs(c).getString("apps", ""), new JSONObject(Sync.prefs(c).getString("apps", "{}")).getJSONObject(c.getPackageName()).has("WEIGHT"));
        assertEquals(2, items.length());
        assertEquals("FhPuls", items.getJSONObject(0).getJSONObject("content").getString("code"));

        calls.clear();
        assertTrue(Sync.run(c));
        assertEquals("nichts Neues: nur lesen", List.of("GET /wellness"), calls);

        // im Hintergrund bleibt das Netz dann ganz aus
        calls.clear();
        assertTrue(Sync.run(c, false));
        assertEquals(List.of(), calls);
        assertEquals("eine kleine Frage genügt", "nichts geändert", Sync.status(c).optString("quiet"));
        insert(List.of(new StepsRecord.Builder(meta, st.plusSeconds(120), st.plusSeconds(180), 10).build()));
        assertTrue(Sync.run(c, false));
        assertTrue("neue Schritte kommen an", days.get(t).getString("FhSchritte").contains("04dc"));
        assertTrue(Power.today(c).getInt("runs") >= 4);

        // abgeschalteter Wert wird nicht gesendet
        days.get(t).remove("sleepSecs");
        Conf.off(c, Value.SLEEP, true);
        assertTrue(Sync.run(c));
        assertFalse(days.get(t).has("sleepSecs"));
        Conf.off(c, Value.SLEEP, false);
        assertTrue(Sync.run(c));
        assertEquals(27000, days.get(t).getInt("sleepSecs"));

        // Zepp-Wert trifft später ein: bleibt stehen
        days.get(t).put("restingHR", 54);
        calls.clear();
        assertTrue(Sync.run(c));
        assertEquals(54, days.get(t).getInt("restingHR"));

        refuse = 401;
        assertFalse(Sync.run(c));
        assertTrue(Sync.prefs(c).getString("status", "").contains("API-Schlüssel"));
        assertFalse("Schlüssel nie in der Meldung", Sync.prefs(c).getString("status", "").contains("test"));
        assertTrue("Werte bleiben sichtbar", Sync.prefs(c).getString("status", "").contains("metrics"));

        // ruhiger Endstand für die Bildschirmfotos: die App startet danach keinen eigenen Lauf
        refuse = 0;
        assertTrue(Sync.run(c));
        Sync.prefs(c).edit().putLong("okAt", System.currentTimeMillis() + 600000L).commit();
    }
}

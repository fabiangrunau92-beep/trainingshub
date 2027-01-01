package io.github.fabiangrunau92.zeppbridge;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;

/** Zugriff auf das eigene Intervals-Konto. Der Schlüssel steht nie in Meldungen. */
final class Intervals {

    static volatile String base = "https://intervals.icu/api/v1/athlete/0";

    static final class Refused extends IOException {
        final int code;

        Refused(int code) {
            super(code == 401 || code == 403 ? "Intervals lehnt den API-Schlüssel ab." : code == 429 ? "Zu viele Anfragen, nächster Versuch später." : "Intervals antwortet mit Fehler " + code + ".");
            this.code = code;
        }
    }

    private final String auth;

    Intervals(String key) {
        auth = "Basic " + Base64.getEncoder().encodeToString(("API_KEY:" + key).getBytes(StandardCharsets.UTF_8));
    }

    private String call(String method, String path, String body) throws IOException {
        HttpURLConnection con = (HttpURLConnection) new URL(base + path).openConnection();
        try {
            con.setRequestMethod(method);
            con.setConnectTimeout(15000);
            con.setReadTimeout(30000);
            con.setRequestProperty("Authorization", auth);
            if (body != null) {
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                try (OutputStream o = con.getOutputStream()) {
                    o.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            int code = con.getResponseCode();
            if (code < 200 || code > 299) throw new Refused(code);
            try (InputStream in = con.getInputStream()) {
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int n; (n = in.read(buf)) > 0; ) b.write(buf, 0, n);
                return b.toString("UTF-8");
            }
        } finally {
            con.disconnect();
        }
    }

    JSONArray wellness(String oldest, String newest) throws Exception {
        return new JSONArray(call("GET", "/wellness?oldest=" + oldest + "&newest=" + newest, null));
    }

    void put(JSONArray days) throws Exception {
        call("PUT", "/wellness-bulk", days.toString());
    }

    /** eigenes privates Textfeld anlegen, falls es fehlt (gleiche Felder wie in Fitness Hub) */
    void ensureField(String code, String name, String what) throws Exception {
        JSONArray l = new JSONArray(call("GET", "/custom-item", null));
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.getJSONObject(i), k = o.optJSONObject("content");
            if ("INPUT_FIELD".equals(o.optString("type")) && k != null && code.equals(k.optString("code"))) return;
        }
        call("POST", "/custom-item", new JSONObject()
            .put("type", "INPUT_FIELD")
            .put("visibility", "PRIVATE")
            .put("name", name + " je Stunde (Fitness Hub)")
            .put("description", "Überträgt " + what + " je Stunde auf dein anderes Handy. Bitte nicht von Hand ändern.")
            .put("content", new JSONObject().put("code", code).put("type", "text"))
            .toString());
    }
}

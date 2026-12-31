package io.github.fabiangrunau92.fitnesshub;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Verschlüsselte Ablage (AES-256-GCM) für den API-Key und die Hintergrund-Einstellungen, die ihn enthalten.
 * Der Schlüssel liegt im Android Keystore und lässt sich nicht auslesen, auch nicht von der App selbst.
 */
final class FhSecret {

    private static final String ALIAS = "fh_secret";
    private static final String FILE = "fh_secret";
    private static final int IV = 12;

    private FhSecret() {}

    private static SharedPreferences file(Context c) {
        return c.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        SecretKey k = (SecretKey) ks.getKey(ALIAS, null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return g.generateKey();
    }

    /** null oder leer = löschen. Scheitert die Verschlüsselung, wird nichts abgelegt (nie im Klartext) */
    static synchronized void put(Context c, String name, String value) throws Exception {
        plain(c).edit().remove(name).commit();
        if (value == null || value.isEmpty()) {
            file(c).edit().remove(name).commit();
            return;
        }
        Cipher e = Cipher.getInstance("AES/GCM/NoPadding");
        e.init(Cipher.ENCRYPT_MODE, key());
        byte[] ct = e.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] all = new byte[IV + ct.length];
        System.arraycopy(e.getIV(), 0, all, 0, IV);
        System.arraycopy(ct, 0, all, IV, ct.length);
        if (!file(c).edit().putString(name, Base64.encodeToString(all, Base64.NO_WRAP)).commit()) throw new IllegalStateException("nicht gespeichert");
    }

    /** null = nichts abgelegt oder nicht mehr lesbar (z. B. Schlüssel vom System verworfen) */
    static synchronized String get(Context c, String name) {
        try {
            String old = plain(c).getString(name, null);
            if (old != null) put(c, name, old); // Klartext einer früheren Fassung übernehmen und löschen
            String s = file(c).getString(name, null);
            if (s == null) return null;
            byte[] all = Base64.decode(s, Base64.NO_WRAP);
            Cipher d = Cipher.getInstance("AES/GCM/NoPadding");
            d.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 0, IV));
            return new String(d.doFinal(all, IV, all.length - IV), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    private static SharedPreferences plain(Context c) {
        return c.getSharedPreferences(FhWorker.PREFS, Context.MODE_PRIVATE);
    }
}

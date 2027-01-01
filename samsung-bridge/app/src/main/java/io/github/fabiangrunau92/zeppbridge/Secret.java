package io.github.fabiangrunau92.zeppbridge;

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

/** API-Schlüssel verschlüsselt ablegen (AES-256-GCM, Schlüssel im Android Keystore), wie FhSecret in Fitness Hub */
final class Secret {

    private static final String ALIAS = "bridge_secret", ENC = "keyEnc", PLAIN = "key";
    private static final int IV = 12;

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

    static synchronized void put(Context c, String value) throws Exception {
        Cipher e = Cipher.getInstance("AES/GCM/NoPadding");
        e.init(Cipher.ENCRYPT_MODE, key());
        byte[] ct = e.doFinal(value.getBytes(StandardCharsets.UTF_8)), all = new byte[IV + ct.length];
        System.arraycopy(e.getIV(), 0, all, 0, IV);
        System.arraycopy(ct, 0, all, IV, ct.length);
        if (!Sync.prefs(c).edit().putString(ENC, Base64.encodeToString(all, Base64.NO_WRAP)).remove(PLAIN).commit()) throw new IllegalStateException("nicht gespeichert");
    }

    /** leer = nicht eingetragen oder nicht mehr lesbar, dann fragt die App neu */
    static synchronized String get(Context c) {
        SharedPreferences sp = Sync.prefs(c);
        try {
            String old = sp.getString(PLAIN, null);
            if (old != null) put(c, old); // lesbare Ablage einer früheren Fassung übernehmen
            String s = sp.getString(ENC, null);
            if (s == null) return "";
            byte[] all = Base64.decode(s, Base64.NO_WRAP);
            Cipher d = Cipher.getInstance("AES/GCM/NoPadding");
            d.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, all, 0, IV));
            return new String(d.doFinal(all, IV, all.length - IV), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    static synchronized void clear(Context c) {
        Sync.prefs(c).edit().remove(ENC).remove(PLAIN).commit();
    }

    private Secret() {}
}

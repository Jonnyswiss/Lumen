package ch.jonnyswiss.lumen

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Schlüssel für Passwörter und Profil (wie «safeStorage» am Mac): liegt verschlüsselt mit dem Android-Keystore. */
object Schluessel {
    private const val ALIAS = "lumen-safe"

    private fun keystoreKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        g.init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build())
        return g.generateKey()
    }

    fun hex(ctx: Context): String {
        val prefs = ctx.getSharedPreferences("lumen", Context.MODE_PRIVATE)
        val gespeichert = prefs.getString("safe", null)
        if (gespeichert != null) {
            try {
                val b = Base64.decode(gespeichert, Base64.NO_WRAP)
                val c = Cipher.getInstance("AES/GCM/NoPadding")
                c.init(Cipher.DECRYPT_MODE, keystoreKey(), GCMParameterSpec(128, b.copyOfRange(0, 12)))
                return c.doFinal(b.copyOfRange(12, b.size)).joinToString("") { "%02x".format(it) }
            } catch (e: Exception) { /* neu erzeugen */ }
        }
        val roh = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, keystoreKey())
        val enc = c.iv + c.doFinal(roh)
        prefs.edit().putString("safe", Base64.encodeToString(enc, Base64.NO_WRAP)).apply()
        return roh.joinToString("") { "%02x".format(it) }
    }
}

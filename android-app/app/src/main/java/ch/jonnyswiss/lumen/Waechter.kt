package ch.jonnyswiss.lumen

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Toast
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Der Lumen-Wächter auf Android (Bedienungshilfe): merkt, welche App vorne ist,
 * sperrt gesperrte Apps und andere Browser, setzt Zeitlimits und Sperrzeit durch
 * und schützt die Seiten, auf denen man Lumen abschalten oder löschen könnte.
 */
class Waechter : AccessibilityService() {
    private val main = Handler(Looper.getMainLooper())
    private var vorne = ""
    private var seit = 0L
    private var browser: Set<String> = emptySet()
    private var browserStand = 0L
    private var letzteSperre = 0L
    private var letztePruefung = 0L

    private val SYSTEM = setOf("com.android.systemui", "android")
    private val EINSTELLUNGEN = setOf("com.android.settings", "com.samsung.android.settings", "com.miui.securitycenter", "com.coloros.safecenter",
        "com.google.android.packageinstaller", "com.android.packageinstaller", "com.samsung.android.packageinstaller", "com.miui.packageinstaller",
        "com.google.android.permissioncontroller", "com.android.permissioncontroller", "com.samsung.android.lool", "com.huawei.systemmanager")
    // Wörter auf Seiten, mit denen man Lumen abschalten könnte (Deutsch, Französisch, Italienisch, Englisch)
    private val GEFAHR = listOf("deinstall", "stopp erzwingen", "beenden erzwingen", "deaktivieren", "geräteadministrator", "geräte-admin", "vpn", "daten löschen", "speicher leeren", "cache leeren",
        "désinstaller", "forcer l'arrêt", "désactiver", "administrateur", "effacer",
        "disinstalla", "arresto forzato", "disattiva", "amministratore", "cancella dati",
        "uninstall", "force stop", "deactivate", "device admin", "clear data", "clear storage")

    override fun onServiceConnected() {
        super.onServiceConnected()
        main.postDelayed(object : Runnable { override fun run() { tick(); main.postDelayed(this, 15000) } }, 15000)
    }

    override fun onAccessibilityEvent(e: AccessibilityEvent) {
        val pkg = e.packageName?.toString() ?: return
        val c = Schutz.cfg(this)
        if (e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) wechsel(pkg)
        if (!c.enabled) return
        if (pkg in EINSTELLUNGEN && c.geschuetzt) {
            val jetzt = System.currentTimeMillis()
            if (e.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED && jetzt - letztePruefung < 400) return
            letztePruefung = jetzt
            if (lumenGefaehrdet()) abwehren("Lumen ist geschützt. Entfernen geht nur mit dem Antrag in Lumen (Einstellungen).")
            return
        }
        if (e.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        pruefen(pkg, c)
    }

    /** Zeit der App zählen, die bisher vorne war. */
    private fun wechsel(pkg: String) {
        if (pkg in SYSTEM || pkg == vorne) return
        val jetzt = System.currentTimeMillis()
        if (vorne.isNotEmpty() && seit > 0) zaehlen(vorne, (jetzt - seit) / 1000)
        vorne = pkg; seit = jetzt
    }

    private fun tick() {
        if (vorne.isEmpty()) return
        val jetzt = System.currentTimeMillis()
        zaehlen(vorne, (jetzt - seit) / 1000); seit = jetzt
        val c = Schutz.cfg(this)
        if (c.enabled) pruefen(vorne, c)
    }

    private fun heute() = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date())
    private fun zaehlen(pkg: String, sek: Long) {
        if (sek <= 0 || sek > 3600) return
        val p = Schutz.prefs(this)
        if (p.getString("tag", "") != heute()) p.edit().clear().putString("s", p.getString("s", "{}")).putLong("stand", p.getLong("stand", 0)).putString("tag", heute()).apply()
        p.edit().putLong("z:$pkg", p.getLong("z:$pkg", 0) + sek).apply()
    }

    private fun label(pkg: String): String = try { packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString() } catch (e: Exception) { pkg }

    private fun pruefen(pkg: String, c: Schutz.Cfg) {
        if (pkg == packageName || pkg in SYSTEM || pkg in EINSTELLUNGEN) return
        val jetzt = System.currentTimeMillis()
        if (jetzt - browserStand > 60000) { browser = Schutz.browser(this); browserStand = jetzt }
        val name = label(pkg).lowercase()
        val k = pkg.lowercase()
        when {
            k in c.blocked || name in c.blocked -> sperren("${label(pkg)} ist in Lumen gesperrt.")
            c.browserSperre && pkg in browser -> sperren("Andere Browser sind gesperrt. Lumen ist dein Browser.")
            (c.limits.containsKey(k) || c.limits.containsKey(name)) -> {
                val min = c.limits[k] ?: c.limits[name] ?: 0
                val genutzt = Schutz.prefs(this).getLong("z:$pkg", 0)
                if (Schutz.inSperrzeit(c)) sperren("Sperrzeit: ${label(pkg)} ist jetzt gesperrt.")
                else if (genutzt > min * 60L) sperren("Das Zeitlimit für ${label(pkg)} ist für heute erreicht.")
            }
        }
    }

    private fun sperren(text: String) {
        performGlobalAction(GLOBAL_ACTION_HOME)
        val jetzt = System.currentTimeMillis()
        if (jetzt - letzteSperre > 3000) Toast.makeText(this, text, Toast.LENGTH_LONG).show()
        letzteSperre = jetzt
    }

    private fun abwehren(text: String) {
        performGlobalAction(GLOBAL_ACTION_BACK)
        main.postDelayed({ performGlobalAction(GLOBAL_ACTION_HOME) }, 150)
        val jetzt = System.currentTimeMillis()
        if (jetzt - letzteSperre > 3000) {
            Toast.makeText(this, text, Toast.LENGTH_LONG).show()
            Schutz.prefs(this).edit().putLong("versuche", Schutz.prefs(this).getLong("versuche", 0) + 1).apply()
        }
        letzteSperre = jetzt
    }

    /** Zeigt die Seite Lumen zusammen mit einem Wort zum Abschalten oder Löschen? */
    private fun lumenGefaehrdet(): Boolean {
        val wurzel = rootInActiveWindow ?: return false
        val texte = ArrayList<String>()
        sammeln(wurzel, texte, 0)
        val alles = texte.joinToString("\n").lowercase()
        // Die Liste der Bedienungshilfen mit dem Lumen-Wächter (dort liesse er sich ausschalten)
        if (alles.contains("lumen-wächter")) return true
        // Seiten über Lumen selbst (App-Info, Löschen-Dialog, Geräteadministrator, VPN): «Lumen» steht ganz oben
        val oben = texte.take(8).joinToString("\n").lowercase()
        if (!oben.contains("lumen")) return false
        return GEFAHR.any { alles.contains(it) }
    }

    private fun sammeln(n: AccessibilityNodeInfo?, l: ArrayList<String>, tiefe: Int) {
        if (n == null || tiefe > 30 || l.size > 400) return
        n.text?.let { l.add(it.toString()) }
        n.contentDescription?.let { l.add(it.toString()) }
        for (i in 0 until n.childCount) sammeln(n.getChild(i), l, tiefe + 1)
    }

    override fun onInterrupt() {}
}

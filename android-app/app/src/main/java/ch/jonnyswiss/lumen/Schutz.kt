package ch.jonnyswiss.lumen

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.net.VpnService
import android.os.PowerManager
import android.provider.Settings
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.Calendar
import kotlin.concurrent.thread

/**
 * Schutz auf Android (wie der Wächter am Mac): App-Sperren, Zeitlimits, Sperrzeit, Systemfilter, Löschschutz.
 * Die Einstellungen kommen aus Lumen (Node) und liegen zusätzlich hier, damit der Wächter auch ohne
 * offenes Lumen arbeitet.
 */
object Schutz {
    data class Cfg(
        val enabled: Boolean, val blocked: Set<String>, val limits: Map<String, Int>, val quietFrom: String, val quietTo: String,
        val browserSperre: Boolean, val systemWide: Boolean, val geschuetzt: Boolean, val roh: JSONObject
    )

    private var cache: Cfg? = null
    private var cacheStand = -1L
    // Mac-Namen der gesperrten Browser: dann sind auf Android alle anderen Browser gesperrt
    private val MAC_BROWSER = setOf("safari", "google chrome", "firefox", "microsoft edge", "opera", "brave browser", "vivaldi", "arc", "tor browser", "duckduckgo", "chromium")

    fun prefs(ctx: Context) = ctx.getSharedPreferences("schutz", Context.MODE_PRIVATE)

    fun cfg(ctx: Context): Cfg {
        val p = prefs(ctx)
        val stand = p.getLong("stand", 0)
        cache?.let { if (stand == cacheStand) return it }
        val o = try { JSONObject(p.getString("s", "{}")!!) } catch (e: Exception) { JSONObject() }
        val blocked = HashSet<String>()
        o.optJSONArray("blockedApps")?.let { a -> for (i in 0 until a.length()) blocked.add(a.optString(i).lowercase()) }
        val limits = HashMap<String, Int>()
        o.optJSONArray("appLimits")?.let { a -> for (i in 0 until a.length()) a.optJSONObject(i)?.let { l -> limits[l.optString("app").lowercase()] = l.optInt("minutes") } }
        val c = Cfg(o.optBoolean("enabled", true), blocked, limits, o.optString("quietFrom"), o.optString("quietTo"),
            blocked.any { it in MAC_BROWSER }, o.optBoolean("systemWide", true), o.optBoolean("geschuetzt", false), o)
        cache = c; cacheStand = stand
        return c
    }

    fun inSperrzeit(c: Cfg): Boolean {
        fun m(x: String) = Regex("^(\\d{1,2}):(\\d{2})$").find(x)?.groupValues?.let { it[1].toInt() * 60 + it[2].toInt() }
        val f = m(c.quietFrom) ?: return false; val t = m(c.quietTo) ?: return false
        if (f == t) return false
        val k = Calendar.getInstance(); val n = k.get(Calendar.HOUR_OF_DAY) * 60 + k.get(Calendar.MINUTE)
        return if (f < t) n in f until t else n >= f || n < t
    }

    // ---------- von Node ----------
    fun vonNode(a: MainActivity, m: JSONObject) {
        when (m.optString("op")) {
            "einstellungen" -> {
                val s = m.optJSONObject("s") ?: return
                val p = prefs(a)
                if (p.getString("s", "") == s.toString()) return
                p.edit().putString("s", s.toString()).putLong("stand", System.currentTimeMillis()).apply()
                Systemfilter.einstellungenGeaendert(a)
            }
        }
    }

    fun anfrage(a: MainActivity, m: JSONObject, antwort: (Any?) -> Unit) {
        when (m.optString("op")) {
            "apps" -> thread { val l = appListe(a); a.runOnUiThread { antwort(l) } }
            "status" -> antwort(status(a))
            else -> antwort(null)
        }
    }

    /** Alle Apps mit Symbol (für die Liste «Apps sperren» in den Einstellungen). */
    fun appListe(ctx: Context): JSONArray {
        val pm = ctx.packageManager
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val l = pm.queryIntentActivities(i, 0).map { it.activityInfo.packageName }.distinct().filter { it != ctx.packageName }
        val out = l.mapNotNull { pkg ->
            try {
                val ai = pm.getApplicationInfo(pkg, 0)
                JSONObject().put("pkg", pkg).put("label", pm.getApplicationLabel(ai).toString()).put("icon", symbol(pm.getApplicationIcon(ai)))
            } catch (e: Exception) { null }
        }.sortedBy { it.optString("label").lowercase() }
        return JSONArray(out)
    }

    private fun symbol(d: android.graphics.drawable.Drawable): String = try {
        val b = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888)
        d.setBounds(0, 0, 64, 64); d.draw(Canvas(b))
        val o = ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.PNG, 90, o)
        "data:image/png;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) { "" }

    /** Alle Browser auf dem Gerät (ausser Lumen). */
    fun browser(ctx: Context): Set<String> {
        val i = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))
        return ctx.packageManager.queryIntentActivities(i, PackageManager.MATCH_ALL).map { it.activityInfo.packageName }.toSet() - ctx.packageName
    }

    // ---------- Status für die Seite «Schutz auf diesem Handy» ----------
    fun waechterAn(ctx: Context): Boolean {
        val l = Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        return l.split(':').any { it.startsWith(ctx.packageName + "/") }
    }
    fun adminAn(ctx: Context) = (ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager).isAdminActive(ComponentName(ctx, Admin::class.java))
    fun akkuOk(ctx: Context) = (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(ctx.packageName)

    fun status(ctx: Context): JSONObject = JSONObject()
        .put("waechter", waechterAn(ctx)).put("admin", adminAn(ctx)).put("filter", Systemfilter.laeuft)
        .put("filterBereit", VpnService.prepare(ctx) == null).put("akku", akkuOk(ctx))
        .put("geschuetzt", cfg(ctx).geschuetzt).put("privatesDns", Systemfilter.privatesDnsFest(ctx))

    // ---------- Befehle aus der Seite ----------
    fun vonSeite(a: MainActivity, wc: Wc, m: JSONObject, antwort: (Any?) -> Unit) {
        when (m.optString("a")) {
            "status" -> antwort(status(a))
            "waechter" -> { a.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)); antwort(true) }
            "admin" -> {
                a.startActivity(Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
                    .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, ComponentName(a, Admin::class.java))
                    .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Damit Lumen nicht einfach gelöscht werden kann. Entfernen geht dann nur mit dem Antrag in Lumen."))
                antwort(true)
            }
            "filter" -> a.systemfilterStarten { ok -> antwort(ok) }
            "akku" -> {
                try { a.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.packageName))) }
                catch (e: Exception) { a.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
                antwort(true)
            }
            "vpnEinstellungen" -> { a.startActivity(Intent(Settings.ACTION_VPN_SETTINGS)); antwort(true) }
            "dnsEinstellungen" -> { a.startActivity(Intent(Settings.ACTION_WIRELESS_SETTINGS)); antwort(true) }
            else -> antwort(null)
        }
    }
}

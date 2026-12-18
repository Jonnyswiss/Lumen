package ch.jonnyswiss.lumen

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.widget.FrameLayout
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream

/** Verwaltet die WebViews (Fenster, Ansichten) so, wie die Mac-App sie über Electron anlegt. */
class Fenster(val activity: MainActivity, val root: FrameLayout) {
    val bridge = Bridge(::nachricht, ::anfrage)
    private val wcs = HashMap<Int, Wc>()
    private var fensterWc: Wc? = null
    private val weitereFenster = ArrayList<Wc>() // z. B. Einrichtung, Downloads: liegen über allem
    private var obenDp = 0.0
    private var untenDp = 0.0
    private val dichte get() = activity.resources.displayMetrics.density
    private val skripte = HashMap<String, String>()
    val webKanaele: Set<String>
    val syncKanaele: Set<String>
    private val shim: String = activity.assets.open("android/ipc-shim.js").bufferedReader().readText()

    init {
        val k = JSONObject(activity.assets.open("android/kanaele.json").bufferedReader().readText())
        webKanaele = k.getJSONArray("web").let { a -> (0 until a.length()).map { a.getString(it) }.toSet() }
        syncKanaele = k.getJSONArray("sync").let { a -> (0 until a.length()).map { a.getString(it) }.toSet() }
        root.addOnLayoutChangeListener { _, l, t, r, b, ol, ot, or, ob ->
            if (r - l != or - ol || b - t != ob - ot) groesseMelden()
        }
    }

    fun groesseMelden(erstes: Boolean = false) {
        val w = (root.width / dichte).toInt(); val h = (root.height / dichte).toInt()
        if (w <= 0 || h <= 0) return
        bridge.send(JSONObject().put("t", if (erstes) "ready" else "size").put("width", w).put("height", h))
    }

    /** Vorspann für jede Seite: Electron-Brücke + Preload der Mac-App. */
    fun preloadSkript(name: String): String = skripte.getOrPut(name) {
        val sb = StringBuilder(shim)
        sb.append("\n;(function(){if(location.host!=='${Lumen.HOST}'||window.top!==window)return;document.documentElement.classList.add('android');" +
            "const add=()=>{if(document.getElementById('lumenAndroidCss'))return;const l=document.createElement('link');l.id='lumenAndroidCss';l.rel='stylesheet';l.href='/android/android.css';(document.head||document.documentElement).appendChild(l);" +
            "const s=document.createElement('script');s.src='/android/android.js';(document.head||document.documentElement).appendChild(s);};" +
            "if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',add);else add();})();\n")
        if (name.isNotEmpty()) {
            val p = activity.assets.open("ui/$name").bufferedReader().readText()
            sb.append("\n;try{(function(require,process,module,exports){\n").append(p)
                .append("\n})(window.__lumenRequire||function(){return{}},{platform:'android',env:{},versions:{electron:'45'},argv:[],contextIsolated:false},{exports:{}},{});}catch(e){console.error('Lumen-Preload',e)}\n")
        }
        sb.toString()
    }

    // ---------- Lumen-Dateien ----------
    fun lumenDatei(wc: Wc, req: WebResourceRequest): WebResourceResponse {
        var pfad = Uri.decode(req.url.path ?: "/").trimStart('/')
        if (pfad.isEmpty()) pfad = "start.html"
        if (pfad.contains("..")) return fehlt()
        if (pfad == "webapps.js" || pfad.startsWith("__dl/")) {
            val r = bridge.request(JSONObject().put("t", "protocol").put("wc", wc.id).put("url", "lumen://app/$pfad")
                .put("headers", JSONObject(req.requestHeaders as Map<*, *>)), 10000) as? JSONObject ?: return fehlt()
            val h = HashMap<String, String>()
            r.optJSONObject("headers")?.let { o -> for (k in o.keys()) h[k] = o.getString(k) }
            val typ = (h.remove("content-type") ?: Lumen.mime(pfad)).split(";")[0]
            val body = android.util.Base64.decode(r.optString("body", ""), android.util.Base64.DEFAULT)
            return WebResourceResponse(typ, "utf-8", r.optInt("status", 200), "OK", h, ByteArrayInputStream(body))
        }
        val asset = if (pfad.startsWith("android/")) pfad else "ui/$pfad"
        if (pfad.endsWith(".html")) return try {
            // Handy-Breite und Android-Anpassungen gleich in die Seite schreiben
            var html = activity.assets.open(asset).bufferedReader().readText()
            val kopf = "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">" +
                "<link id=\"lumenAndroidCss\" rel=\"stylesheet\" href=\"/android/android.css\">"
            val i = html.indexOf("<head>", ignoreCase = true)
            html = if (i >= 0) html.substring(0, i + 6) + kopf + html.substring(i + 6) else kopf + html
            val j = html.lastIndexOf("</body>", ignoreCase = true)
            val fuss = "<script src=\"/android/android.js\"></script>"
            html = if (j >= 0) html.substring(0, j) + fuss + html.substring(j) else html + fuss
            WebResourceResponse("text/html", "utf-8", 200, "OK", mapOf("Cache-Control" to "no-cache"), ByteArrayInputStream(html.toByteArray()))
        } catch (e: Exception) { fehlt() }
        return try {
            val s = activity.assets.open(asset)
            WebResourceResponse(Lumen.mime(pfad), "utf-8", 200, "OK", mapOf("Access-Control-Allow-Origin" to Lumen.ORIGIN, "Cache-Control" to "no-cache"), s)
        } catch (e: Exception) { fehlt() }
    }
    private fun fehlt() = WebResourceResponse("text/plain", "utf-8", 404, "Not Found", mapOf(), ByteArrayInputStream("Nicht gefunden".toByteArray()))

    // ---------- Nachrichten von Node ----------
    private fun nachricht(m: JSONObject) {
        when (m.optString("t")) {
            "wc" -> wcBefehl(m, null)
            "notify" -> mitteilung(m)
            "shell" -> if (m.optString("op") == "openExternal") extern(m.optString("url"))
            "clipboard" -> (activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Lumen", m.optString("text")))
            "menu" -> menue(m)
            "app" -> when (m.optString("op")) { "quit" -> activity.beenden(); "relaunch" -> activity.neuStarten(); "focus" -> {} }
            "session" -> if (m.optString("op") == "clearStorage") { android.webkit.WebStorage.getInstance().deleteAllData(); android.webkit.CookieManager.getInstance().removeAllCookies(null) }
            "cookie" -> cookie(m)
            "android" -> activity.androidVonNode(m)
        }
    }

    private fun anfrage(m: JSONObject, antwort: (Any?) -> Unit) {
        when (m.optString("t")) {
            "wc" -> wcBefehl(m, antwort)
            "dialog" -> dialog(m, antwort)
            "biometric" -> biometrie(m.optString("reason"), antwort)
            "android" -> activity.androidAnfrage(m, antwort)
            else -> antwort(null)
        }
    }

    private fun wcBefehl(m: JSONObject, antwort: ((Any?) -> Unit)?) {
        val id = m.optInt("wc")
        if (m.optString("op") == "create") {
            val wc = Wc(id, m.optString("kind"), m.optString("preload"), m.optString("partition"), this)
            wcs[id] = wc
            when (wc.kind) {
                "window" -> if (fensterWc == null) { fensterWc = wc; root.addView(wc.web, 0, FrameLayout.LayoutParams(-1, -1)) }
                    else { weitereFenster.add(wc); root.addView(wc.web, FrameLayout.LayoutParams(-1, -1)); layout() }
                "hidden" -> root.addView(wc.web, 0, FrameLayout.LayoutParams(2, 2))
            }
            return
        }
        val wc = wcs[id] ?: run { antwort?.invoke(JSONObject().put("error", "weg")); return }
        if (BuildConfig.DEBUG || android.util.Log.isLoggable("LumenWc", android.util.Log.DEBUG) || true) android.util.Log.i("LumenWc", "${m.optString("op")} $id ${wc.kind} ${wc.preload} " + (m.optString("url").ifEmpty { m.opt("b")?.toString() ?: m.opt("v")?.toString() ?: m.optString("ch") }))
        when (m.optString("op")) {
            "loadURL" -> wc.loadURL(m.optString("url"))
            "reload" -> wc.web.reload()
            "stop" -> wc.web.stopLoading()
            "goBack" -> if (wc.web.canGoBack()) wc.web.goBack()
            "goForward" -> if (wc.web.canGoForward()) wc.web.goForward()
            "clearHistory" -> wc.web.clearHistory()
            "focus" -> wc.web.requestFocus()
            "send" -> wc.send(m.optString("ch"), m.optJSONArray("args") ?: JSONArray())
            "exec" -> wc.exec(m.optString("code")) { r -> antwort?.invoke(r) }
            "insertCSS" -> wc.insertCSS(m.optString("css"))
            "setZoom" -> wc.web.settings.textZoom = (m.optDouble("zoom", 1.0) * 100).toInt()
            "setUserAgent" -> wc.web.settings.userAgentString = m.optString("ua").replace(Regex(" (Electron|Lumen)/\\S+"), "")
            "mute" -> {}
            "print" -> {}
            "find" -> m.optString("text").let { if (it.isEmpty()) wc.web.clearMatches() else wc.web.findAllAsync(it) }
            "download" -> download(wc, m.optString("url"), "", "", "", 0)
            "attach" -> {
                if (!wc.attached) {
                    wc.attached = true
                    root.addView(wc.web, FrameLayout.LayoutParams(-1, -1))
                }
                val ord = m.optJSONArray("order")
                if (ord != null) for (i in 0 until ord.length()) wcs[ord.getInt(i)]?.let { w -> w.order = i; if (w.attached) w.web.bringToFront() }
                layout()
            }
            "detach" -> { if (wc.attached) { wc.attached = false; root.removeView(wc.web) }; layout() }
            "visible" -> { wc.visible = m.optBoolean("v"); layout() }
            "bounds" -> { wc.bounds = m.optJSONObject("b") ?: JSONObject(); layout() }
            "bg" -> farbe(m.optString("c"))?.let { wc.web.setBackgroundColor(it) }
            "show" -> { wc.shown = true; layout() }
            "hide" -> { wc.shown = false; layout() }
            "destroy" -> {
                wcs.remove(id); weitereFenster.remove(wc)
                if (wc.attached || wc.kind != "view") root.removeView(wc.web)
                wc.zerstoeren()
                layout()
            }
        }
        if (m.optString("op") != "exec") antwort?.invoke(null)
    }

    /** Am Mac liegen die Ansichten nebeneinander; auf dem Handy füllt eine Ansicht den Platz zwischen Leiste oben und unten. */
    fun layout() {
        for (wc in wcs.values) {
            if (wc.kind == "window") { wc.web.visibility = if (wc.shown || wc === fensterWc) View.VISIBLE else View.GONE; continue }
            if (wc.kind != "view" || !wc.attached) continue
            val b = wc.bounds
            val x = b.optInt("x"); val y = b.optInt("y")
            val voll = x == 0 && y == 0
            val seitenleiste = x == 0 && y > 0
            val lp = wc.web.layoutParams as? FrameLayout.LayoutParams ?: FrameLayout.LayoutParams(-1, -1)
            lp.width = -1; lp.height = -1; lp.gravity = Gravity.TOP
            if (voll) { lp.topMargin = 0; lp.bottomMargin = 0 } else { lp.topMargin = (obenDp * dichte).toInt(); lp.bottomMargin = (untenDp * dichte).toInt() }
            wc.web.layoutParams = lp
            wc.web.visibility = if (wc.visible && !seitenleiste && !(b.optInt("width") == 0 && b.length() > 0)) View.VISIBLE else View.GONE
        }
        for (wf in weitereFenster) if (wf.shown) wf.web.bringToFront()
    }

    fun insets(oben: Double, unten: Double) {
        if (oben == obenDp && unten == untenDp) return
        obenDp = oben; untenDp = unten; layout()
    }

    /** Was gerade vorne zu sehen ist (für die Zurück-Taste). */
    fun vorne(): Wc? = wcs.values.filter { it.kind == "view" && it.attached && it.web.visibility == View.VISIBLE }.maxByOrNull { root.indexOfChild(it.web) }

    fun zurueck(): Boolean {
        weitereFenster.lastOrNull { it.shown }?.let { if (it.web.canGoBack()) it.web.goBack(); return true }
        val v = vorne() ?: return false
        val fw = fensterWc ?: return false
        if (v.preload == "ui-preload.js" && v.bounds.optInt("x") > 0) {
            bridge.requestAsync(JSONObject().put("t", "invoke").put("wc", fw.id).put("ch", "ui").put("args", JSONArray().put("closeToBrowser"))) {}
            return true
        }
        if (v.preload == "content-preload.js" && v.web.canGoBack()) { v.web.goBack(); return true }
        return false
    }

    fun absturz(wc: Wc) {
        Log.w("Lumen", "WebView abgestürzt: ${wc.id} ${wc.url}")
        bridge.send(JSONObject().put("t", "wcEvent").put("wc", wc.id).put("name", "render-process-gone").put("args", JSONArray().put(JSONObject().put("reason", "crashed"))))
        activity.neuStarten()
    }

    // ---------- Mitteilungen, Dialoge ----------
    private fun mitteilung(m: JSONObject) {
        val nm = activity.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel("lumen") == null) nm.createNotificationChannel(NotificationChannel("lumen", "Lumen", NotificationManager.IMPORTANCE_DEFAULT))
        if (m.optString("op") == "close") { NotificationManagerCompat.from(activity).cancel(m.optString("id").hashCode()); return }
        if (ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && android.os.Build.VERSION.SDK_INT >= 33) return
        val pi = PendingIntent.getActivity(activity, 0, Intent(activity, MainActivity::class.java).putExtra("mitteilung", m.optString("id")).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(activity, "lumen").setSmallIcon(R.drawable.ic_mitteilung)
            .setContentTitle(m.optString("title")).setContentText(m.optString("body"))
            .setStyle(NotificationCompat.BigTextStyle().bigText(m.optString("body")))
            .setAutoCancel(true).setContentIntent(pi).setSilent(m.optBoolean("silent")).build()
        NotificationManagerCompat.from(activity).notify(m.optString("id").hashCode(), n)
    }

    private fun menue(m: JSONObject) {
        val items = m.optJSONArray("items") ?: return
        val namen = (0 until items.length()).map { items.getJSONObject(it).let { o -> (if (o.optBoolean("checked")) "✓ " else "") + o.optString("label") } }
        if (namen.isEmpty()) return
        AlertDialog.Builder(activity).setItems(namen.toTypedArray()) { _, i ->
            bridge.send(JSONObject().put("t", "menu").put("id", m.optString("id")).put("i", i))
        }.show()
    }

    private fun dialog(m: JSONObject, antwort: (Any?) -> Unit) {
        val o = m.optJSONObject("o") ?: JSONObject()
        when (m.optString("op")) {
            "message" -> {
                val knoepfe = o.optJSONArray("buttons")?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: listOf("OK")
                val b = AlertDialog.Builder(activity).setTitle(o.optString("message")).setCancelable(true)
                var fertig = false
                val gib = { i: Int -> if (!fertig) { fertig = true; antwort(JSONObject().put("response", i)) } }
                if (knoepfe.size <= 3) {
                    if (o.optString("detail").isNotEmpty()) b.setMessage(o.optString("detail"))
                    b.setPositiveButton(knoepfe[0]) { _, _ -> gib(0) }
                    if (knoepfe.size > 1) b.setNegativeButton(knoepfe[1]) { _, _ -> gib(1) }
                    if (knoepfe.size > 2) b.setNeutralButton(knoepfe[2]) { _, _ -> gib(2) }
                } else b.setItems(knoepfe.toTypedArray()) { _, i -> gib(i) }
                b.setOnCancelListener { gib(if (o.has("cancelId")) o.optInt("cancelId") else knoepfe.size - 1) }
                b.show()
            }
            "open", "save" -> activity.dateiDialog(m.optString("op"), o, antwort)
            else -> antwort(null)
        }
    }

    private fun biometrie(grund: String, antwort: (Any?) -> Unit) {
        val bm = BiometricManager.from(activity)
        val arten = BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (bm.canAuthenticate(arten) != BiometricManager.BIOMETRIC_SUCCESS) { antwort(JSONObject().put("ok", false)); return }
        val p = BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { antwort(JSONObject().put("ok", true)) }
            override fun onAuthenticationError(code: Int, msg: CharSequence) { antwort(JSONObject().put("ok", false)) }
        })
        p.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle("Lumen").setSubtitle(grund.ifEmpty { "Bitte bestätigen" }).setAllowedAuthenticators(arten).build())
    }

    private fun cookie(m: JSONObject) {
        val cm = android.webkit.CookieManager.getInstance()
        when (m.optString("op")) {
            "set" -> m.optJSONObject("c")?.let { c ->
                val teile = StringBuilder("${c.optString("name")}=${c.optString("value")}")
                if (c.has("domain")) teile.append("; Domain=").append(c.optString("domain"))
                teile.append("; Path=").append(c.optString("path", "/"))
                if (c.has("expirationDate")) teile.append("; Max-Age=").append((c.optDouble("expirationDate") - System.currentTimeMillis() / 1000.0).toLong())
                if (c.optBoolean("secure")) teile.append("; Secure")
                cm.setCookie(c.optString("url"), teile.toString())
            }
            "remove" -> cm.setCookie(m.optString("url"), "${m.optString("name")}=; Max-Age=0")
        }
    }

    // ---------- Weiteres ----------
    /** Nur Mail, Telefon, SMS und Karten öffnen andere Apps. Webseiten bleiben immer im geschützten Lumen-Browser. */
    fun extern(u: String) {
        val s = Uri.parse(u).scheme ?: return
        if (s !in setOf("mailto", "tel", "sms", "geo")) return
        try { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))) } catch (e: Exception) { Toast.makeText(activity, "Keine App dafür gefunden.", Toast.LENGTH_SHORT).show() }
    }

    fun download(wc: Wc, url: String, ua: String, cd: String, mime: String, len: Long) {
        bridge.requestAsync(JSONObject().put("t", "download").put("wc", wc.id).put("url", url).put("cd", cd).put("mime", mime).put("len", len)) { r ->
            if ((r as? JSONObject)?.optBoolean("ok") != true) Toast.makeText(activity, "Downloads kommen in einer nächsten Version.", Toast.LENGTH_SHORT).show()
        }
    }

    fun erlaubnis(wc: Wc, art: String, origin: String, cb: (Boolean) -> Unit) {
        bridge.requestAsync(JSONObject().put("t", "permission").put("wc", wc.id).put("perm", art).put("url", Lumen.toNode(wc.url))) { r ->
            val ok = (r as? JSONObject)?.optBoolean("ok") == true
            if (!ok) { cb(false); return@requestAsync }
            val perms = if (art == "geolocation") arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
                else arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)
            activity.rechte(perms, cb)
        }
    }

    fun dateiWaehlen(cb: ValueCallback<Array<Uri>>, params: WebChromeClient.FileChooserParams): Boolean = activity.dateiWaehlen(cb, params)

    private var vollbildCb: WebChromeClient.CustomViewCallback? = null
    private var vollbildView: View? = null
    fun vollbild(v: View, cb: WebChromeClient.CustomViewCallback) {
        vollbildView = v; vollbildCb = cb
        root.addView(v, FrameLayout.LayoutParams(-1, -1))
    }
    fun vollbildEnde() { vollbildView?.let { root.removeView(it) }; vollbildView = null; vollbildCb = null }
    fun vollbildAktiv() = vollbildView != null
    fun vollbildSchliessen() { vollbildCb?.onCustomViewHidden(); vollbildEnde() }

    /** Befehle der Android-Ergänzungen in Lumen-Seiten (android.js). */
    fun androidBefehl(wc: Wc, m: JSONObject, antwort: (Any?) -> Unit) {
        when (m.optString("a")) {
            "zurueck" -> { if (!zurueck()) activity.moveTaskToBack(true); antwort(true) }
            else -> activity.androidVonSeite(wc, m, antwort)
        }
    }

    /** Electron-Farbe (#rgb, #rrggbb oder #rrggbbaa) in eine Android-Farbe umwandeln. */
    private fun farbe(c: String): Int? {
        val h = c.removePrefix("#")
        return try {
            when (h.length) {
                3 -> android.graphics.Color.parseColor("#" + h.map { "$it$it" }.joinToString(""))
                6 -> android.graphics.Color.parseColor("#$h")
                8 -> android.graphics.Color.parseColor("#" + h.substring(6) + h.substring(0, 6))
                else -> null
            }
        } catch (e: Exception) { null }
    }

    fun allesZerstoeren() { for (wc in wcs.values) wc.zerstoeren(); wcs.clear() }
}

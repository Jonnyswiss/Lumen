package ch.jonnyswiss.lumen

import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.FileObserver
import android.os.Process
import android.provider.OpenableColumns
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import kotlin.system.exitProcess

class MainActivity : AppCompatActivity() {
    lateinit var fenster: Fenster
    private lateinit var root: FrameLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true)
        if (NodeRunner.laeuft) {
            // Android hat die Ansicht neu erstellt, Node hängt aber noch an der alten Verbindung: Lumen sauber neu starten
            startActivity(Intent(this, MainActivity::class.java).setData(intent?.data).setAction(intent?.action)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
            Process.killProcess(Process.myPid())
            return
        }
        root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor("#fbf4e8"))
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val s = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(s.left, s.top, s.right, maxOf(s.bottom, ime.bottom))
            insets
        }
        fenster = Fenster(this, root)
        fenster.bridge.start {
            root.post { fenster.groesseMelden(erstes = true) }
            intent?.let { neuerIntent(it) }
        }
        NodeRunner.start(this, fenster.bridge.port, fenster.bridge.token, Schluessel.hex(this))

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (fenster.vollbildAktiv()) { fenster.vollbildSchliessen(); return }
                if (!fenster.zurueck()) moveTaskToBack(true)
            }
        })
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            rechte(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS)) {}
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        neuerIntent(intent)
    }

    private fun neuerIntent(i: Intent) {
        i.getStringExtra("mitteilung")?.let { fenster.bridge.send(JSONObject().put("t", "notifyClick").put("id", it)) }
        val d = i.data
        if (i.action == Intent.ACTION_VIEW && d != null && (d.scheme == "http" || d.scheme == "https"))
            fenster.bridge.send(JSONObject().put("t", "appEvent").put("name", "open-url").put("url", d.toString()))
        if (i.action == Intent.ACTION_SEND) i.getStringExtra(Intent.EXTRA_TEXT)?.let { t ->
            Regex("https?://\\S+").find(t)?.value?.let { fenster.bridge.send(JSONObject().put("t", "appEvent").put("name", "open-url").put("url", it)) }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        if (!::fenster.isInitialized) return
        if (!isChangingConfigurations) {
            // Node läuft im selben Prozess und lässt sich nicht neu starten: Lumen beim nächsten Öffnen frisch starten
            fenster.bridge.send(JSONObject().put("t", "appEvent").put("name", "before-quit"))
            fenster.allesZerstoeren()
            Process.killProcess(Process.myPid())
        }
    }

    fun beenden() { finishAndRemoveTask(); exitProcess(0) }
    fun neuStarten() {
        val i = packageManager.getLaunchIntentForPackage(packageName)!!.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        startActivity(i); exitProcess(0)
    }

    // ---------- Rechte ----------
    private var rechteCb: ((Boolean) -> Unit)? = null
    private val rechteAnfrage = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        rechteCb?.invoke(r.values.any { it }); rechteCb = null
    }
    fun rechte(perms: Array<String>, cb: (Boolean) -> Unit) {
        if (perms.any { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }) { cb(true); return }
        rechteCb = cb; rechteAnfrage.launch(perms)
    }

    // ---------- Dateien ----------
    private var dateiCb: ValueCallback<Array<Uri>>? = null
    private val dateiAuswahl = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val cb = dateiCb; dateiCb = null
        cb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data))
    }
    fun dateiWaehlen(cb: ValueCallback<Array<Uri>>, params: WebChromeClient.FileChooserParams): Boolean {
        dateiCb?.onReceiveValue(null)
        dateiCb = cb
        return try { dateiAuswahl.launch(params.createIntent()); true } catch (e: Exception) { dateiCb = null; false }
    }

    // Electron-Dialoge «Öffnen» und «Sichern» über die Android-Dateiauswahl
    private var dialogAntwort: ((Any?) -> Unit)? = null
    private var sichernDatei: File? = null
    private var beobachter: FileObserver? = null
    private val oeffnen = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val a = dialogAntwort; dialogAntwort = null
        if (uri == null) { a?.invoke(JSONObject().put("canceled", true).put("filePaths", JSONArray())); return@registerForActivityResult }
        val name = contentResolver.query(uri, null, null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(c.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)) else null } ?: "Datei"
        val ziel = File(File(cacheDir, "geoeffnet").apply { mkdirs() }, name.replace("/", "_"))
        contentResolver.openInputStream(uri)?.use { i -> ziel.outputStream().use { o -> i.copyTo(o) } }
        a?.invoke(JSONObject().put("canceled", false).put("filePaths", JSONArray().put(ziel.absolutePath)))
    }
    private val sichern = registerForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
        val a = dialogAntwort; dialogAntwort = null
        if (uri == null) { a?.invoke(JSONObject().put("canceled", true)); return@registerForActivityResult }
        val tmp = File(File(cacheDir, "sichern").apply { mkdirs() }, System.currentTimeMillis().toString() + "-" + (sichernDatei?.name ?: "datei"))
        // Lumen schreibt die Datei; sobald sie fertig ist, kommt sie an den gewählten Ort
        beobachter?.stopWatching()
        beobachter = object : FileObserver(tmp.parentFile!!, CLOSE_WRITE or MOVED_TO) {
            override fun onEvent(event: Int, path: String?) {
                if (path != tmp.name) return
                try { contentResolver.openOutputStream(uri, "wt")?.use { o -> tmp.inputStream().use { it.copyTo(o) } } } catch (e: Exception) { }
                tmp.delete(); stopWatching()
            }
        }.also { it.startWatching() }
        a?.invoke(JSONObject().put("canceled", false).put("filePath", tmp.absolutePath))
    }
    fun dateiDialog(op: String, o: JSONObject, antwort: (Any?) -> Unit) {
        dialogAntwort?.invoke(JSONObject().put("canceled", true).put("filePaths", JSONArray()))
        dialogAntwort = antwort
        if (op == "open") {
            val typen = ArrayList<String>()
            o.optJSONArray("filters")?.let { f -> for (i in 0 until f.length()) f.getJSONObject(i).optJSONArray("extensions")?.let { e -> for (j in 0 until e.length()) typen.add(mimeVon(e.getString(j))) } }
            oeffnen.launch(if (typen.isEmpty() || typen.contains("*/*")) arrayOf("*/*") else typen.distinct().toTypedArray())
        } else {
            val name = File(o.optString("defaultPath", "Lumen")).name.ifEmpty { "Lumen" }
            sichernDatei = File(name)
            sichern.launch(name)
        }
    }
    private fun mimeVon(ext: String) = when (ext.lowercase()) {
        "pdf" -> "application/pdf"; "json" -> "application/json"; "txt" -> "text/plain"; "png" -> "image/png"; "jpg", "jpeg" -> "image/jpeg"
        "*" -> "*/*"; else -> "*/*"
    }

    // ---------- Android-eigene Teile (App-Sperren, Systemfilter, Löschschutz) ----------
    fun androidVonNode(m: JSONObject) = Schutz.vonNode(this, m)
    fun androidAnfrage(m: JSONObject, antwort: (Any?) -> Unit) = Schutz.anfrage(this, m, antwort)
    fun androidVonSeite(wc: Wc, m: JSONObject, antwort: (Any?) -> Unit) = Schutz.vonSeite(this, wc, m, antwort)

    private var vpnCb: ((Boolean) -> Unit)? = null
    private val vpnFrage = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val ok = r.resultCode == RESULT_OK
        if (ok) { Schutz.prefs(this).edit().putBoolean("filterGewollt", true).apply(); Systemfilter.starten(this) }
        vpnCb?.invoke(ok); vpnCb = null
    }
    fun systemfilterStarten(cb: (Boolean) -> Unit) {
        val i = android.net.VpnService.prepare(this)
        if (i == null) { Schutz.prefs(this).edit().putBoolean("filterGewollt", true).apply(); Systemfilter.starten(this); cb(true); return }
        vpnCb = cb; vpnFrage.launch(i)
    }
}

package ch.jonnyswiss.lumen

import android.content.Context
import android.util.Log
import java.io.File

/** Packt die Node-Dateien aus (nur nach einem Update) und startet Node in einem eigenen Thread. */
object NodeRunner {
    init {
        System.loadLibrary("node")
        System.loadLibrary("lumen-node")
    }

    @JvmStatic external fun startNode(args: Array<String>): Int

    @Volatile private var gestartet = false

    fun auspacken(ctx: Context): File {
        val ziel = File(ctx.filesDir, "node")
        val stand = File(ziel, ".stand")
        val neu = BuildConfig.VERSION_NAME + "-" + BuildConfig.VERSION_CODE + "-" + ctx.packageManager.getPackageInfo(ctx.packageName, 0).lastUpdateTime
        if (stand.exists() && stand.readText() == neu) return ziel
        ziel.deleteRecursively()
        ziel.mkdirs()
        val liste = ctx.assets.open("node/dateien.txt").bufferedReader().readLines().filter { it.isNotBlank() }
        for (rel in liste) {
            val f = File(ziel, rel)
            f.parentFile?.mkdirs()
            ctx.assets.open("node/$rel").use { i -> f.outputStream().use { o -> i.copyTo(o) } }
        }
        stand.writeText(neu)
        return ziel
    }

    fun start(ctx: Context, port: Int, token: String, safeKey: String) {
        if (gestartet) return
        gestartet = true
        val dir = auspacken(ctx)
        val daten = File(ctx.filesDir, "lumen").apply { mkdirs() }
        File(ctx.cacheDir, "tmp").mkdirs()
        val t = Thread(null, {
            val code = startNode(arrayOf("node", "--icu-data-dir=" + File(dir, "icu").absolutePath, File(dir, "start.js").absolutePath, port.toString(), token, daten.absolutePath, BuildConfig.VERSION_NAME, safeKey))
            Log.w("Lumen", "Node beendet: $code")
        }, "lumen-node", 16L * 1024 * 1024)
        t.isDaemon = true
        t.start()
    }
}

package ch.jonnyswiss.lumen

import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.SecureRandom
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

/**
 * Verbindung zu Node (der Mac-Logik von Lumen): lokale Socket-Verbindung nur auf 127.0.0.1,
 * geschützt mit einem zufälligen Geheimwort. Jede Zeile ist ein JSON-Objekt.
 */
class Bridge(private val onMessage: (JSONObject) -> Unit, private val onRequest: (JSONObject, (Any?) -> Unit) -> Unit) {
    private val server = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))
    val port: Int get() = server.localPort
    val token: String = ByteArray(24).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
    private val main = Handler(Looper.getMainLooper())
    private val lock = Any()
    private var out: BufferedWriter? = null
    private val vorher = ArrayList<String>()
    private val pending = ConcurrentHashMap<Int, CompletableFuture<Any?>>()
    private val async = ConcurrentHashMap<Int, (Any?) -> Unit>()
    private val ids = AtomicInteger(1)
    @Volatile var verbunden = false; private set

    fun start(onConnected: () -> Unit) {
        thread(name = "lumen-bridge", isDaemon = true) {
            var sock: Socket
            while (true) {
                sock = server.accept()
                val r = BufferedReader(InputStreamReader(sock.getInputStream(), Charsets.UTF_8))
                val hello = try { JSONObject(r.readLine() ?: "") } catch (e: Exception) { null }
                if (hello?.optString("token") == token) {
                    synchronized(lock) {
                        out = BufferedWriter(OutputStreamWriter(sock.getOutputStream(), Charsets.UTF_8))
                        for (z in vorher) out!!.write(z)
                        vorher.clear(); out!!.flush()
                    }
                    verbunden = true
                    server.close()
                    main.post(onConnected)
                    lesen(r)
                    break
                } else sock.close()
            }
        }
    }

    private fun lesen(r: BufferedReader) {
        while (true) {
            val z = try { r.readLine() } catch (e: Exception) { null } ?: break
            val m = try { JSONObject(z) } catch (e: Exception) { continue }
            when {
                m.optString("t") == "reply" -> {
                    val id = m.optInt("id")
                    val v = if (m.isNull("value")) null else m.opt("value")
                    pending.remove(id)?.complete(v)
                    async.remove(id)?.let { cb -> main.post { cb(v) } }
                }
                m.has("rid") -> {
                    val rid = m.getInt("rid")
                    main.post { onRequest(m) { v -> send(JSONObject().put("t", "answer").put("rid", rid).put("value", v ?: JSONObject.NULL)) } }
                }
                else -> main.post { onMessage(m) }
            }
        }
        Log.w("Lumen", "Verbindung zu Node beendet")
        verbunden = false
    }

    // Schreiben läuft in einem eigenen Thread (Android verbietet Netzwerk auf dem Hauptthread)
    private val schlange = java.util.concurrent.LinkedBlockingQueue<String>()
    private val schreiber = thread(name = "lumen-bridge-schreiben", isDaemon = true) {
        while (true) {
            val z = schlange.take()
            synchronized(lock) {
                val w = out
                if (w == null) vorher.add(z)
                else try { w.write(z); if (schlange.isEmpty()) w.flush() } catch (e: Exception) { Log.w("Lumen", "Senden fehlgeschlagen", e) }
            }
        }
    }

    fun send(o: JSONObject) { schlange.put(o.toString() + "\n") }

    /** Wartet auf die Antwort (nie auf dem Hauptthread lange benutzen). */
    fun request(o: JSONObject, timeoutMs: Long = 5000): Any? {
        if (!verbunden) return null
        val id = ids.getAndIncrement()
        val f = CompletableFuture<Any?>()
        pending[id] = f
        send(o.put("id", id))
        return try { f.get(timeoutMs, TimeUnit.MILLISECONDS) } catch (e: Exception) { pending.remove(id); null }
    }

    fun requestAsync(o: JSONObject, cb: (Any?) -> Unit) {
        val id = ids.getAndIncrement()
        async[id] = cb
        send(o.put("id", id))
    }
}

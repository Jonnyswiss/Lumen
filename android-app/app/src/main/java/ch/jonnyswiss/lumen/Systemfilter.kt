package ch.jonnyswiss.lumen

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.provider.Settings
import android.util.Log
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.Executors

/**
 * Systemfilter: ein «VPN», das nur auf dem Handy läuft und nur die Namensauflösung (DNS) prüft –
 * wie die Sperrliste in /etc/hosts am Mac. So sind gesperrte Seiten auch in anderen Apps gesperrt.
 * Es geht nichts an einen Lumen-Server; erlaubte Anfragen gehen an den DNS-Server des Netzes.
 */
class Systemfilter : VpnService() {
    companion object {
        @Volatile var laeuft = false
        private const val DNS_IP = "10.111.222.53"
        private var instanz: Systemfilter? = null
        private var liste: LongArray = LongArray(0)
        private var listeErweitert = false
        private var stichwoerter: Regex? = null

        fun einstellungenGeaendert(ctx: Context) {
            val c = Schutz.cfg(ctx)
            if (c.enabled && c.systemWide && prepare(ctx) == null && !laeuft) starten(ctx)
            if ((!c.enabled || !c.systemWide) && laeuft) instanz?.stoppen()
            if (c.roh.optBoolean("blockExtended") != listeErweitert) liste = LongArray(0)
        }

        fun starten(ctx: Context) {
            val i = Intent(ctx, Systemfilter::class.java)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }

        /** Ist «Privates DNS» fest eingestellt? Dann ginge die Namensauflösung am Filter vorbei. */
        fun privatesDnsFest(ctx: Context): Boolean = try {
            Settings.Global.getString(ctx.contentResolver, "private_dns_mode") == "hostname"
        } catch (e: Exception) { false }

        private fun hash(s: String): Long {
            var h = -0x340d631b7bdddcdbL
            for (ch in s) { h = h xor ch.code.toLong(); h *= 0x100000001b3L }
            return h
        }
    }

    private var tun: ParcelFileDescriptor? = null
    private val pool = Executors.newFixedThreadPool(6)
    @Volatile private var aktiv = false

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        vordergrund()
        if (aktiv) return START_STICKY
        instanz = this
        try {
            val b = Builder().setSession("Lumen-Filter").addAddress("10.111.222.1", 32).addDnsServer(DNS_IP).addRoute(DNS_IP, 32).setBlocking(true)
            try { b.addDisallowedApplication(packageName) } catch (e: Exception) { }
            tun = b.establish()
        } catch (e: Exception) { Log.w("Lumen", "Systemfilter", e) }
        if (tun == null) { stopSelf(); return START_NOT_STICKY }
        aktiv = true; laeuft = true
        Thread({ schleife() }, "lumen-filter").start()
        return START_STICKY
    }

    private fun vordergrund() {
        val nm = getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel("filter") == null) nm.createNotificationChannel(NotificationChannel("filter", "Lumen-Filter", NotificationManager.IMPORTANCE_MIN))
        val pi = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val n = Notification.Builder(this, "filter").setSmallIcon(R.drawable.ic_mitteilung).setContentTitle("Lumen-Filter ist aktiv")
            .setContentText("Gesperrte Seiten sind auch in anderen Apps gesperrt.").setContentIntent(pi).setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(7, n)
    }

    fun stoppen() {
        aktiv = false; laeuft = false
        try { tun?.close() } catch (e: Exception) { }
        tun = null
        stopForeground(STOP_FOREGROUND_REMOVE); stopSelf()
    }

    override fun onRevoke() {
        Schutz.prefs(this).edit().putLong("filterAus", System.currentTimeMillis()).apply()
        stoppen()
    }

    override fun onDestroy() { aktiv = false; laeuft = false; instanz = null; super.onDestroy() }

    // ---------- Liste ----------
    private fun listeLaden() {
        val c = Schutz.cfg(this)
        val erw = c.roh.optBoolean("blockExtended")
        if (liste.isNotEmpty() && erw == listeErweitert) return
        val dir = File(filesDir, "node/mac/data")
        val l = ArrayList<Long>(if (erw) 960000 else 48000)
        for (name in if (erw) listOf("domains.txt", "domains_extended.txt") else listOf("domains.txt")) {
            try { File(dir, name).forEachLine { z -> val t = z.trim(); if (t.isNotEmpty()) l.add(hash(t)) } } catch (e: Exception) { }
        }
        liste = l.toLongArray().also { it.sort() }
        listeErweitert = erw
        if (stichwoerter == null) try {
            val f = File(filesDir, "node/mac/lib/filter.js").readText()
            Regex("const KEYWORDS = /(.+)/;").find(f)?.groupValues?.get(1)?.let { stichwoerter = Regex(it) }
        } catch (e: Exception) { }
    }

    private fun inListe(host: String, l: List<String>) = l.any { host == it || host.endsWith(".$it") }

    /** null = erlauben, sonst Antwort-Art */
    private fun urteil(nameRoh: String): String? {
        val c = Schutz.cfg(this)
        if (!c.enabled) return null
        val name = nameRoh.lowercase().trimEnd('.').removePrefix("www.")
        val erlaubt = c.roh.optJSONArray("allowlist")?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList()
        if (inListe(name, erlaubt)) return null
        val eigene = c.roh.optJSONArray("blocklist")?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList()
        if (inListe(name, eigene)) return "sperren"
        if (c.roh.optBoolean("blockKeywords", true) && stichwoerter?.containsMatchIn(name) == true) return "sperren"
        if (c.roh.optBoolean("blockDomains", true)) {
            val teile = name.split('.')
            for (i in 0 until teile.size - 1) if (liste.binarySearch(hash(teile.subList(i, teile.size).joinToString("."))) >= 0) return "sperren"
        }
        if (c.roh.optBoolean("safeSearch", true)) {
            if (Regex("^google\\.[a-z.]+$").matches(name)) return "216.239.38.120" // forcesafesearch.google.com
            if (Regex("^(m\\.)?youtube\\.com$|^youtube-nocookie\\.com$|^youtubei\\.googleapis\\.com$|^youtube\\.googleapis\\.com$").matches(name)) return "216.239.38.119" // restrictmoderate.youtube.com
            if (name == "bing.com") return "204.79.197.220" // strict.bing.com
        }
        return null
    }

    // ---------- Pakete ----------
    private fun upstream(): List<InetAddress> {
        val cm = getSystemService(ConnectivityManager::class.java)
        val l = ArrayList<InetAddress>()
        for (n in cm.allNetworks) {
            val caps = cm.getNetworkCapabilities(n) ?: continue
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue
            cm.getLinkProperties(n)?.dnsServers?.filter { it is java.net.Inet4Address }?.let { l.addAll(it) }
        }
        if (l.isEmpty()) l.add(InetAddress.getByName("9.9.9.9"))
        return l
    }

    private fun schleife() {
        listeLaden()
        val fd = tun ?: return
        val ein = FileInputStream(fd.fileDescriptor)
        val aus = FileOutputStream(fd.fileDescriptor)
        val buf = ByteArray(32767)
        while (aktiv) {
            val n = try { ein.read(buf) } catch (e: Exception) { break }
            if (n <= 28) continue
            val p = buf.copyOf(n)
            if ((p[0].toInt() shr 4) != 4 || p[9].toInt() != 17) continue
            val ihl = (p[0].toInt() and 0xf) * 4
            val dport = ((p[ihl + 2].toInt() and 0xff) shl 8) or (p[ihl + 3].toInt() and 0xff)
            if (dport != 53) continue
            val dns = p.copyOfRange(ihl + 8, n)
            pool.execute { bearbeiten(p, ihl, dns, aus) }
        }
    }

    private fun bearbeiten(p: ByteArray, ihl: Int, dns: ByteArray, aus: FileOutputStream) {
        val frage = frageLesen(dns) ?: return
        val u = urteil(frage.first)
        val antwort: ByteArray? = when {
            u == "sperren" -> antwortBauen(dns, frage, null, true)
            u != null -> antwortBauen(dns, frage, if (frage.second == 1) InetAddress.getByName(u).address else null, false)
            else -> weiterleiten(dns)
        }
        if (antwort != null) synchronized(aus) { try { aus.write(paket(p, ihl, antwort)) } catch (e: Exception) { } }
    }

    private fun weiterleiten(dns: ByteArray): ByteArray? {
        for (server in upstream()) {
            try {
                DatagramSocket().use { s ->
                    protect(s); s.soTimeout = 4000
                    s.send(DatagramPacket(dns, dns.size, server, 53))
                    val r = ByteArray(4096); val dp = DatagramPacket(r, r.size)
                    s.receive(dp)
                    return r.copyOf(dp.length)
                }
            } catch (e: Exception) { }
        }
        return null
    }

    /** Name und Typ der ersten Frage; Ende der Frage im Paket. */
    private fun frageLesen(d: ByteArray): Triple<String, Int, Int>? {
        if (d.size < 12) return null
        var i = 12; val teile = ArrayList<String>()
        while (i < d.size) {
            val len = d[i].toInt() and 0xff
            if (len == 0) { i++; break }
            if (len > 63 || i + 1 + len > d.size) return null
            teile.add(String(d, i + 1, len, Charsets.US_ASCII)); i += 1 + len
        }
        if (i + 4 > d.size) return null
        val typ = ((d[i].toInt() and 0xff) shl 8) or (d[i + 1].toInt() and 0xff)
        return Triple(teile.joinToString("."), typ, i + 4)
    }

    private fun antwortBauen(q: ByteArray, f: Triple<String, Int, Int>, ip: ByteArray?, gesperrt: Boolean): ByteArray {
        val kopf = q.copyOfRange(0, f.third)
        kopf[2] = (0x81 or (q[2].toInt() and 0x01)).toByte() // Antwort, Rekursion gewünscht wie Frage
        kopf[3] = (if (gesperrt) 0x83 else 0x80).toByte()  // Rekursion verfügbar; gesperrt = «gibt es nicht»
        kopf[4] = 0; kopf[5] = 1
        kopf[6] = 0; kopf[7] = if (ip != null) 1 else 0
        kopf[8] = 0; kopf[9] = 0; kopf[10] = 0; kopf[11] = 0
        if (ip == null) return kopf
        val rr = byteArrayOf(0xc0.toByte(), 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4) + ip
        return kopf + rr
    }

    /** UDP/IPv4-Antwortpaket: Absender und Empfänger vertauscht. */
    private fun paket(frage: ByteArray, ihl: Int, daten: ByteArray): ByteArray {
        val gesamt = 20 + 8 + daten.size
        val r = ByteArray(gesamt)
        r[0] = 0x45; r[2] = (gesamt shr 8).toByte(); r[3] = gesamt.toByte(); r[6] = 0x40; r[8] = 64; r[9] = 17
        System.arraycopy(frage, 16, r, 12, 4); System.arraycopy(frage, 12, r, 16, 4)
        var sum = 0
        for (i in 0 until 20 step 2) sum += ((r[i].toInt() and 0xff) shl 8) or (r[i + 1].toInt() and 0xff)
        while (sum shr 16 != 0) sum = (sum and 0xffff) + (sum shr 16)
        val cs = sum.inv() and 0xffff
        r[10] = (cs shr 8).toByte(); r[11] = cs.toByte()
        r[20] = frage[ihl + 2]; r[21] = frage[ihl + 3]; r[22] = frage[ihl]; r[23] = frage[ihl + 1]
        val ul = 8 + daten.size
        r[24] = (ul shr 8).toByte(); r[25] = ul.toByte()
        System.arraycopy(daten, 0, r, 28, daten.size)
        return r
    }
}

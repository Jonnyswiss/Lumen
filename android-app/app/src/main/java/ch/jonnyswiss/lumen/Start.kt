package ch.jonnyswiss.lumen

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.VpnService

/** Nach dem Neustart des Handys oder einem Update: Systemfilter wieder einschalten. */
class Start : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val c = Schutz.cfg(context)
        if (c.enabled && c.systemWide && VpnService.prepare(context) == null && Schutz.prefs(context).getBoolean("filterGewollt", false))
            try { Systemfilter.starten(context) } catch (e: Exception) { }
    }
}

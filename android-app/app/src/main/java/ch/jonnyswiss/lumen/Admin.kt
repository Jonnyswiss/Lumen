package ch.jonnyswiss.lumen

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

/** Geräteadministrator: solange aktiv, lässt sich Lumen nicht einfach deinstallieren. */
class Admin : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
        "Lumen schützt dich. Zum Entfernen stelle bitte in Lumen unter Einstellungen den Antrag."

    override fun onDisabled(context: Context, intent: Intent) {
        Schutz.prefs(context).edit().putLong("adminAus", System.currentTimeMillis()).apply()
    }
}

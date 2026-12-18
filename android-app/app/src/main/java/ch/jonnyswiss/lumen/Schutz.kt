package ch.jonnyswiss.lumen

import org.json.JSONObject

/** App-Sperren, Zeitlimits, Systemfilter und Löschschutz auf Android (folgt in Phase 2). */
object Schutz {
    fun vonNode(a: MainActivity, m: JSONObject) {}
    fun anfrage(a: MainActivity, m: JSONObject, antwort: (Any?) -> Unit) = antwort(null)
    fun vonSeite(a: MainActivity, wc: Wc, m: JSONObject) {}
}

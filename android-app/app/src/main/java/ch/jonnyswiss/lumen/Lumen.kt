package ch.jonnyswiss.lumen

/** Lumen-Seiten heissen am Mac lumen://app/…; auf Android laufen sie unter einer eigenen, nur lokal bedienten Adresse. */
object Lumen {
    const val HOST = "app.lumen.internal"
    const val ORIGIN = "https://$HOST"
    const val BASE = "https://$HOST/"
    private const val MAC = "lumen://app/"

    fun toWeb(u: String): String = if (u.startsWith(MAC)) BASE + u.substring(MAC.length) else u
    fun toNode(u: String): String = if (u.startsWith(BASE)) MAC + u.substring(BASE.length) else u

    private val BILD = Regex("\\.(jpe?g|png|gif|webp|bmp|avif|svg|ico)(\\?|$)", RegexOption.IGNORE_CASE)
    private val MEDIEN = Regex("\\.(mp4|m4v|mov|webm|mkv|m3u8|mp3|m4a|ogg|wav)(\\?|$)", RegexOption.IGNORE_CASE)
    private val SKRIPT = Regex("\\.m?js(\\?|$)", RegexOption.IGNORE_CASE)
    private val STIL = Regex("\\.css(\\?|$)", RegexOption.IGNORE_CASE)
    private val SCHRIFT = Regex("\\.(woff2?|ttf|otf)(\\?|$)", RegexOption.IGNORE_CASE)

    /** Art der Anfrage erraten (Android verrät sie nicht direkt). */
    fun typVon(url: String, accept: String): String = when {
        accept.startsWith("text/html") -> "subFrame"
        accept.startsWith("image/") || BILD.containsMatchIn(url) -> "image"
        accept.startsWith("text/css") || STIL.containsMatchIn(url) -> "stylesheet"
        SKRIPT.containsMatchIn(url) -> "script"
        SCHRIFT.containsMatchIn(url) -> "font"
        MEDIEN.containsMatchIn(url) -> "media"
        else -> "xhr"
    }

    fun mime(pfad: String): String = when (pfad.substringAfterLast('.', "").lowercase()) {
        "html", "htm" -> "text/html"
        "js", "mjs" -> "text/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "gif" -> "image/gif"
        "ico" -> "image/x-icon"
        "woff2" -> "font/woff2"
        "woff" -> "font/woff"
        "ttf" -> "font/ttf"
        "ogg" -> "audio/ogg"
        "mp3" -> "audio/mpeg"
        "wav" -> "audio/wav"
        "mp4" -> "video/mp4"
        "pdf" -> "application/pdf"
        "wasm" -> "application/wasm"
        "txt" -> "text/plain"
        "bin" -> "application/octet-stream"
        else -> "application/octet-stream"
    }
}

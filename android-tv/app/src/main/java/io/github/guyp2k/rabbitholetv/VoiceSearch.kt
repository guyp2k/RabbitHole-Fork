package io.github.guyp2k.rabbitholetv

import android.view.KeyEvent
import android.webkit.JavascriptInterface

class VoiceSearch(private val canListen: () -> Boolean, private val listen: () -> Unit) {
    @JavascriptInterface
    fun available(): Boolean = canListen()

    @JavascriptInterface
    fun start() {
        if (canListen()) listen()
    }

    companion object {
        private val KEYS = setOf(KeyEvent.KEYCODE_SEARCH, KeyEvent.KEYCODE_F1)
        private const val TV_VOICE = "com.google.android.katniss"
        private const val TEXT_TO_SPEECH = "com.google.android.tts"

        fun recognizerPackage(packages: List<String>): String? {
            val listeners = packages.distinct()
            return listeners.firstOrNull { it == TV_VOICE } ?: listeners.firstOrNull { it != TEXT_TO_SPEECH } ?: listeners.firstOrNull()
        }

        fun isVoiceKey(keyCode: Int): Boolean = keyCode in KEYS

        fun spoken(results: List<String>?): String? =
            results?.map { it.replace(Regex("\\s+"), " ").trim() }?.firstOrNull { it.isNotEmpty() }?.take(120)

        fun resultScript(text: String): String =
            "(window.tvApp && typeof window.tvApp.voiceSearch === 'function') ? window.tvApp.voiceSearch(${jsString(text)}) : false"

        fun failedScript(): String =
            "(window.tvApp && typeof window.tvApp.say === 'function') ? window.tvApp.say(${jsString("Voice search could not start on this TV.")}) : false"

        fun jsString(text: String): String {
            val out = StringBuilder("\"")
            for (c in text) {
                when {
                    c == '"' -> out.append("\\\"")
                    c == '\\' -> out.append("\\\\")
                    c == '<' -> out.append("\\u003c")
                    c == '>' -> out.append("\\u003e")
                    c.code < 0x20 || c == '\u2028' || c == '\u2029' -> out.append(String.format("\\u%04x", c.code))
                    else -> out.append(c)
                }
            }
            return out.append('"').toString()
        }
    }
}

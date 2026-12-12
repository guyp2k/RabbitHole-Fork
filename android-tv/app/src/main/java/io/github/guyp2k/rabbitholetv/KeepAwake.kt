package io.github.guyp2k.rabbitholetv

import android.webkit.JavascriptInterface

class KeepAwake(private val apply: (Boolean) -> Unit) {
    private var current: Boolean? = null

    @JavascriptInterface
    @Synchronized
    fun setPlaying(playing: Boolean) {
        if (current == playing) return
        current = playing
        apply(playing)
    }
}

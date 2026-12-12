package io.github.guyp2k.rabbitholetv

import android.view.KeyEvent

object RemoteKeys {
    private val MEDIA = mapOf(
        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE to "MediaPlayPause",
        KeyEvent.KEYCODE_HEADSETHOOK to "MediaPlayPause",
        KeyEvent.KEYCODE_MEDIA_PLAY to "MediaPlay",
        KeyEvent.KEYCODE_MEDIA_PAUSE to "MediaPause",
        KeyEvent.KEYCODE_MEDIA_STOP to "MediaStop",
        KeyEvent.KEYCODE_MEDIA_NEXT to "MediaTrackNext",
        KeyEvent.KEYCODE_MEDIA_PREVIOUS to "MediaTrackPrevious",
        KeyEvent.KEYCODE_MEDIA_FAST_FORWARD to "MediaFastForward",
        KeyEvent.KEYCODE_MEDIA_REWIND to "MediaRewind"
    )

    fun mediaKeyName(keyCode: Int): String? = MEDIA[keyCode]

    fun mediaKeyScript(name: String): String =
        "document.dispatchEvent(new KeyboardEvent('keydown', { key: '$name', bubbles: true, cancelable: true }));"

    const val BACK_SCRIPT = "(window.tvApp && typeof window.tvApp.back === 'function') ? window.tvApp.back() : false"

    fun pageHandledBack(result: String?): Boolean = result == "true"
}

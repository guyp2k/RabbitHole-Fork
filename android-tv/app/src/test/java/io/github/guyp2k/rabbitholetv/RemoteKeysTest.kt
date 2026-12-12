package io.github.guyp2k.rabbitholetv

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RemoteKeysTest {
    @Test
    fun remoteMediaKeysBecomeTheKeyNamesThePageListensFor() {
        assertEquals("MediaPlayPause", RemoteKeys.mediaKeyName(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE))
        assertEquals("MediaTrackNext", RemoteKeys.mediaKeyName(KeyEvent.KEYCODE_MEDIA_NEXT))
        assertEquals("MediaTrackPrevious", RemoteKeys.mediaKeyName(KeyEvent.KEYCODE_MEDIA_PREVIOUS))
        assertEquals("MediaRewind", RemoteKeys.mediaKeyName(KeyEvent.KEYCODE_MEDIA_REWIND))
        assertNull(RemoteKeys.mediaKeyName(KeyEvent.KEYCODE_DPAD_LEFT))
        assertNull(RemoteKeys.mediaKeyName(KeyEvent.KEYCODE_BACK))
    }

    @Test
    fun theMediaKeyScriptDispatchesAKeydownWithThatName() {
        assertEquals(
            "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'MediaTrackNext', bubbles: true, cancelable: true }));",
            RemoteKeys.mediaKeyScript("MediaTrackNext")
        )
    }

    @Test
    fun theAppLeavesOnlyWhenThePageDidNotUseBack() {
        assertTrue(RemoteKeys.pageHandledBack("true"))
        assertFalse(RemoteKeys.pageHandledBack("false"))
        assertFalse(RemoteKeys.pageHandledBack("null"))
        assertFalse(RemoteKeys.pageHandledBack(null))
    }
}

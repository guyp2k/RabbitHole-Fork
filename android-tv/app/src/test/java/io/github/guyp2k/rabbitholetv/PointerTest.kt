package io.github.guyp2k.rabbitholetv

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PointerTest {
    @Test
    fun anArrowMovesThePointerItsOwnWayAndFasterWhileHeld() {
        assertEquals(PointerMove(112f, 100f, 0f), Pointer.move(100f, 100f, KeyEvent.KEYCODE_DPAD_RIGHT, 0, 960f, 540f))
        assertEquals(PointerMove(100f, 88f, 0f), Pointer.move(100f, 100f, KeyEvent.KEYCODE_DPAD_UP, 0, 960f, 540f))
        assertTrue(Pointer.step(5) > Pointer.step(0))
        assertEquals(Pointer.step(50), Pointer.step(500), 0f)
    }

    @Test
    fun thePointerStaysOnScreenAndTheTopOrBottomEdgeScrollsThePage() {
        assertEquals(PointerMove(0f, 100f, 0f), Pointer.move(5f, 100f, KeyEvent.KEYCODE_DPAD_LEFT, 0, 960f, 540f))
        assertEquals(PointerMove(100f, 539f, 24f), Pointer.move(100f, 535f, KeyEvent.KEYCODE_DPAD_DOWN, 0, 960f, 540f))
        assertEquals(PointerMove(100f, 0f, -24f), Pointer.move(100f, 4f, KeyEvent.KEYCODE_DPAD_UP, 0, 960f, 540f))
    }

    @Test
    fun onlyTheFourArrowsMoveThePointer() {
        assertTrue(Pointer.isArrow(KeyEvent.KEYCODE_DPAD_LEFT))
        assertFalse(Pointer.isArrow(KeyEvent.KEYCODE_DPAD_CENTER))
        assertEquals(PointerMove(100f, 100f, 0f), Pointer.move(100f, 100f, KeyEvent.KEYCODE_VOLUME_UP, 0, 960f, 540f))
    }
}

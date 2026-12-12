package io.github.guyp2k.rabbitholetv

import org.junit.Assert.assertEquals
import org.junit.Test

class KeepAwakeTest {
    @Test
    fun theScreenStaysOnOnlyWhileThePageSaysMusicIsPlayingAndRepeatsChangeNothing() {
        val applied = mutableListOf<Boolean>()
        val keepAwake = KeepAwake { applied.add(it) }
        keepAwake.setPlaying(true)
        keepAwake.setPlaying(true)
        keepAwake.setPlaying(false)
        keepAwake.setPlaying(false)
        keepAwake.setPlaying(true)
        assertEquals(listOf(true, false, true), applied)
    }

    @Test
    fun thePageSayingNothingIsPlayingAtStartStillTurnsKeepScreenOnOff() {
        val applied = mutableListOf<Boolean>()
        KeepAwake { applied.add(it) }.setPlaying(false)
        assertEquals(listOf(false), applied)
    }
}

package io.github.guyp2k.rabbitholetv

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceSearchTest {
    @Test
    fun theSearchKeyAndF1StartVoiceSearchAndOtherKeysDoNot() {
        assertTrue(VoiceSearch.isVoiceKey(KeyEvent.KEYCODE_SEARCH))
        assertTrue(VoiceSearch.isVoiceKey(KeyEvent.KEYCODE_F1))
        assertFalse(VoiceSearch.isVoiceKey(KeyEvent.KEYCODE_DPAD_CENTER))
        assertFalse(VoiceSearch.isVoiceKey(KeyEvent.KEYCODE_F2))
    }

    @Test
    fun theFirstNonBlankRecognitionResultIsUsedTidiedAndCappedAt120Characters() {
        assertEquals("dark side of the moon", VoiceSearch.spoken(listOf("  ", " dark  side of\tthe moon ", "other")))
        assertEquals(120, VoiceSearch.spoken(listOf("a".repeat(300)))!!.length)
        assertNull(VoiceSearch.spoken(listOf(" ", "")))
        assertNull(VoiceSearch.spoken(null))
    }

    @Test
    fun spokenTextReachesThePageAsOneSafeStringLiteral() {
        assertEquals("\"Guns N' Roses\"", VoiceSearch.jsString("Guns N' Roses"))
        assertEquals("\"say \\\"hi\\\" \\\\ \\u003c/script\\u003e \\u000a \\u2028\"", VoiceSearch.jsString("say \"hi\" \\ </script> \n \u2028"))
        assertEquals(
            "(window.tvApp && typeof window.tvApp.voiceSearch === 'function') ? window.tvApp.voiceSearch(\"Low\") : false",
            VoiceSearch.resultScript("Low")
        )
    }

    @Test
    fun aVoiceSearchThatCannotStartTellsThePageInsteadOfFailingSilently() {
        assertEquals(
            "(window.tvApp && typeof window.tvApp.say === 'function') ? window.tvApp.say(\"Voice search could not start on this TV.\") : false",
            VoiceSearch.failedScript()
        )
    }

    @Test
    fun googleTvVoiceInputIsChosenDirectlySoAndroidDoesNotAskWhichAppShouldListen() {
        assertEquals("com.google.android.katniss", VoiceSearch.recognizerPackage(listOf("com.google.android.tts", "com.google.android.katniss")))
        assertEquals("com.example.voice", VoiceSearch.recognizerPackage(listOf("com.google.android.tts", "com.example.voice")))
        assertEquals("com.google.android.tts", VoiceSearch.recognizerPackage(listOf("com.google.android.tts")))
        assertNull(VoiceSearch.recognizerPackage(emptyList()))
    }

    @Test
    fun startListensOnlyWhenTheBoxHasASpeechRecognizer() {
        var listened = 0
        VoiceSearch({ false }) { listened++ }.start()
        assertEquals(0, listened)
        val voice = VoiceSearch({ true }) { listened++ }
        voice.start()
        assertEquals(1, listened)
        assertTrue(voice.available())
    }
}

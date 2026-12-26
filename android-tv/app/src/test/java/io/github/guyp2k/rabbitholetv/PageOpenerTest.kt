package io.github.guyp2k.rabbitholetv

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PageOpenerTest {
    @Test
    fun onlyWebAddressesAreOpened() {
        val opened = mutableListOf<String>()
        val opener = PageOpener { opened += it }
        for (url in listOf(null, "", "javascript:alert(1)", "file:///etc/hosts", "http://", "not a url", "http://hqplayer.lan:8088/")) opener.open(url)
        assertEquals(listOf("http://hqplayer.lan:8088/"), opened)
    }

    @Test
    fun aPageMayMoveOnlyWithinItsOwnHost() {
        assertTrue(ServerUrl.sameHost("http://hqplayer.lan:8088/", "http://HQPLAYER.lan:8088/config"))
        assertFalse(ServerUrl.sameHost("http://hqplayer.lan:8088/", "https://example.com/"))
        assertFalse(ServerUrl.sameHost("javascript:alert(1)", "javascript:alert(1)"))
    }
}

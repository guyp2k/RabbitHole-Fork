package io.github.guyp2k.rabbitholetv

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ServerUrlTest {
    @Test
    fun aBareAddressGetsHttpAndKeepsItsPort() {
        assertEquals("http://192.168.1.10:3777", ServerUrl.normalize(" 192.168.1.10:3777 "))
    }

    @Test
    fun aTrailingSlashOrTvPathIsDroppedSoThePageIsNotDoubled() {
        assertEquals("http://rabbit.lan:3777", ServerUrl.normalize("http://rabbit.lan:3777/"))
        assertEquals("http://rabbit.lan:3777", ServerUrl.normalize("http://rabbit.lan:3777/tv"))
        assertEquals("https://music.example.com/rabbit", ServerUrl.normalize("HTTPS://music.example.com/rabbit/tv/"))
        assertEquals("http://rabbit.lan:3777/tv", ServerUrl.tvPage(ServerUrl.normalize("rabbit.lan:3777/tv")!!))
    }

    @Test
    fun onlyHttpAndHttpsWithAHostAreAccepted() {
        assertNull(ServerUrl.normalize(""))
        assertNull(ServerUrl.normalize(null))
        assertNull(ServerUrl.normalize("file:///etc/hosts"))
        assertNull(ServerUrl.normalize("javascript:alert(1)"))
        assertNull(ServerUrl.normalize("ftp://rabbit.lan"))
        assertNull(ServerUrl.normalize("http://"))
        assertNull(ServerUrl.normalize("rabbit lan:3777"))
        assertNull(ServerUrl.normalize("http://rabbit.lan:3777/?x=1"))
    }
}

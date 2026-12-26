package io.github.guyp2k.rabbitholetv

import java.net.URI

object ServerUrl {
    fun normalize(input: String?): String? {
        val text = input?.trim().orEmpty()
        if (text.isEmpty() || text.any { it.isWhitespace() }) return null
        val withScheme = if (Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://").containsMatchIn(text)) text else "http://$text"
        val uri = try { URI(withScheme) } catch (error: Exception) { return null }
        val scheme = uri.scheme?.lowercase() ?: return null
        if (scheme != "http" && scheme != "https") return null
        val host = uri.host ?: return null
        if (host.isEmpty() || uri.rawQuery != null || uri.rawFragment != null) return null
        val port = if (uri.port == -1) "" else ":${uri.port}"
        val path = uri.rawPath.orEmpty().trimEnd('/').removeSuffix("/tv").trimEnd('/')
        val hostPart = if (host.contains(':') && !host.startsWith("[")) "[$host]" else host
        return "$scheme://$hostPart$port$path"
    }

    fun isWebPage(url: String?): Boolean = host(url) != null

    fun sameHost(first: String?, second: String?): Boolean = host(first) != null && host(first) == host(second)

    private fun host(url: String?): String? {
        val uri = try { URI(url.orEmpty()) } catch (error: Exception) { return null }
        return if (uri.scheme?.lowercase() in setOf("http", "https")) uri.host?.lowercase() else null
    }

    fun tvPage(server: String): String = "$server/tv"
}

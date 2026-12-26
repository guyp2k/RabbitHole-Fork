package io.github.guyp2k.rabbitholetv

import android.webkit.JavascriptInterface

class PageOpener(private val show: (String) -> Unit) {
    @JavascriptInterface
    fun open(url: String?) {
        if (ServerUrl.isWebPage(url)) show(url!!)
    }
}

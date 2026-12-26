package io.github.guyp2k.rabbitholetv

import android.annotation.SuppressLint
import android.content.Context
import android.os.SystemClock
import android.view.Gravity
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView

@SuppressLint("ViewConstructor", "SetJavaScriptEnabled")
class PageView(context: Context, private val url: String, private val close: () -> Unit) : FrameLayout(context) {
    private val web = WebView(context)
    private val pointer = ImageView(context)
    private val hint = TextView(context)
    private val density = resources.displayMetrics.density
    private val guard = context.assets.open("page-guard.js").bufferedReader().use { it.readText() }
    private var x = 0f
    private var y = 0f
    private var failed = false
    private val hideHint = Runnable { hint.visibility = GONE }

    init {
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.useWideViewPort = true
        web.settings.loadWithOverviewMode = true
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !ServerUrl.sameHost(url, request.url.toString())

            override fun onPageFinished(view: WebView, finished: String) {
                if (!failed) view.evaluateJavascript(guard, null)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (!request.isForMainFrame) return
                failed = true
                view.visibility = INVISIBLE
                pointer.visibility = INVISIBLE
                say(resources.getString(R.string.page_unreachable, url))
            }
        }
        pointer.setImageResource(R.drawable.pointer)
        hint.setBackgroundResource(R.drawable.hint)
        hint.setTextColor(-1)
        hint.textSize = 14f
        hint.setPadding(dp(18), dp(8), dp(18), dp(8))
        setBackgroundColor(context.getColor(R.color.background))
        addView(web, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        addView(hint, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = dp(16) })
        addView(pointer, LayoutParams(dp(28), dp(28)))
        say(resources.getString(R.string.page_help), HELP_MS)
        web.loadUrl(url)
    }

    override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
        super.onSizeChanged(width, height, oldWidth, oldHeight)
        if (oldWidth == 0) place(width / 2f, height / 2f)
    }

    fun handleKey(event: KeyEvent): Boolean {
        val down = event.action == KeyEvent.ACTION_DOWN
        when {
            event.keyCode == KeyEvent.KEYCODE_BACK -> if (!down) close()
            failed -> return event.keyCode in PRESS || Pointer.isArrow(event.keyCode)
            Pointer.isArrow(event.keyCode) -> if (down) move(event)
            event.keyCode in PRESS -> if (!down) press()
            else -> return false
        }
        return true
    }

    fun destroy() {
        web.destroy()
    }

    private fun move(event: KeyEvent) {
        val next = Pointer.move(x / density, y / density, event.keyCode, event.repeatCount, width / density, height / density)
        place(next.x * density, next.y * density)
        if (next.scroll != 0f) web.evaluateJavascript("window.rabbitHoleGuard && rabbitHoleGuard.scroll(${spot()}, ${next.scroll})", null)
    }

    private fun place(newX: Float, newY: Float) {
        x = newX
        y = newY
        pointer.translationX = x
        pointer.translationY = y
    }

    private fun press() {
        val pressX = x
        val pressY = y
        web.evaluateJavascript("window.rabbitHoleGuard ? rabbitHoleGuard.press(${spot()}) : 'loading'") { answer ->
            when (answer) {
                "\"open\"" -> tap(pressX, pressY)
                "\"volume\"" -> say(resources.getString(R.string.page_volume_locked), NOTE_MS)
                else -> say(resources.getString(R.string.page_loading), NOTE_MS)
            }
        }
    }

    private fun tap(atX: Float, atY: Float) {
        val start = SystemClock.uptimeMillis()
        touch(start, start, MotionEvent.ACTION_DOWN, atX, atY)
        web.postDelayed({ touch(start, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, atX, atY) }, TAP_MS)
    }

    private fun touch(start: Long, at: Long, action: Int, atX: Float, atY: Float) {
        val event = MotionEvent.obtain(start, at, action, atX, atY, 0)
        event.source = InputDevice.SOURCE_TOUCHSCREEN
        web.dispatchTouchEvent(event)
        event.recycle()
    }

    private fun spot() = "${x / width}, ${y / height}"

    private fun say(text: String, forMs: Long = 0) {
        hint.removeCallbacks(hideHint)
        hint.text = text
        hint.visibility = VISIBLE
        if (forMs > 0) hint.postDelayed(hideHint, forMs)
    }

    private fun dp(value: Int) = (value * density).toInt()

    private companion object {
        const val HELP_MS = 8000L
        const val NOTE_MS = 2500L
        const val TAP_MS = 60L
        val PRESS = setOf(KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER)
    }
}

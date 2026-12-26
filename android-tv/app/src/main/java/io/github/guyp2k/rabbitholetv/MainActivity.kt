package io.github.guyp2k.rabbitholetv

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Bundle
import android.view.KeyEvent
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.webkit.CookieManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.TextView

class MainActivity : Activity() {
    private var web: WebView? = null
    private var page: PageView? = null
    private val prefs by lazy { getSharedPreferences("rabbithole", MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val server = ServerUrl.normalize(prefs.getString(KEY_SERVER, null))
        if (server == null) showSetup(null) else showPage(server)
    }

    private fun showSetup(message: String?) {
        keepScreenOn(false)
        closePage()
        web?.destroy()
        web = null
        setContentView(R.layout.setup)
        val field = findViewById<EditText>(R.id.setup_server)
        val info = findViewById<TextView>(R.id.setup_message)
        prefs.getString(KEY_SERVER, null)?.let { field.setText(it) }
        if (message != null) info.text = message
        val connect = {
            val server = ServerUrl.normalize(field.text.toString())
            if (server == null) {
                info.setText(R.string.setup_invalid)
            } else {
                prefs.edit().putString(KEY_SERVER, server).apply()
                showPage(server)
            }
        }
        findViewById<Button>(R.id.setup_connect).setOnClickListener { connect() }
        field.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) { connect(); true } else false
        }
        field.requestFocus()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun showPage(server: String) {
        val view = WebView(this)
        view.settings.javaScriptEnabled = true
        view.settings.domStorageEnabled = true
        view.settings.mediaPlaybackRequiresUserGesture = false
        view.setBackgroundColor(getColor(R.color.background))
        view.addJavascriptInterface(KeepAwake { playing -> runOnUiThread { keepScreenOn(playing) } }, "RabbitHoleTv")
        view.addJavascriptInterface(PageOpener { url -> runOnUiThread { openPage(url) } }, "RabbitHolePages")
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !request.url.toString().startsWith(server)

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showSetup(getString(R.string.setup_unreachable, server))
            }
        }
        web?.destroy()
        web = view
        setContentView(FrameLayout(this).apply { addView(view) })
        view.requestFocus()
        view.loadUrl(ServerUrl.tvPage(server))
    }

    private fun openPage(url: String) {
        val holder = web?.parent as? FrameLayout ?: return
        closePage()
        page = PageView(this, url) { closePage() }.also { holder.addView(it) }
    }

    private fun closePage() {
        val open = page ?: return
        page = null
        (open.parent as? FrameLayout)?.removeView(open)
        open.destroy()
        web?.requestFocus()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val home = web ?: return super.dispatchKeyEvent(event)
        val media = RemoteKeys.mediaKeyName(event.keyCode)
        if (media != null) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) home.evaluateJavascript(RemoteKeys.mediaKeyScript(media), null)
            return true
        }
        page?.let { return it.handleKey(event) || super.dispatchKeyEvent(event) }
        if (event.keyCode == KeyEvent.KEYCODE_MENU) {
            if (event.action == KeyEvent.ACTION_UP) showSetup(null)
            return true
        }
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.action == KeyEvent.ACTION_UP) {
                home.evaluateJavascript(RemoteKeys.BACK_SCRIPT) { result ->
                    if (!RemoteKeys.pageHandledBack(result)) finish()
                }
            }
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    private fun keepScreenOn(on: Boolean) {
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        web?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        web?.onResume()
    }

    override fun onDestroy() {
        closePage()
        web?.destroy()
        web = null
        super.onDestroy()
    }

    private companion object {
        const val KEY_SERVER = "server"
    }
}

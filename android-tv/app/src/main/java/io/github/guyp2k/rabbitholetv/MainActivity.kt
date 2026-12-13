package io.github.guyp2k.rabbitholetv

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.speech.RecognizerIntent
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
import android.widget.TextView

class MainActivity : Activity() {
    private var web: WebView? = null
    private val prefs by lazy { getSharedPreferences("rabbithole", MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val server = ServerUrl.normalize(prefs.getString(KEY_SERVER, null))
        if (server == null) showSetup(null) else showPage(server)
    }

    private fun showSetup(message: String?) {
        keepScreenOn(false)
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
        view.addJavascriptInterface(VoiceSearch(::canListen) { runOnUiThread { listen() } }, "RabbitHoleVoice")
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                !request.url.toString().startsWith(server)

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showSetup(getString(R.string.setup_unreachable, server))
            }
        }
        web?.destroy()
        web = view
        setContentView(view)
        view.requestFocus()
        view.loadUrl(ServerUrl.tvPage(server))
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val page = web ?: return super.dispatchKeyEvent(event)
        val media = RemoteKeys.mediaKeyName(event.keyCode)
        if (media != null) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) page.evaluateJavascript(RemoteKeys.mediaKeyScript(media), null)
            return true
        }
        if (VoiceSearch.isVoiceKey(event.keyCode)) {
            if (event.action == KeyEvent.ACTION_UP && canListen()) listen()
            return true
        }
        if (event.keyCode == KeyEvent.KEYCODE_MENU) {
            if (event.action == KeyEvent.ACTION_UP) showSetup(null)
            return true
        }
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.action == KeyEvent.ACTION_UP) {
                page.evaluateJavascript(RemoteKeys.BACK_SCRIPT) { result ->
                    if (!RemoteKeys.pageHandledBack(result)) finish()
                }
            }
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    private fun voiceIntent(): Intent {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_PROMPT, getString(R.string.voice_prompt))
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
        @Suppress("DEPRECATION")
        val listeners = packageManager.queryIntentActivities(intent, 0).map { it.activityInfo.packageName }
        VoiceSearch.recognizerPackage(listeners)?.let { intent.setPackage(it) }
        return intent
    }

    private fun canListen(): Boolean = voiceIntent().resolveActivity(packageManager) != null

    private fun listen() {
        try {
            @Suppress("DEPRECATION")
            startActivityForResult(voiceIntent(), REQUEST_VOICE)
        } catch (error: Exception) {
            web?.evaluateJavascript(VoiceSearch.failedScript(), null)
        }
    }

    @Deprecated("Activity result API is not available on this plain Activity")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_VOICE || resultCode != RESULT_OK) return
        val text = VoiceSearch.spoken(data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)) ?: return
        web?.evaluateJavascript(VoiceSearch.resultScript(text), null)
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
        web?.destroy()
        web = null
        super.onDestroy()
    }

    private companion object {
        const val KEY_SERVER = "server"
        const val REQUEST_VOICE = 41
    }
}

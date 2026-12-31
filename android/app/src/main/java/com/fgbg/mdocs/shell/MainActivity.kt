package com.fgbg.mdocs.shell

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.Intent
import android.graphics.Rect
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.webkit.CookieManager
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.URLUtil
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

private val IMAGE_EXT = setOf(
    "png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "bmp", "jfif", "pjpeg",
)

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var allowedHost: String? = null
    private var configuredServer: String = ""
    private var lastHandledClipboard: String? = null

    private val fileChooser =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = if (result.resultCode == RESULT_OK) {
                val data = result.data
                when {
                    data?.clipData != null -> {
                        val clip = data.clipData!!
                        Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                    }
                    data?.data != null -> arrayOf(data.data!!)
                    else -> null
                }
            } else {
                null
            }
            filePathCallback?.onReceiveValue(uris)
            filePathCallback = null
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val url = Prefs.getUrl(this)
        if (url.isNullOrBlank()) {
            startActivity(Intent(this, SetupActivity::class.java))
            finish()
            return
        }
        configuredServer = url

        setContentView(R.layout.activity_main)

        allowedHost = Uri.parse(url).host
        webView = findViewById(R.id.webview)
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            useWideViewPort = true
            loadWithOverviewMode = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            // target=_blank 才会进 onCreateWindow；否则附件点击被丢掉
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = true
        }
        webView.webViewClient = ShellWebViewClient()
        webView.webChromeClient = ShellChromeClient()
        webView.setDownloadListener { downloadUrl, userAgent, contentDisposition, mimeType, _ ->
            enqueueAssetDownload(downloadUrl, userAgent, contentDisposition, mimeType)
        }
        // 把左缘留给 Web 侧「右滑开目录」，避免被系统返回手势整段吞掉
        webView.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ ->
            updateSystemGestureExclusion()
        }
        webView.loadUrl(url)
        if (isRefreshIntent(intent)) {
            hardReloadFromServer()
        }

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            },
        )
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (isRefreshIntent(intent) && ::webView.isInitialized) {
            hardReloadFromServer()
        }
    }

    private fun isRefreshIntent(intent: Intent?): Boolean {
        return intent?.action == ACTION_REFRESH
    }

    /** 清 WebView 磁盘/内存缓存后重载配置的服务器首页（杀进程不会清缓存）。 */
    private fun hardReloadFromServer() {
        val url = Prefs.getUrl(this)?.takeIf { it.isNotBlank() } ?: return
        configuredServer = url
        allowedHost = Uri.parse(url).host
        webView.stopLoading()
        webView.clearCache(true)
        webView.clearHistory()
        webView.settings.cacheMode = WebSettings.LOAD_NO_CACHE
        webView.loadUrl(url)
        webView.settings.cacheMode = WebSettings.LOAD_DEFAULT
        Toast.makeText(this, R.string.refresh_done, Toast.LENGTH_SHORT).show()
    }

    companion object {
        const val ACTION_REFRESH = "com.fgbg.mdocs.shell.REFRESH"
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus || !::webView.isInitialized) return
        updateSystemGestureExclusion()
        val target = clipboardDocUrl() ?: return
        if (sameDocTarget(webView.url.orEmpty(), target)) return
        webView.loadUrl(target)
    }

    /** API 29+：声明左缘为应用手势区，减轻系统返回手势抢触摸。 */
    private fun updateSystemGestureExclusion() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        if (!::webView.isInitialized) return
        val edge = (48f * resources.displayMetrics.density).toInt().coerceAtLeast(1)
        val h = webView.height.coerceAtLeast(1)
        webView.systemGestureExclusionRects = listOf(Rect(0, 0, edge, h))
    }

    private fun clipboardText(): String? {
        return try {
            val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
            val item = cm.primaryClip?.getItemAt(0) ?: return null
            item.coerceToText(this)?.toString()?.takeIf { it.isNotBlank() }
        } catch (_: Exception) {
            null
        }
    }

    private fun clipboardDocUrl(): String? {
        val clip = clipboardText() ?: return null
        val target = clipboardDocTarget(clip, configuredServer) ?: return null
        if (clip == lastHandledClipboard) return null
        lastHandledClipboard = clip
        return target
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }

    private fun hasDownloadQuery(uri: Uri): Boolean {
        val names = uri.queryParameterNames
        return names.contains("download") || names.contains("name")
    }

    private fun isImageAsset(uri: Uri): Boolean {
        val path = uri.path ?: return false
        if (!path.contains("/api/assets/")) return false
        val ext = path.substringAfterLast('.', "").lowercase()
        return ext in IMAGE_EXT
    }

    private fun isBrowserOpenableAsset(uri: Uri): Boolean {
        if (hasDownloadQuery(uri)) return false
        val path = uri.path ?: return false
        if (path.contains("/api/agent/attachments/share/")) return true
        return isImageAsset(uri)
    }

    private fun isDownloadableAsset(uri: Uri): Boolean {
        val path = uri.path ?: return false
        if (path.contains("/api/agent/attachments/")) return true
        if (!path.contains("/api/assets/")) return false
        if (isImageAsset(uri)) return hasDownloadQuery(uri)
        return true
    }

    private fun openExternal(uri: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: ActivityNotFoundException) {
        }
    }

    private fun safeFileName(raw: String): String {
        val base = raw.substringAfterLast('/').substringAfterLast('\\')
            .replace(Regex("[\\r\\n\"\\\\]"), "")
            .trim()
            .take(180)
        return if (base.isBlank() || base == "." || base == "..") "download" else base
    }

    private fun enqueueAssetDownload(
        downloadUrl: String,
        userAgent: String?,
        contentDisposition: String?,
        mimeType: String?,
    ) {
        try {
            val request = DownloadManager.Request(Uri.parse(downloadUrl))
            if (!mimeType.isNullOrBlank()) request.setMimeType(mimeType)
            if (!userAgent.isNullOrBlank()) request.addRequestHeader("User-Agent", userAgent)
            val cookie = CookieManager.getInstance().getCookie(downloadUrl)
            if (!cookie.isNullOrBlank()) {
                request.addRequestHeader("Cookie", cookie)
            }
            request.setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED,
            )
            val fromQuery = Uri.parse(downloadUrl).getQueryParameter("name")
            val name = if (!fromQuery.isNullOrBlank()) {
                safeFileName(fromQuery)
            } else {
                URLUtil.guessFileName(downloadUrl, contentDisposition, mimeType)
            }
            request.setTitle(name)
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            val dm = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            dm.enqueue(request)
            Toast.makeText(this, getString(R.string.download_started, name), Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, R.string.load_error, Toast.LENGTH_SHORT).show()
        }
    }

    private inner class ShellWebViewClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val uri = request.url
            val scheme = uri.scheme?.lowercase()
            if (scheme != "http" && scheme != "https") {
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: ActivityNotFoundException) {
                    true
                }
            }
            if (request.isForMainFrame && isBrowserOpenableAsset(uri)) {
                openExternal(uri)
                return true
            }
            if (request.isForMainFrame && isDownloadableAsset(uri)) {
                enqueueAssetDownload(uri.toString(), webView.settings.userAgentString, null, null)
                return true
            }
            if (uri.host != null && uri.host != allowedHost) {
                openExternal(uri)
                return true
            }
            return false
        }

        override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
            AlertDialog.Builder(this@MainActivity)
                .setMessage(R.string.ssl_untrusted)
                .setPositiveButton(R.string.ssl_continue) { _, _ -> handler.proceed() }
                .setNegativeButton(R.string.cancel) { _, _ -> handler.cancel() }
                .setOnCancelListener { handler.cancel() }
                .show()
        }

        override fun onReceivedError(
            view: WebView,
            request: WebResourceRequest,
            error: WebResourceError,
        ) {
            if (request.isForMainFrame) {
                Toast.makeText(this@MainActivity, R.string.load_error, Toast.LENGTH_LONG).show()
            }
        }
    }

    private inner class ShellChromeClient : WebChromeClient() {
        override fun onCreateWindow(
            view: WebView,
            isDialog: Boolean,
            isUserGesture: Boolean,
            resultMsg: android.os.Message,
        ): Boolean {
            val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
            val popup = WebView(this@MainActivity)
            popup.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(popupView: WebView, request: WebResourceRequest): Boolean {
                    val target = request.url
                    if (isBrowserOpenableAsset(target)) {
                        openExternal(target)
                    } else if (isDownloadableAsset(target)) {
                        enqueueAssetDownload(target.toString(), popupView.settings.userAgentString, null, null)
                    } else if (target.scheme == "http" || target.scheme == "https") {
                        if (target.host != null && target.host != allowedHost) {
                            openExternal(target)
                        } else {
                            webView.loadUrl(target.toString())
                        }
                    }
                    popupView.destroy()
                    return true
                }
            }
            transport.webView = popup
            resultMsg.sendToTarget()
            return true
        }

        override fun onShowFileChooser(
            webView: WebView,
            callback: ValueCallback<Array<Uri>>,
            params: FileChooserParams,
        ): Boolean {
            filePathCallback?.onReceiveValue(null)
            filePathCallback = callback
            return try {
                fileChooser.launch(params.createIntent())
                true
            } catch (_: ActivityNotFoundException) {
                filePathCallback = null
                callback.onReceiveValue(null)
                false
            }
        }
    }
}

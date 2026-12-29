package com.mrzfdp.hinomori;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebView;
import android.webkit.WebSettings;

/**
 * Minimal shell around the HTML5 game.
 *
 * The entire game (canvas engine, rendering, touch controls) lives in
 * assets/www and runs inside this WebView, so the APK needs no game
 * engines or native code. Back / Escape toggles the in-game pause menu.
 */
public class MainActivity extends Activity {

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null) {
            // Route the hardware back button to the in-game pause toggle.
            webView.evaluateJavascript(
                    "window.HinomoriGame && window.HinomoriGame.togglePause()", null);
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}

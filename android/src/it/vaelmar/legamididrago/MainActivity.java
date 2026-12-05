package it.vaelmar.legamididrago;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Contenitore Android del gioco: una WebView a schermo intero che carica il gioco dagli asset. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    private WebView web;


    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);            // salvataggi (localStorage)
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        web.setWebChromeClient(new WebChromeClient());
        // gli asset sono serviti da un'origine https finta: le texture non risultano "di altra origine" per WebGL
        web.setWebViewClient(new AssetClient(getAssets(), HOST));
        web.setBackgroundColor(0xFF000000);
        setContentView(web);
        web.loadUrl("https://" + HOST + "/www/index.html");
        nascondiBarre();
    }

    private void nascondiBarre() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) nascondiBarre();
    }

    @Override
    protected void onPause() {
        // salva la partita e mette in pausa prima di andare in background
        web.evaluateJavascript("window.__game && window.__game.onAppPause && window.__game.onAppPause()", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        nascondiBarre();
    }

    @Override
    public void onBackPressed() {
        // il tasto Indietro apre/chiude il menu invece di uscire
        web.evaluateJavascript("window.__game && window.__game.onBack ? window.__game.onBack() : false", null);
    }
}

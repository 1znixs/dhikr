package app.znix.dhikr;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Shows the dhikr site full screen. The site tells it the theme's colors (android.js), and the icon follows. */
public class MainActivity extends Activity {
    static final String SITE = "https://1znixs.github.io/dhikr/";

    private WebView web;
    private String incoming;   // data sent by the old app, until the page takes it
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        web = new WebView(this);
        setContentView(web);
        paintBars(Icons.page(this));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setTextZoom(100);    // the app has its own text size setting
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "DhikrApp");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (mayLocate()) {
                    cb.invoke(origin, true, false);
                    return;
                }
                geoOrigin = origin;
                geoCallback = cb;
                requestPermissions(new String[] {Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}, 1);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            // only the site itself opens here, so no other page can reach the bridge
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (isSite(url)) return false;
                open(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                return true;
            }

            @Override
            public void onReceivedError(WebView v, int code, String text, String url) {
                v.loadDataWithBaseURL(SITE, "<body dir=rtl style='margin:0;height:100vh;display:flex;flex-direction:column;"
                    + "align-items:center;justify-content:center;gap:16px;background:#000;color:#C08E58;font-family:sans-serif'>"
                    + "<p>\u062a\u0639\u0630\u0651\u0631 \u0641\u062a\u062d \u0627\u0644\u062a\u0637\u0628\u064a\u0642. \u062a\u0623\u0643\u062f \u0645\u0646 \u0627\u0644\u0625\u0646\u062a\u0631\u0646\u062a</p>"
                    + "<a href='" + SITE + "' style='color:#C08E58;border:1px solid #3D2612;border-radius:999px;padding:12px 22px;"
                    + "text-decoration:none'>\u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u0645\u062d\u0627\u0648\u0644\u0629</a>", "text/html", "utf-8", null);
            }
        });
        receive(getIntent());
        web.loadUrl(SITE);
    }

    private boolean mayLocate() {
        return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean isSite(String url) {
        Uri u = Uri.parse(url);
        return "https".equals(u.getScheme()) && "1znixs.github.io".equals(u.getHost())
            && u.getPath() != null && u.getPath().startsWith("/dhikr/");
    }

    private void open(Intent i) {
        try {
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            // nothing on the phone opens this link
        }
    }

    /** dhikrapp://import?d=... comes from the old app's page in Chrome. The page asks before it uses the data. */
    private void receive(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"dhikrapp".equals(u.getScheme()) || !u.isHierarchical()) return;
        String d = u.getQueryParameter("d");
        if (d == null) return;
        synchronized (this) { incoming = d; }
        i.setData(null);
        web.evaluateJavascript("window.dcImport && window.dcImport()", null);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        receive(i);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (geoCallback == null) return;
        geoCallback.invoke(geoOrigin, mayLocate(), false);
        geoCallback = null;
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onPause() { web.onPause(); super.onPause(); }

    /** The launcher icon is switched on leaving the app: some phones close an app whose icon changes. */
    @Override
    protected void onStop() { super.onStop(); Icons.apply(this); }

    @Override
    protected void onDestroy() { web.destroy(); super.onDestroy(); }

    private void paintBars(int color) {
        Window w = getWindow();
        w.setStatusBarColor(color);
        w.setNavigationBarColor(color);
        web.setBackgroundColor(color);
        boolean light = Color.red(color) + Color.green(color) + Color.blue(color) > 382;
        // SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        w.getDecorView().setSystemUiVisibility(light ? 0x2000 | 0x10 : 0);
    }

    /** What the page can call. These run on a background thread. */
    private class Bridge {
        @JavascriptInterface
        public void look(String moon, String back, String page) {
            final int m, b, p;
            try {
                m = Color.parseColor(moon); b = Color.parseColor(back); p = Color.parseColor(page);
            } catch (RuntimeException e) {
                return;
            }
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Icons.save(MainActivity.this, m, b, p);
                    paintBars(p);
                }
            });
        }

        /** Opens the old app's page in Chrome, where its data is kept. */
        @JavascriptInterface
        public void openOld() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + "?move=1"));
                    try {
                        startActivity(new Intent(i).setPackage("com.android.chrome"));
                    } catch (ActivityNotFoundException e) {
                        open(i);
                    }
                }
            });
        }

        @JavascriptInterface
        public String takeImport() {
            synchronized (MainActivity.this) {
                String d = incoming;
                incoming = null;
                return d == null ? "" : d;
            }
        }
    }
}

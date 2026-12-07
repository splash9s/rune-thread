package com.runethread.game;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

// Rune Thread app: the game (https://rune-thread.com) runs in this screen's WebView, full screen.
// The game fills the whole screen, including the status bar area and the camera cutout. The phone's bars
// stay hidden; a swipe from the edge shows them for a moment and they hide again by themselves.
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RuneThreadPlugin.class); // Play purchases and rewarded ads for the game (js/play-billing.js, js/rewarded-ad.js)
        super.onCreate(savedInstanceState);
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WebView wv = getBridge() != null ? getBridge().getWebView() : null;
        if (wv != null) {
            WebSettings s = wv.getSettings();
            s.setMediaPlaybackRequiresUserGesture(false); // game music and sounds
            wv.setBackgroundColor(0xFF050A14);
        }
        hideBars();
        askNotifications();
    }

    // Android 13+: ask once for the every-other-day reminder (Reminder.java). Android shows the question at most twice in all.
    private void askNotifications() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        if (getPreferences(MODE_PRIVATE).getBoolean("askedNotes", false)) return;
        getPreferences(MODE_PRIVATE).edit().putBoolean("askedNotes", true).apply();
        ActivityCompat.requestPermissions(this, new String[] { Manifest.permission.POST_NOTIFICATIONS }, 7);
    }

    private void hideBars() {
        Window window = getWindow();
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(window, window.getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars(); // back from an ad, the Play purchase sheet or the sign-in page
    }

    @Override
    public void onResume() {
        super.onResume();
        hideBars();
        Reminder.clear(this); // in the game: no reminder needed
    }

    @Override
    public void onPause() {
        super.onPause();
        Reminder.schedule(this); // left the game: remind in 2 days
    }
}

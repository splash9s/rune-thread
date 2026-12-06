// ==========================================
// PLATFORM: is the game running inside the Android app (a Trusted Web Activity)?
// The Android app opens "/?src=android" (startUrl in the Bubblewrap twa-manifest.json, see android/README.md).
// The flag is kept for the tab's session, so a reload or a link that drops the query still counts as the app.
// In the app, top-ups go through Google Play Billing (play-billing.js) and rewarded ads through AdMob (rewarded-ad.js).
// ==========================================
const ANDROID_PACKAGE = 'com.runethread.game'; // must match packageId in the Bubblewrap twa-manifest.json
// The Capacitor app (android-cap/) runs the game in its own WebView: its browser identity ends with "RuneThreadApp/<version>"
const IS_CAP_APP = /RuneThreadApp\/\d+/.test(navigator.userAgent);
const IS_ANDROID_APP = (function () {
    const fromUrl = IS_CAP_APP || /[?&]src=android(&|$)/.test(location.search)
        || (document.referrer || '').indexOf('android-app://' + ANDROID_PACKAGE) === 0;
    try {
        if (fromUrl) sessionStorage.setItem('rt_android_app', '1');
        return sessionStorage.getItem('rt_android_app') === '1';
    } catch (e) {
        return fromUrl;
    }
})();
function isAndroidApp() { return IS_ANDROID_APP; }
// CSS hook for app-only layout rules (e.g. the first-play screens in index.html)
if (IS_ANDROID_APP) document.documentElement.classList.add('android-app');
// App: draw under the camera notch too (the app itself allows it, see android/apply-native.mjs).
// The town art is centered, so nothing important sits under the notch.
if (IS_ANDROID_APP) {
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/viewport-fit/.test(vp.content)) vp.content += ', viewport-fit=cover';
}
// App: the status bar area (Chrome keeps it even in full screen) matches the dark space around the game art
if (IS_ANDROID_APP) {
    const tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.content = '#050a14';
}

// The Capacitor app's native parts (android-cap/): window.Capacitor.Plugins (RuneThread, App, Browser), or null
function rtNative() {
    const C = window.Capacitor;
    return IS_CAP_APP && C && C.Plugins ? C.Plugins : null;
}

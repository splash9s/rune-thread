// ==========================================
// ANDROID APP UPDATE CHECK
// The game itself updates with the website. A new app from Google Play is only needed when the app shell changes
// (full screen, ads, Play purchases...). Each app build opens "/?src=android&av=<version>" (android/apply-native.mjs).
// data/app-version.json on the website sets { "latest": N, "minimum": M }:
//   app older than "minimum": a full-screen message that blocks the game until the player updates
//   app older than "latest":  a small notice, at most once a day, with Update and Later
// Builds older than 8 send no version: they count as version 7. Nothing shows in a web browser.
// ==========================================
(function () {
    const PLAY_URL = 'https://play.google.com/store/apps/details?id=' + ANDROID_PACKAGE;
    // Opens the Play Store app (or the Play web page when the Play Store is missing)
    const PLAY_INTENT = 'intent://details?id=' + ANDROID_PACKAGE + '#Intent;scheme=market;package=com.android.vending;S.browser_fallback_url='
        + encodeURIComponent(PLAY_URL) + ';end';
    const LATER_KEY = 'rt-app-update-later';
    const DAY = 24 * 60 * 60 * 1000;

    // The app version, kept for the tab's session (a reload or a link can drop the query, like the src=android flag)
    function appVersion() {
        const ua = /RuneThreadApp\/(\d+)/.exec(navigator.userAgent); // the Capacitor app (version 9 and later)
        if (ua) return Number(ua[1]);
        const m = /[?&]av=(\d+)/.exec(location.search);
        try {
            if (m) sessionStorage.setItem('rt_app_version', m[1]);
            const v = Number(m ? m[1] : sessionStorage.getItem('rt_app_version'));
            return v > 0 ? v : 7;
        } catch (e) {
            return m ? Number(m[1]) : 7;
        }
    }

    function openPlay() {
        // The Capacitor app's WebView opens market:// links in the Play Store; Chrome needs the intent:// form
        if (typeof IS_CAP_APP !== 'undefined' && IS_CAP_APP) { location.href = 'market://details?id=' + ANDROID_PACKAGE; return; }
        try { location.href = PLAY_INTENT; } catch (e) { window.open(PLAY_URL, '_blank'); }
    }

    function show(force) {
        if (document.getElementById('app-update-box')) return;
        const wrap = document.createElement('div');
        wrap.id = 'app-update-box';
        wrap.style.cssText = 'position:fixed; inset:0; z-index:200; display:flex; align-items:center; justify-content:center;'
            + 'background:' + (force ? 'rgba(5,10,20,.92)' : 'rgba(5,10,20,.6)') + '; font-family:inherit;';
        wrap.innerHTML =
            '<div style="width:min(420px, 88vw); background:#0f172a; border:2px solid #e8720c; border-radius:14px; padding:22px 22px 18px; text-align:center; color:#e9edf5; box-shadow:0 10px 40px rgba(0,0,0,.6);">'
            + '<div style="font-size:20px; font-weight:800; color:#f5a00b; margin-bottom:8px;">' + (force ? 'Update required' : 'New version available') + '</div>'
            + '<div style="font-size:15px; line-height:1.5; color:#c3cbda; margin-bottom:18px;">'
            + (force ? 'This version of Rune Thread is no longer supported. Please update on Google Play to keep playing. Your progress is saved.'
                     : 'A new version of Rune Thread is on Google Play.')
            + '</div>'
            + '<div style="display:flex; gap:10px; justify-content:center;">'
            + (force ? '' : '<button type="button" data-act="later" style="flex:1; padding:10px 0; border-radius:10px; border:1px solid #3b4a66; background:#1e293b; color:#c3cbda; font-weight:700; font-size:15px;">Later</button>')
            + '<button type="button" data-act="update" style="flex:1; padding:10px 0; border-radius:10px; border:0; background:#e8720c; color:#fff; font-weight:800; font-size:15px;">Update</button>'
            + '</div></div>';
        wrap.addEventListener('click', (e) => {
            const act = e.target && e.target.dataset && e.target.dataset.act;
            if (act === 'update') openPlay();
            if (act === 'later') {
                try { localStorage.setItem(LATER_KEY, String(Date.now())); } catch (err) { /* ignore */ }
                wrap.remove();
            }
        });
        document.body.appendChild(wrap);
    }

    async function check() {
        if (typeof isAndroidApp !== 'function' || !isAndroidApp()) return;
        const have = appVersion();
        let rule;
        try {
            const res = await fetch('data/app-version.json?t=' + Date.now(), { cache: 'no-store' });
            if (!res.ok) return;
            rule = await res.json();
        } catch (e) { return; } // offline: never block the game
        const min = Number(rule.minimum) || 0, latest = Number(rule.latest) || 0;
        if (have < min) { show(true); return; }
        if (have < latest) {
            let later = 0;
            try { later = Number(localStorage.getItem(LATER_KEY)) || 0; } catch (e) { /* ignore */ }
            if (Date.now() - later > DAY) show(false);
        }
    }

    window.checkAppUpdate = check;
    // Also when the player comes back to the app (it may have sat in the background for days)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
})();

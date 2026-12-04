// The game is landscape only. Phones and tablets held upright get a full-screen "turn your phone sideways" cover
// (the game is never shown upright). On Android browsers a button goes full screen and locks the screen sideways;
// iPhone and in-app browsers (LINE etc.) do not let a page turn the screen, so the cover only asks to turn the phone.
// In the Android app the screen is also locked sideways by itself (twa-manifest orientation + the lock below).
(function () {
    const isTouch = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
    const isPortrait = () => window.innerHeight > window.innerWidth;
    const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const canLock = () => !iphone && !!(screen.orientation && screen.orientation.lock) && !!document.documentElement.requestFullscreen;
    const thai = () => (document.documentElement.lang || navigator.language || '').toLowerCase().startsWith('th');

    function cover() {
        let c = document.getElementById('landscape-cover');
        if (!c) {
            c = document.createElement('div');
            c.id = 'landscape-cover';
            c.innerHTML = '<div class="lc-phone" aria-hidden="true"><span></span></div>'
                + '<b class="lc-title"></b><p class="lc-text"></p>'
                + '<button id="landscape-go" type="button"></button>';
            document.body.appendChild(c);
            c.querySelector('#landscape-go').addEventListener('click', goLandscape);
        }
        const th = thai();
        c.querySelector('.lc-title').textContent = th ? 'หมุนโทรศัพท์เป็นแนวนอน' : 'Turn your phone sideways';
        c.querySelector('.lc-text').textContent = th
            ? 'Rune Thread เล่นในแนวนอนเท่านั้น' + (iphone ? ' หากหน้าจอไม่หมุน ให้ปิดการล็อกการหมุนหน้าจอในศูนย์ควบคุม' : '')
            : 'Rune Thread is played in landscape.' + (iphone ? ' If the screen does not turn, switch off Portrait Orientation Lock in Control Center.' : '');
        const go = c.querySelector('#landscape-go');
        go.textContent = th ? '⟳ เล่นแนวนอน' : '⟳ Play in landscape';
        go.style.display = canLock() ? '' : 'none';
        return c;
    }

    async function goLandscape() {
        try {
            const de = document.documentElement;
            if (!document.fullscreenElement && de.requestFullscreen) await de.requestFullscreen({ navigationUI: 'hide' });
            if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
        } catch (e) { /* the cover stays and asks to turn the phone */ }
        setTimeout(update, 500);
    }

    function update() {
        if (!document.body) return;
        const show = isTouch() && isPortrait();
        cover().style.display = show ? 'flex' : 'none';
    }

    // Android app: it should open sideways by itself (twa-manifest orientation). If the phone is still upright,
    // try to lock the screen sideways once (no full screen request without a tap).
    if (typeof isAndroidApp === 'function' && isAndroidApp() && isPortrait() && screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => { });
    }

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', () => setTimeout(update, 300));
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', update);
    else update();
})();

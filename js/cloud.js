// Cloud save (Supabase). Local save in localStorage still works when the cloud is unreachable.
// Writes happen only on manual save and when the page is closed or hidden (never on a timer).
const SUPABASE_URL = 'https://krtzvossvqddhveozcnb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtydHp2b3NzdnFkZGh2ZW96Y25iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1NjQ2NjMsImV4cCI6MjEwODE0MDY2M30.s1DTBfhoLjfokEZuiLuZXfIGXJBqcPfz3IteWmAAvUY';

let cloudClient = null;
let cloudUserId = null;
let cloudDirty = false;
let cloudLastPushed = null; // JSON of the last save uploaded (or downloaded)
let cloudDisabled = false; // set after a reset so nothing is written back to the cloud
let cloudListening = false; // the save-on-hide listeners are added once

// Creates the Supabase client once (null when the library did not load)
function cloudInitClient() {
    if (cloudClient) return cloudClient;
    if (typeof supabase === 'undefined' || !supabase.createClient) return null;
    cloudClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return cloudClient;
}

// Purchase success popup: the artwork has the title and thank-you line; the amount sits under the thank-you line
function showPurchaseSuccess(d, g) {
    const amount = d > 0 ? `+${d.toLocaleString()} Diamonds` : `+${g.toLocaleString()} Gold`;
    showModal('', '', `<div class="tpu-wrap" style="position:relative; width:min(92vw, 560px); aspect-ratio:1200 / 896; margin:0 auto; container-type:inline-size; background:url(assets/diamond/purchase_success_q85.webp?v=2) center / 100% 100% no-repeat;">
        <div style="position:absolute; left:30%; top:61.5%; width:40%; height:9%; display:flex; align-items:center; justify-content:center; color:#4ade80; font-weight:900; font-size:clamp(13px, 4.2cqw, 28px); white-space:nowrap; text-shadow:0 0 3px #000, 0 2px 3px #000;">${amount}</div>
        <button onclick="closeModal()" aria-label="OK" style="position:absolute; left:34.6%; top:72.3%; width:30.8%; height:11.4%; background:transparent; border:0; cursor:pointer;"></button>
    </div>`);    if (typeof useArtPanel === 'function') useArtPanel();
}

// Adds diamonds from top-ups (Xsolla, Google Play, older Stripe) the server has recorded for this player. Each top-up is claimed once.
async function claimDiamondTopups() {
    if (!cloudClient || typeof player === 'undefined') return 0;
    try {
        const { data, error } = await cloudClient.rpc('claim_diamond_topups');
        if (error) throw error;
        // data: { diamonds, gold } (or a plain number from the older function)
        const d = typeof data === 'number' ? (Number(data) || 0) : (Number(data && data.diamonds) || 0);
        const g = typeof data === 'number' ? 0 : (Number(data && data.gold) || 0);
        const n = d + g;
        if (n !== 0) {
            if (d !== 0) player.diamonds = Math.max(0, (player.diamonds || 0) + d);
            if (g !== 0) player.gold = Math.max(0, (player.gold || 0) + g);
            saveGame();
            const parts = [d !== 0 ? `${Math.abs(d).toLocaleString()} diamonds` : '', g !== 0 ? `${Math.abs(g).toLocaleString()} gold` : ''].filter(Boolean).join(' and ');
            if (d < 0 || g < 0) {
                showModal('Refund applied', `${parts} were removed for a refund.`, '<div style="text-align:center; margin-top:8px;"><img src="assets/icons/diamondiconsmall_q85.webp" alt="" style="width:72px;height:72px;object-fit:contain;"></div>');
            } else {
                showPurchaseSuccess(d, g);
            }
        }
        return n;
    } catch (e) {
        console.warn('Top-up claim failed:', e);
        return 0;
    }
}

// After a top-up is opened, check every 15 seconds. Stop once diamonds are added, or after 5 minutes.
function startTopUpWatch() {
    let tries = 0;
    const id = setInterval(async () => {
        tries++;
        const n = await claimDiamondTopups();
        if (n > 0 || tries >= 20) clearInterval(id);
    }, 15000);
}
window.startTopUpWatch = startTopUpWatch;

// Sync the save for a signed-in player. Reloads once if the cloud save is newer than this browser's.
// A browser with no save and no session is a first play: the sign-in page signs the player in first.
async function cloudStart() {
    if (!cloudInitClient()) return;
    try {
        let { data: { session } } = await cloudClient.auth.getSession();
        if (!session) {
            if (!localStorage.getItem('ragnatale_save')) return; // first play: waiting for the sign-in page
            const r = await cloudClient.auth.signInAnonymously();
            if (r.error) throw r.error;
            session = r.data.session;
        }
        cloudUserId = session.user.id;
        const { data, error } = await cloudClient.from('saves').select('data, updated_at').eq('user_id', cloudUserId).maybeSingle();
        if (error) throw error;
        const localAt = Number(localStorage.getItem('ragnatale_save_at')) || 0;
        if (data) {
            const cloudAt = Date.parse(data.updated_at);
            if (cloudAt > localAt + 1000) {
                localStorage.setItem('ragnatale_save', JSON.stringify(data.data));
                localStorage.setItem('ragnatale_save_at', String(cloudAt));
                location.reload();
                return;
            }
        }
        await claimDiamondTopups();
        if (typeof playBillingStart === 'function') playBillingStart(); // Android app: Play prices and unfinished purchases
        cloudPushProfile();
        if (typeof player !== 'undefined') syncServerMail();
        if (typeof referralOnSignIn === 'function') referralOnSignIn(); // invite link code, and invite rewards that are due
        cloudStatsStart();
        cloudCheckAdmin();
        if (!cloudListening) {
            cloudListening = true;
            // Also check when the player returns to the tab (a payment may have finished in another tab)
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') claimDiamondTopups(); });
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cloudFlush(); });
            window.addEventListener('pagehide', cloudFlush);
        }
    } catch (e) {
        console.warn('Cloud save unavailable, this browser only:', e);
    }
}

// First-play sign-in helpers. Each returns false when the cloud is unavailable; the game then continues on this browser only.
async function cloudHasSession() {
    if (!cloudInitClient()) return false;
    try {
        const { data: { session } } = await cloudClient.auth.getSession();
        return !!session;
    } catch (e) { return false; }
}
// Cloudflare Turnstile site key (public). Supabase checks the token against the secret key set in its dashboard.
const TURNSTILE_SITE_KEY = '0x4AAAAAAF4dLDqdgb20d9iY';
let turnstileWidgetId = null;
let turnstileResolve = null;

// Gets a fresh CAPTCHA token from the widget on the sign-in page. Resolves null if it is unavailable or times out.
function cloudCaptchaToken() {
    return new Promise(resolve => {
        const box = document.getElementById('turnstile-box');
        if (!window.turnstile || !box) { resolve(null); return; }
        const finish = (token) => {
            const r = turnstileResolve;
            turnstileResolve = null;
            if (r) r(token);
        };
        turnstileResolve = resolve;
        setTimeout(() => finish(null), 60000);
        if (turnstileWidgetId === null) {
            turnstileWidgetId = turnstile.render(box, {
                sitekey: TURNSTILE_SITE_KEY,
                callback: (token) => finish(token),
                'error-callback': () => finish(null),
                'expired-callback': () => finish(null),
            });
        } else {
            turnstile.reset(turnstileWidgetId);
        }
    });
}

async function cloudSignInAnonymous() {
    if (!cloudInitClient()) return false;
    try {
        const captchaToken = await cloudCaptchaToken();
        if (!captchaToken) throw new Error('CAPTCHA was not completed');
        const r = await cloudClient.auth.signInAnonymously({ options: { captchaToken } });
        if (r.error) throw r.error;
        return true;
    } catch (e) {
        console.warn('Anonymous sign-in failed, this browser only:', e);
        return false;
    }
}
async function cloudSignInGmail() {
    if (!cloudInitClient()) return false;
    try {
        const g = cloudGoogleUseBrowser ? null : await cloudAppGoogleToken();
        if (g) {
            if (g.cancelled && !cloudGoogleRefused(g)) { cloudGoogleCancelled(g); return true; }
        }
        if (g && !g.cancelled) {
            cloudBusy('Signing in...');
            const { error } = await cloudClient.auth.signInWithIdToken({ provider: 'google', token: g.idToken, nonce: g.nonce });
            if (error) throw error;
            location.reload(); // the normal start finds the signed-in player
            return true;
        }
        if (cloudAppOAuth()) return await cloudAppOAuthStart((opts) => cloudClient.auth.signInWithOAuth({ provider: 'google', options: opts }));
        // Google sends the browser back to this page, already signed in
        const { error } = await cloudClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
        if (error) throw error;
        return true;
    } catch (e) {
        cloudBusy(null);
        console.warn('Gmail sign-in failed, this browser only:', e);
        if (typeof IS_CAP_APP !== 'undefined' && IS_CAP_APP && e && e.message && typeof floatFailAt === 'function') { floatFailAt('Gmail sign-in failed: ' + e.message); return true; }
        return false;
    }
}

// Called after every local save: only marks the save as changed
function cloudSaveSoon() {
    if (!cloudDisabled && !friendTentVisiting()) cloudDirty = true;
}

// Uploads the save if it changed since the last upload (never while a friend's tent is open: `player` is their copy then)
function cloudFlush() {
    if (!cloudDirty || !cloudClient || !cloudUserId || cloudDisabled || friendTentVisiting()) return;
    const json = JSON.stringify(player);
    cloudDirty = false;
    if (json === cloudLastPushed) return;
    cloudLastPushed = json;
    cloudPushProfile();
    // updated_at is the local save time, so the next start sees the same timestamp and does not reload the page
    const localAt = Number(localStorage.getItem('ragnatale_save_at')) || Date.now();
    cloudClient.from('saves').upsert({ user_id: cloudUserId, data: player, updated_at: new Date(localAt).toISOString() })
        .then(({ error }) => { if (error) { console.warn('Cloud save failed:', error.message); cloudLastPushed = null; cloudDirty = true; } });
}

// ---- Friends, player IDs and server mail (needs supabase/friends.sql) ----

// Warded Tower leaderboard (see supabase/tower_leaderboard_strict.sql): the server starts the run and keeps the clock.
// Each cleared floor is reported in order; the server checks it and records the time it measured itself.
let towerRunPromise = null;            // resolves to the server's run id, or null when it cannot be used
let towerReportChain = Promise.resolve(); // floor reports go one after another, in floor order
function startTowerRun(team) {
    towerReportChain = Promise.resolve();
    if (!cloudClient || !cloudUserId) { towerRunPromise = Promise.resolve(null); return; }
    const ids = (team || []).filter(Boolean).slice(0, 2);
    const done = ({ data, error }) => { if (error) { console.warn('Tower run not started on the server:', error.message); return null; } return data; };
    // With the team (supabase/tower_team.sql); falls back to the older no-team call when that is not installed
    towerRunPromise = cloudClient.rpc('start_tower_run', { p_team: ids })
        .then(res => res.error ? cloudClient.rpc('start_tower_run').then(done) : done(res), () => null);
}
function reportTowerFloor(floor) {
    const run = towerRunPromise;
    if (!run) return;
    towerReportChain = towerReportChain
        .then(() => run)
        .then(id => {
            if (!id) return;
            return cloudClient.rpc('tower_floor_clear', { p_run: id, p_floor: floor })
                .then(({ error }) => { if (error) console.warn('Tower floor not recorded:', error.message); });
        })
        .catch(() => {});
}
async function fetchTowerLeaderboard() {
    if (!cloudClient || !cloudUserId) return { error: 'signin' };
    try {
        const { data, error } = await cloudClient.rpc('tower_leaderboard');
        if (error) return { error: error.message };
        return { rows: data || [] };
    } catch (e) { return { error: 'offline' }; }
}

// The public card other players see: name, base level and avatar (the friend ID is made by the server)
let cloudProfileKey = null; // the last profile row the server accepted; unchanged profiles are not sent again
function cloudPushProfile() {
    if (!cloudClient || !cloudUserId || cloudDisabled || typeof player === 'undefined' || friendTentVisiting()) return;
    const av = player.avatar || '';
    const avatar = av.startsWith('assets/') || (av.startsWith('data:image') && av.length < 20000) ? av : '';
    const row = { user_id: cloudUserId, name: String(player.name || 'Hero').slice(0, 20), base_lv: player.baseLv || 1, avatar };
    const key = JSON.stringify(row);
    if (key === cloudProfileKey) return;
    cloudClient.from('profiles')
        .upsert(row, { onConflict: 'user_id' })
        .then(({ error }) => {
            if (error) console.warn('Profile save failed:', error.message);
            else cloudProfileKey = key;
        });
}

// Asks the server whether another player already uses this name (case ignored; your own name is free).
// Resolves to true (taken), false (free) or null (cloud or name check unavailable: the name is allowed).
async function cloudNameTaken(name) {
    if (!cloudInitClient() || !cloudUserId) return null;
    try {
        const { data, error } = await cloudClient.rpc('name_available', { p_name: String(name || '') });
        if (error) throw error;
        return data === false;
    } catch (e) {
        console.warn('Name check unavailable:', e);
        return null;
    }
}

// Calls a friends function on the server. Resolves to { data } or { error } with a message the player can read.
async function friendRpc(fn, args) {
    if (!cloudInitClient() || !cloudUserId) return { error: 'Friends need the cloud. Sign in to use them.' };
    try {
        const { data, error } = await cloudClient.rpc(fn, args || {});
        if (error) {
            if (/Could not find the function|does not exist/i.test(error.message || '')) {
                // Name the missing function, so it is clear which SQL file has not been run on the server
                const missing = (error.message.match(/function (?:public\.)?([a-z_]+)/i) || [])[1] || fn;
                return { error: `Friends are not set up on the server yet (missing: ${missing}). Run the SQL files in supabase/.` };
            }
            return { error: error.message || 'Friends are not available right now.' };
        }
        return { data };
    } catch (e) {
        console.warn('Friends unavailable:', e);
        return { error: 'Friends are not available right now.' };
    }
}

const friendApi = {
    list: () => friendRpc('list_friends'),
    requests: () => friendRpc('list_requests'),
    add: (query) => friendRpc('add_friend', { p_query: query }),
    accept: (userId) => friendRpc('accept_friend_request', { p_from: userId }),
    decline: (userId) => friendRpc('decline_friend_request', { p_from: userId }),
    cancel: (userId) => friendRpc('cancel_friend_request', { p_to: userId }),
    remove: (userId) => friendRpc('remove_friend', { p_friend: userId }),
    sendGift: (userId) => friendRpc('send_friend_gift', { p_friend: userId }),
    restoreStreak: (userId) => friendRpc('restore_friend_streak', { p_friend: userId }),
    visitTent: (userId) => friendRpc('visit_friend_tent', { p_friend: userId }),
    towerRewards: (userId, floors) => friendRpc('send_tower_rewards', { p_friend: userId, p_floors: floors }),
    visitors: () => friendRpc('my_tent_visitors'),
    pagerSend: (toId, body) => friendRpc('pager_send', { p_to: toId, p_body: body }),
    pagerThread: (withId) => friendRpc('pager_thread', { p_with: withId }),
    pagerInbox: () => friendRpc('pager_inbox'),
    pagerUnread: () => friendRpc('pager_unread'),
    pagerHide: (withId) => friendRpc('pager_hide_conversation', { p_with: withId }),
};

// Copies unclaimed server mail (friend gifts) into the mailbox once. Negative ids keep them apart from local mail.
async function syncServerMail() {
    if (!cloudInitClient() || !cloudUserId || cloudDisabled || friendTentVisiting()) return false;
    try {
        const { data, error } = await cloudClient.from('mail')
            .select('id, title, sender, message, rewards, sent_at')
            .eq('recipient_id', cloudUserId).is('claimed_at', null)
            .order('sent_at', { ascending: true }).limit(100);
        if (error) throw error;
        if (!Array.isArray(player.mailBox)) player.mailBox = [];
        let added = 0;
        for (const row of data || []) {
            const id = -Number(row.id);
            if (player.mailBox.some(m => m.id === id)) continue;
            player.mailBox.unshift({ id, serverId: Number(row.id), title: row.title, sender: row.sender, message: row.message, rewards: row.rewards || {}, claimed: false, sentAt: Date.parse(row.sent_at) || Date.now() });
            added++;
        }
        if (added) {
            if (typeof renderMailBox === 'function') renderMailBox();
            if (typeof updateTownAlerts === 'function') updateTownAlerts();
        }
        return added > 0;
    } catch (e) {
        console.warn('Mail sync unavailable:', e);
        return false;
    }
}

// Marks a server mail as claimed and returns the rewards the server stored for it.
// Resolves to { rewards } or { error }. A mail already claimed on another device gives empty rewards.
async function claimServerMail(serverId) {
    if (!cloudInitClient() || !cloudUserId) return { error: 'Mail needs the cloud. Sign in to claim it.' };
    try {
        const { data, error } = await cloudClient.rpc('claim_mail', { p_id: serverId });
        if (error) {
            if (/not claimable/i.test(error.message || '')) return { rewards: {} };
            return { error: error.message || 'Could not claim this mail right now.' };
        }
        return { rewards: data || {} };
    } catch (e) {
        console.warn('Claim unavailable:', e);
        return { error: 'Could not claim this mail right now.' };
    }
}

// Guest players can bind a Gmail later from Settings. The same user and save are kept.
async function cloudCurrentUser() {
    if (!cloudInitClient()) return null;
    try {
        const { data: { user } } = await cloudClient.auth.getUser();
        return user || null;
    } catch (e) { return null; }
}
// A failed Gmail link comes back on the page URL (?error_description=... or #error_description=...).
// Keep the reason so Settings can show it, then clean the URL.
(function captureBindError() {
    try {
        const q = new URLSearchParams(location.search);
        const h = new URLSearchParams(location.hash.replace(/^#/, ''));
        const desc = h.get('error_description') || q.get('error_description') || h.get('error') || q.get('error');
        if (!desc) return;
        window.bindErrorMsg = 'Gmail link failed: ' + desc.replace(/\+/g, ' ');
        history.replaceState(null, '', location.pathname);
    } catch (e) { /* ignore */ }
})();
// Binds a Gmail to the guest account: Google sign-in is linked to the same user, so the id and save are kept.
// The page leaves for Google and comes back linked.
async function cloudBindGmail() {
    const user = await cloudCurrentUser();
    if (!user) return { error: 'Cloud save is not signed in on this browser.' };
    if (!user.is_anonymous) return { error: 'This account is already linked.' };
    try {
        const g = cloudGoogleUseBrowser ? null : await cloudAppGoogleToken();
        if (g) {
            if (g.cancelled && !cloudGoogleRefused(g)) { cloudGoogleCancelled(g); return { sent: true }; }
        }
        if (g && !g.cancelled) {
            cloudBusy('Linking Gmail...');
            await cloudAppLinkIdToken(g);
            location.reload(); // back as the same player, now linked
            return { sent: true };
        }
        if (cloudAppOAuth()) {
            if (!(await cloudAppOAuthStart((opts) => cloudClient.auth.linkIdentity({ provider: 'google', options: opts })))) throw new Error('Could not open Google sign-in');
            return { sent: true };
        }
        const { error } = await cloudClient.auth.linkIdentity({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
        if (error) throw error;
        return { sent: true };
    } catch (e) {
        cloudBusy(null);
        console.warn('Bind Gmail failed:', e);
        return { error: (e && e.message) ? e.message : 'Could not start Gmail linking right now.' };
    }
}

// Used by reset: removes the cloud save, signs this browser out and stops any pending write.
// Signing out makes the next start show the sign-in page again.
async function cloudDeleteSave() {
    cloudDisabled = true;
    cloudDirty = false;
    if (!cloudClient) return;
    try {
        if (cloudUserId) {
            await cloudClient.from('saves').delete().eq('user_id', cloudUserId);
            // Also free the player name (profiles holds the unique name)
            await cloudClient.from('profiles').delete().eq('user_id', cloudUserId);
        }
        await cloudClient.auth.signOut({ scope: 'local' });
    } catch (e) {
        console.warn('Cloud reset failed:', e);
    }
}

// Settings → Sign out (linked accounts only): saves the latest progress to the cloud first, then signs this
// device out and clears the local copy, so the next start shows the sign-in page and another account starts clean.
// Returns false when the save could not reach the cloud (the player stays signed in).
async function cloudSignOut() {
    if (!cloudClient) return false;
    try {
        if (cloudUserId && !cloudDisabled) {
            const localAt = Number(localStorage.getItem('ragnatale_save_at')) || Date.now();
            const { error } = await cloudClient.from('saves').upsert({ user_id: cloudUserId, data: player, updated_at: new Date(localAt).toISOString() });
            if (error) throw error;
        }
        cloudDisabled = true;
        cloudDirty = false;
        await cloudClient.auth.signOut({ scope: 'local' });
    } catch (e) {
        console.warn('Sign out failed:', e);
        return false;
    }
    localStorage.removeItem('ragnatale_save');
    localStorage.removeItem('ragnatale_save_at');
    return true;
}

// ---- Play stats and the developer check (needs supabase/admin.sql) ----

// Counts the seconds the game is open and visible, and sends them about once a minute (client total)
let statsPendingSec = 0;
let statsLastFlushAt = 0;
let statsTimer = null;
function cloudStatsStart() {
    if (statsTimer || !cloudClient) return;
    statsTimer = setInterval(() => {
        if (document.visibilityState === 'visible') statsPendingSec = Math.min(120, statsPendingSec + 1);
        if (statsPendingSec >= 60) cloudStatsFlush();
    }, 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') cloudStatsFlush(); });
    window.addEventListener('pagehide', cloudStatsFlush);
    // A browser driven by automation (not a player): logged once per visit
    if (navigator.webdriver) cloudLogSuspicious('webdriver');
}
function cloudStatsFlush() {
    if (!statsPendingSec || !cloudClient || !cloudUserId || cloudDisabled) return;
    // The server allows one call every 20 seconds; time waits until the next allowed call
    if (Date.now() - statsLastFlushAt < 21000) return;
    const secs = statsPendingSec;
    statsPendingSec = 0;
    statsLastFlushAt = Date.now();
    cloudClient.rpc('touch_stats', { p_seconds: secs }).then(({ error }) => {
        if (error) console.warn('Play stats not saved:', error.message);
    });
}
// One use of a game function (shown on the developer dashboard). At most one call per function every 5 seconds.
const featureLastSent = {};
function trackFeature(name) {
    if (!name || !cloudClient || !cloudUserId || cloudDisabled) return;
    const now = Date.now();
    if (featureLastSent[name] && now - featureLastSent[name] < 5000) return;
    featureLastSent[name] = now;
    cloudClient.rpc('log_feature', { p_feature: name }).then(() => {});
}
function cloudLogSuspicious(kind) {
    if (!cloudClient || !cloudUserId || cloudDisabled) return;
    cloudClient.rpc('log_suspicious', { p_kind: kind, p_detail: null }).then(() => {});
}
// Loads the developer dashboard only when the server confirms the signed-in account is the owner
function cloudCheckAdmin() {
    if (!cloudClient || !cloudUserId || cloudDisabled) return;
    cloudClient.rpc('admin_check').then(({ data, error }) => {
        if (error || data !== true) return;
        window.isOwnerAccount = true; // the admin account is not shaded or locked by the intro guide
        const sm = document.getElementById('send-mail-btn'); // Send Mail is for the developer only
        if (sm) sm.classList.remove('hidden');
        document.getElementById('library-dev-btn')?.classList.remove('hidden'); // Library is for the developer only
        const s = document.createElement('script');
        s.src = 'js/admin.js?v=20261126v';
        document.head.appendChild(s);
    });
}

// ---- Gmail sign-in in the Capacitor app (android-cap/) ----
// Google refuses sign-in inside an app's WebView, so the app opens Google in a browser tab (Browser plugin).
// Supabase then sends the tab to app-login.html on this site, which opens com.runethread.game://login-callback with an
// intent link naming the app's package (a bare custom-scheme redirect could make Android offer other apps).
// That reopens the app (AndroidManifest); the page takes the session from the link and reloads, so the normal
// start (firstPlayStart) finds the signed-in player.
const CLOUD_APP_REDIRECT = 'com.runethread.game://login-callback';
// Newer app builds sign in with Google's own account sheet instead (RuneThread.googleSignIn): no browser at all.
// The Web client ID is the one set in Supabase → Authentication → Providers → Google.
const GOOGLE_WEB_CLIENT_ID = '160802891253-m98q99u2bstu3k9s4v31clmpm8115ql3.apps.googleusercontent.com';
// {idToken, nonce} | {cancelled: true} | null (not the app, or an app build without googleSignIn: use the browser)
async function cloudAppGoogleToken() {
    const n = typeof rtNative === 'function' ? rtNative() : null;
    if (!n || !n.RuneThread || !window.crypto || !crypto.subtle) return null;
    const raw = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))), b => b.toString(16).padStart(2, '0')).join('');
    try {
        const r = await n.RuneThread.googleSignIn({ clientId: GOOGLE_WEB_CLIENT_ID, nonce: hash });
        if (r && r.cancelled) return { cancelled: true, reason: r.reason || '' };
        if (!r || !r.idToken) throw new Error('no Google token');
        return { idToken: r.idToken, nonce: raw };
    } catch (e) {
        if ((e && e.code === 'UNIMPLEMENTED') || /not implemented/i.test((e && e.message) || '')) return null;
        throw e;
    }
}
// Google's account sheet closed without a token: the player cancelled, or Google refused this app (then the sheet
// closes by itself, e.g. while a new signing key is not accepted yet). The next tap signs in through the browser
// instead (app-login.html brings it back), so a refused sheet never blocks sign-in.
let cloudGoogleUseBrowser = false;
// Google refused this app's key ("[16] Account reauth failed"): no point asking the player to tap again, the browser
// sign-in starts at once (and is used for the rest of this visit)
function cloudGoogleRefused(g) {
    if (!g || !/\[16\]|reauth/i.test(g.reason || '') || !cloudAppOAuth()) return false;
    cloudGoogleUseBrowser = true;
    return true;
}
function cloudGoogleCancelled(g) {
    if (!cloudAppOAuth()) return;
    cloudGoogleUseBrowser = true;
    const why = g && g.reason ? ' (' + g.reason + ')' : '';
    if (typeof floatFailAt === 'function') floatFailAt('Gmail sign-in did not finish' + why + '. Tap Gmail again to sign in with the browser.');
}
// Full-screen "Signing in..." with a spinner while the app signs in and reloads (null removes it)
function cloudBusy(text) {
    let el = document.getElementById('cloud-busy');
    if (!text) { if (el) el.remove(); return; }
    if (!el) {
        el = document.createElement('div');
        el.id = 'cloud-busy';
        el.style.cssText = 'position:fixed; inset:0; z-index:250; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:16px; background:rgba(5,10,20,.8); color:#e9edf5; font:700 18px sans-serif;';
        el.innerHTML = '<div style="width:44px; height:44px; border:4px solid rgba(251,191,36,.25); border-top-color:#fbbf24; border-radius:50%; animation:cloudBusySpin .8s linear infinite;"></div><div></div>'
            + '<style>@keyframes cloudBusySpin { to { transform: rotate(360deg); } }</style>';
        document.body.appendChild(el);
    }
    el.children[1].textContent = text;
}
// Links a Google token to the signed-in guest (supabase-js 2.45 has no call for this, so the auth server directly)
async function cloudAppLinkIdToken(g) {
    const { data } = await cloudClient.auth.getSession();
    const at = data && data.session && data.session.access_token;
    if (!at) throw new Error('Not signed in');
    const res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=id_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + at },
        body: JSON.stringify({ provider: 'google', id_token: g.idToken, nonce: g.nonce, link_identity: true }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.msg || j.error_description || j.message || ('error ' + res.status));
    if (j.access_token && j.refresh_token) {
        const { error } = await cloudClient.auth.setSession({ access_token: j.access_token, refresh_token: j.refresh_token });
        if (error) throw error;
    }
}
const CLOUD_APP_BRIDGE = 'https://rune-thread.com/app-login.html';
function cloudAppOAuth() {
    const n = typeof rtNative === 'function' ? rtNative() : null;
    return n && n.Browser && n.App ? n : null;
}
async function cloudAppOAuthStart(start) {
    const n = cloudAppOAuth();
    const { data, error } = await start({ redirectTo: CLOUD_APP_BRIDGE, skipBrowserRedirect: true });
    if (error) throw error;
    if (!data || !data.url) return false;
    await n.Browser.open({ url: data.url });
    return true;
}
(function cloudAppOAuthListen() {
    const n = cloudAppOAuth();
    if (!n) return;
    n.App.addListener('appUrlOpen', async (ev) => {
        const url = (ev && ev.url) || '';
        if (url.indexOf(CLOUD_APP_REDIRECT) !== 0) return;
        try { await n.Browser.close(); } catch (e) { /* already closed */ }
        if (!cloudInitClient()) return;
        try {
            const u = new URL(url.replace(/^com\.runethread\.game:\/\//, 'https://app/'));
            const h = new URLSearchParams(u.hash.replace(/^#/, ''));
            u.searchParams.forEach((v, k) => { if (!h.has(k)) h.set(k, v); }); // app-login.html sends them as the query
            const err = h.get('error_description') || u.searchParams.get('error_description');
            if (err) throw new Error(err.replace(/\+/g, ' '));
            const code = u.searchParams.get('code');
            if (code) {
                const { error } = await cloudClient.auth.exchangeCodeForSession(code);
                if (error) throw error;
            } else if (h.get('access_token')) {
                const { error } = await cloudClient.auth.setSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token') });
                if (error) throw error;
            }
            location.reload();
        } catch (e) {
            console.warn('Gmail sign-in in the app failed:', e);
            if (typeof floatFailAt === 'function') floatFailAt('Gmail sign-in failed: ' + ((e && e.message) || 'please try again'));
        }
    });
})();

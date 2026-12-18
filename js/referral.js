// ==========================================
// INVITE (REFERRAL) REWARDS
// The player ID is also the invite code. A link like https://rune-thread.com/?ref=ABCD1234 saves the code on
// this device; it is sent to the server once the player is signed in with Gmail (apply_referral). Players can
// also type a code in the Invite tab of the Friends page. Rewards come as server mail when the invited player
// reaches Lv. 10, 30 and 50, plus recruiter rewards for the inviter. All rules live in supabase/referrals.sql.
// ==========================================

const REFERRAL_KEY = 'rt_ref_code';
const REFERRAL_SITE = 'https://rune-thread.com/';
const referralState = { loaded: false, loading: false, error: '', data: null, busy: false, msg: '', msgErr: false };

// ?ref=CODE in the address: keep the code for later and take it out of the address bar
(function referralCaptureLink() {
    try {
        const params = new URLSearchParams(location.search);
        const code = (params.get('ref') || '').trim().toUpperCase();
        if (!code) return;
        if (/^[A-Z0-9]{8}$/.test(code)) localStorage.setItem(REFERRAL_KEY, code);
        params.delete('ref');
        const rest = params.toString();
        history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (e) { /* no storage: the code can still be typed in by hand */ }
})();

function referralLink(code) { return `${REFERRAL_SITE}?ref=${encodeURIComponent(code)}`; }

// After sign-in: use a saved link code (Gmail accounts only), then collect any rewards that are due
async function referralOnSignIn() {
    if (typeof cloudUserId === 'undefined' || !cloudUserId) return;
    let saved = null;
    try { saved = localStorage.getItem(REFERRAL_KEY); } catch (e) { }
    if (saved) {
        const user = typeof cloudCurrentUser === 'function' ? await cloudCurrentUser() : null;
        if (user && !user.is_anonymous) {
            const res = await friendRpc('apply_referral', { p_code: saved });
            if (/not available right now|not set up on the server/i.test(res.error || '')) return; // keep the code and try again next time
            try { localStorage.removeItem(REFERRAL_KEY); } catch (e) { }
            if (res.error) showFloatNotice(`Invite code ${saved}: ${res.error}`);
            else showFloatNotice(`Joined with ${res.data.inviter}'s invite! A Welcome Gift is in your mailbox.`);
        }
    }
    await friendRpc('referral_tick');
    if (typeof syncServerMail === 'function') syncServerMail();
}

async function loadReferralStatus() {
    if (referralState.loading) return;
    referralState.loading = true;
    await friendRpc('referral_tick'); // rewards that came due since the last visit
    const res = await friendRpc('referral_status');
    referralState.loading = false;
    referralState.loaded = true;
    referralState.error = res.error || '';
    if (!res.error) referralState.data = res.data;
    if (typeof syncServerMail === 'function') syncServerMail();
    if (typeof friendState !== 'undefined' && friendState.tab === 'invite') renderFriendPage();
}

function setReferralMsg(msg, isErr) {
    referralState.msg = msg || '';
    referralState.msgErr = !!isErr;
    if (typeof friendState !== 'undefined' && friendState.tab === 'invite') renderFriendPage();
}

async function shareReferralLink() {
    const code = referralState.data && referralState.data.my_code;
    if (!code) return;
    const link = referralLink(code);
    const text = `Play Rune Thread with me! Join with my invite and we both get rewards: ${link}`;
    if (navigator.share) {
        try { await navigator.share({ title: 'Rune Thread', text, url: link }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try {
        await navigator.clipboard.writeText(text);
        setReferralMsg('Invite link copied. Paste it to your friends!');
    } catch (e) {
        setReferralMsg(`Your invite link: ${link}`);
    }
}

async function applyReferralFromInput() {
    if (referralState.busy) return;
    const input = document.getElementById('referral-code-input');
    const code = (input && input.value || '').trim();
    if (!code) { setReferralMsg('Type your friend\'s invite code (their player ID).', true); return; }
    referralState.busy = true;
    const res = await friendRpc('apply_referral', { p_code: code });
    referralState.busy = false;
    if (res.error) { setReferralMsg(res.error, true); return; }
    try { localStorage.removeItem(REFERRAL_KEY); } catch (e) { }
    setReferralMsg(`Joined with ${res.data.inviter}'s invite! A Welcome Gift is in your mailbox.`);
    if (typeof refreshFriends === 'function') refreshFriends(); // the inviter is now a friend
    loadReferralStatus();
}

function referralRewardText(r) {
    if (!r) return '';
    const parts = [];
    if (r.chest === 'costume') parts.push('Costume Box');
    const rest = { ...r };
    if (r.chest === 'costume') delete rest.chest;
    const t = typeof mailRewardText === 'function' ? mailRewardText(rest) : '';
    if (t) parts.push(t);
    return parts.join(', ');
}

// Progress line for one invited player
function referralInviteeHint(p, cfg) {
    const next = (cfg.milestones || []).find(m => m.lv > (p.paid_lv || 0));
    if (!next) return 'All invite rewards collected.';
    if ((p.base_lv || 1) >= next.lv) {
        const due = Date.parse(p.since) + next.wait_days * 86400000;
        if (due > Date.now()) return `Reached Lv. ${next.lv}. Reward arrives in ${Math.max(1, Math.ceil((due - Date.now()) / 3600000))} h.`;
        return `Reached Lv. ${next.lv}. Reward on its way.`;
    }
    return `Next reward at Lv. ${next.lv}.`;
}

function renderInviteTab(list) {
    if (!referralState.loaded) {
        list.innerHTML = '<div class="friend-empty">Loading invites...</div>';
        loadReferralStatus();
        return;
    }
    if (referralState.error) {
        list.innerHTML = `<div class="friend-empty">${escapeHtml(referralState.error)}</div>`;
        return;
    }
    const d = referralState.data || {};
    const cfg = d.cfg || {};
    const msg = referralState.msg ? `<div class="invite-msg${referralState.msgErr ? ' err' : ''}">${escapeHtml(referralState.msg)}</div>` : '';

    const share = `
    <div class="friend-row invite-box">
        <div class="friend-info">
            <div class="friend-name">Invite Friends</div>
            <div class="friend-hint">Your invite code is your player ID: <strong class="invite-code">${escapeHtml(d.my_code || '--------')}</strong></div>
            <div class="friend-hint">${d.linked ? 'Friends who join with your link or code get a Welcome Gift, and you both get rewards as they level up.' : 'Link your Gmail in Settings so your invites can earn rewards.'}</div>
        </div>
        <div class="friend-actions"><button class="friend-btn" onclick="shareReferralLink()">Share Invite Link</button></div>
    </div>`;

    let enter = '';
    if (d.referred_by) {
        enter = `<div class="friend-row invite-box"><div class="friend-info"><div class="friend-bond">You joined with <strong>${escapeHtml(d.referred_by)}</strong>'s invite.</div></div></div>`;
    } else if (d.can_enter) {
        const until = d.enter_until ? new Date(d.enter_until).toLocaleDateString() : '';
        enter = `
        <div class="friend-row invite-box">
            <div class="friend-info">
                <div class="friend-bond">Were you invited? Enter your friend's code</div>
                <div class="friend-hint">Before Lv. ${(cfg.enter_max_lv || 9) + 1}${until ? `, until ${until}` : ''}. Reward: ${escapeHtml(referralRewardText(cfg.welcome))}.</div>
            </div>
            <div class="friend-actions invite-enter">
                <input id="referral-code-input" type="text" maxlength="8" placeholder="Invite code" onkeydown="if (event.key === 'Enter') applyReferralFromInput()">
                <button class="friend-btn" onclick="applyReferralFromInput()">Use Code</button>
            </div>
        </div>`;
    } else if (d.enter_reason === 'link') {
        enter = `<div class="friend-row invite-box"><div class="friend-info"><div class="friend-hint">Got an invite code? Link your Gmail in Settings first, then enter it here.</div></div></div>`;
    }

    const rewardsRows = (cfg.milestones || []).map(m =>
        `<div class="invite-reward"><span>Friend reaches Lv. ${m.lv}</span><span>Friend: ${escapeHtml(referralRewardText(m.invitee))}</span><span>You: ${escapeHtml(referralRewardText(m.inviter))}</span></div>`).join('');
    const tiersDone = new Set(d.tiers || []);
    const tierRows = (cfg.tiers || []).map(t =>
        `<div class="invite-reward${tiersDone.has(t.count) ? ' done' : ''}"><span>${t.count} friend${t.count > 1 ? 's reach' : ' reaches'} Lv. 10</span><span>${escapeHtml(referralRewardText(t.rewards))}</span><span>${tiersDone.has(t.count) ? 'Received' : `${Math.min(d.counted || 0, t.count)} / ${t.count}`}</span></div>`).join('');
    const rewards = `
    <div class="friend-row invite-box invite-table">
        <div class="friend-info">
            <div class="friend-bond">Invite Rewards</div>
            ${rewardsRows}
            <div class="friend-bond" style="margin-top:10px;">Recruiter Rewards</div>
            ${tierRows}
            <div class="friend-hint">Rewards arrive in your mailbox. Your first ${cfg.paid_invites || 20} invited friends who reach Lv. 10 count; up to ${cfg.daily_invites || 3} new invites a day.</div>
        </div>
    </div>`;

    const invited = (d.invited || []).map(p => `
    <div class="friend-row">
        <div class="friend-avatar">${typeof friendAvatarHTML === 'function' ? friendAvatarHTML(p.avatar) : ''}</div>
        <div class="friend-info">
            <div class="friend-name">${escapeHtml(p.name || 'Hero')}</div>
            <div class="friend-lv">Lv. <strong>${p.base_lv || 1}</strong></div>
            <div class="friend-hint">${escapeHtml(referralInviteeHint(p, cfg))}</div>
        </div>
    </div>`).join('');
    const invitedHead = `<div class="invite-head">Invited friends (${(d.invited || []).length})</div>`;

    list.innerHTML = msg + share + enter + rewards + invitedHead + (invited || '<div class="friend-empty">No invited friends yet. Share your link!</div>');
}

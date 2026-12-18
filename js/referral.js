// ==========================================
// INVITE (REFERRAL) REWARDS
// The player ID is also the invite code. A link like https://rune-thread.com/?ref=ABCD1234 saves the code on
// this device; it is sent to the server once the player is signed in with Gmail (apply_referral). Players can
// also type a code in the Invite tab of the Friends page. Rewards come as server mail when the invited player
// reaches Lv. 10, 30 and 50, plus recruiter rewards for the inviter. All rules live in supabase/referrals.sql.
// Text is English or Thai (rl(en, th)); server messages are translated in referralErrText.
// ==========================================

const REFERRAL_KEY = 'rt_ref_code';
const REFERRAL_SITE = 'https://rune-thread.com/';
const referralState = { loaded: false, loading: false, error: '', data: null, busy: false, msg: '', msgErr: false };

function referralThai() { return typeof currentLanguage !== 'undefined' && currentLanguage === 'th'; }
function rl(en, th) { return referralThai() ? th : en; }

// Server (supabase/referrals.sql) and friendRpc messages, in Thai when the game is in Thai
const REFERRAL_ERR_TH = [
    [/^Sign in first/i, () => 'กรุณาเข้าสู่ระบบก่อน'],
    [/^Link your Gmail in Settings to use an invite code/i, () => 'เชื่อมบัญชี Gmail ในหน้าตั้งค่าก่อน จึงจะใช้โค้ดเชิญได้'],
    [/^Type an invite code/i, () => 'กรุณาพิมพ์โค้ดเชิญ'],
    [/^You already used an invite code/i, () => 'คุณใช้โค้ดเชิญไปแล้ว'],
    [/^Invite codes can only be entered in your first (\d+) days/i, m => `ใส่โค้ดเชิญได้เฉพาะภายใน ${m[1]} วันแรกเท่านั้น`],
    [/^Invite codes can only be entered before Lv\. (\d+)/i, m => `ใส่โค้ดเชิญได้เฉพาะก่อนถึง Lv. ${m[1]} เท่านั้น`],
    [/^No player has this invite code/i, () => 'ไม่พบผู้เล่นที่มีโค้ดเชิญนี้'],
    [/^That is your own code/i, () => 'นี่คือโค้ดของคุณเอง'],
    [/^This player has not linked Gmail yet/i, () => 'ผู้เล่นนี้ยังไม่ได้เชื่อม Gmail จึงยังใช้โค้ดของเขาไม่ได้'],
    [/^You invited this player/i, () => 'คุณเป็นผู้เชิญผู้เล่นนี้ จึงใช้โค้ดของเขาไม่ได้'],
    [/^This player has reached today's invite limit/i, () => 'ผู้เล่นนี้เชิญครบจำนวนของวันนี้แล้ว ลองใหม่พรุ่งนี้'],
    [/^Friends need the cloud/i, () => 'ระบบเพื่อนต้องใช้คลาวด์ กรุณาเข้าสู่ระบบก่อน'],
    [/^Friends are not set up on the server yet \(missing: ([a-z_]+)\)/i, m => `ระบบนี้ยังไม่ได้ตั้งค่าบนเซิร์ฟเวอร์ (ขาด: ${m[1]})`],
    [/^Friends are not available right now/i, () => 'ระบบเพื่อนยังใช้งานไม่ได้ในขณะนี้'],
];
function referralErrText(msg) {
    msg = String(msg || '');
    if (!referralThai()) return msg;
    for (const [re, fn] of REFERRAL_ERR_TH) {
        const m = msg.match(re);
        if (m) return fn(m);
    }
    return msg;
}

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

function referralJoinedText(inviter) {
    return rl(`Joined with ${inviter}'s invite! A Welcome Gift is in your mailbox.`,
        `เข้าร่วมด้วยคำเชิญของ ${inviter} แล้ว! ของขวัญต้อนรับอยู่ในกล่องจดหมาย`);
}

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
            if (res.error) showFloatNotice(`${rl('Invite code', 'โค้ดเชิญ')} ${saved}: ${referralErrText(res.error)}`);
            else showFloatNotice(referralJoinedText(res.data.inviter));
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
    const text = rl(`Play Rune Thread with me! Join with my invite and we both get rewards: ${link}`,
        `มาเล่น Rune Thread ด้วยกัน! เข้าร่วมด้วยคำเชิญของฉัน แล้วเราจะได้รางวัลทั้งคู่: ${link}`);
    if (navigator.share) {
        try { await navigator.share({ title: 'Rune Thread', text, url: link }); return; }
        catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try {
        await navigator.clipboard.writeText(text);
        setReferralMsg(rl('Invite link copied. Paste it to your friends!', 'คัดลอกลิงก์เชิญแล้ว ส่งให้เพื่อนได้เลย!'));
    } catch (e) {
        setReferralMsg(`${rl('Your invite link', 'ลิงก์เชิญของคุณ')}: ${link}`);
    }
}

async function applyReferralFromInput() {
    if (referralState.busy) return;
    const input = document.getElementById('referral-code-input');
    const code = (input && input.value || '').trim();
    if (!code) { setReferralMsg(rl('Type your friend\'s invite code (their player ID).', 'พิมพ์โค้ดเชิญของเพื่อน (ไอดีผู้เล่นของเพื่อน)'), true); return; }
    referralState.busy = true;
    const res = await friendRpc('apply_referral', { p_code: code });
    referralState.busy = false;
    if (res.error) { setReferralMsg(referralErrText(res.error), true); return; }
    try { localStorage.removeItem(REFERRAL_KEY); } catch (e) { }
    setReferralMsg(referralJoinedText(res.data.inviter));
    if (typeof refreshFriends === 'function') refreshFriends(); // the inviter is now a friend
    loadReferralStatus();
}

const REFERRAL_CHEST_NAMES = {
    silver: ['Silver Chest', 'หีบเงิน'],
    gold: ['Gold Chest', 'หีบทอง'],
    costume: ['Costume Box', 'กล่องชุดแต่งกาย'],
};

function referralRewardText(r) {
    if (!r) return '';
    const parts = [];
    const chest = REFERRAL_CHEST_NAMES[r.chest];
    if (chest) parts.push(rl(chest[0], chest[1]));
    const rest = { ...r };
    if (chest) delete rest.chest;
    const t = typeof mailRewardText === 'function' ? mailRewardText(rest) : '';
    if (t) parts.push(t);
    return parts.join(', ');
}

// Progress line for one invited player
function referralInviteeHint(p, cfg) {
    const next = (cfg.milestones || []).find(m => m.lv > (p.paid_lv || 0));
    if (!next) return rl('All invite rewards collected.', 'รับรางวัลคำเชิญครบแล้ว');
    if ((p.base_lv || 1) >= next.lv) {
        const due = Date.parse(p.since) + next.wait_days * 86400000;
        if (due > Date.now()) {
            const h = Math.max(1, Math.ceil((due - Date.now()) / 3600000));
            return rl(`Reached Lv. ${next.lv}. Reward arrives in ${h} h.`, `ถึง Lv. ${next.lv} แล้ว รางวัลจะมาถึงในอีก ${h} ชม.`);
        }
        return rl(`Reached Lv. ${next.lv}. Reward on its way.`, `ถึง Lv. ${next.lv} แล้ว รางวัลกำลังส่งไปให้`);
    }
    return rl(`Next reward at Lv. ${next.lv}.`, `รางวัลถัดไปที่ Lv. ${next.lv}`);
}

function renderInviteTab(list) {
    if (!referralState.loaded) {
        list.innerHTML = `<div class="friend-empty">${rl('Loading invites...', 'กำลังโหลดคำเชิญ...')}</div>`;
        loadReferralStatus();
        return;
    }
    if (referralState.error) {
        list.innerHTML = `<div class="friend-empty">${escapeHtml(referralErrText(referralState.error))}</div>`;
        return;
    }
    const d = referralState.data || {};
    const cfg = d.cfg || {};
    const msg = referralState.msg ? `<div class="invite-msg${referralState.msgErr ? ' err' : ''}">${escapeHtml(referralState.msg)}</div>` : '';

    const share = `
    <div class="friend-row invite-box">
        <div class="friend-info">
            <div class="friend-name">${rl('Invite Friends', 'ชวนเพื่อน')}</div>
            <div class="friend-hint">${rl('Your invite code is your player ID', 'โค้ดเชิญของคุณคือไอดีผู้เล่น')}: <strong class="invite-code">${escapeHtml(d.my_code || '--------')}</strong></div>
            <div class="friend-hint">${d.linked
                ? rl('Friends who join with your link or code get a Welcome Gift, and you both get rewards as they level up.',
                    'เพื่อนที่เข้าร่วมด้วยลิงก์หรือโค้ดของคุณจะได้ของขวัญต้อนรับ และคุณทั้งคู่จะได้รางวัลเมื่อเพื่อนเลเวลอัป')
                : rl('Link your Gmail in Settings so your invites can earn rewards.', 'เชื่อม Gmail ในหน้าตั้งค่า เพื่อให้คำเชิญของคุณได้รับรางวัล')}</div>
        </div>
        <div class="friend-actions"><button class="friend-btn" onclick="shareReferralLink()">${rl('Share Invite Link', 'แชร์ลิงก์เชิญ')}</button></div>
    </div>`;

    let enter = '';
    if (d.referred_by) {
        const who = `<strong>${escapeHtml(d.referred_by)}</strong>`;
        enter = `<div class="friend-row invite-box"><div class="friend-info"><div class="friend-bond">${rl(`You joined with ${who}'s invite.`, `คุณเข้าร่วมด้วยคำเชิญของ ${who}`)}</div></div></div>`;
    } else if (d.can_enter) {
        const until = d.enter_until ? new Date(d.enter_until).toLocaleDateString(referralThai() ? 'th-TH' : undefined) : '';
        const maxLv = (cfg.enter_max_lv || 9) + 1;
        const reward = escapeHtml(referralRewardText(cfg.welcome));
        enter = `
        <div class="friend-row invite-box">
            <div class="friend-info">
                <div class="friend-bond">${rl('Were you invited? Enter your friend\'s code', 'มีเพื่อนชวนมาไหม? ใส่โค้ดของเพื่อน')}</div>
                <div class="friend-hint">${rl(`Before Lv. ${maxLv}${until ? `, until ${until}` : ''}. Reward: ${reward}.`,
                    `ก่อนถึง Lv. ${maxLv}${until ? ` ภายใน ${until}` : ''} รางวัล: ${reward}`)}</div>
            </div>
            <div class="friend-actions invite-enter">
                <input id="referral-code-input" type="text" maxlength="8" placeholder="${rl('Invite code', 'โค้ดเชิญ')}" onkeydown="if (event.key === 'Enter') applyReferralFromInput()">
                <button class="friend-btn" onclick="applyReferralFromInput()">${rl('Use Code', 'ใช้โค้ด')}</button>
            </div>
        </div>`;
    } else if (d.enter_reason === 'link') {
        enter = `<div class="friend-row invite-box"><div class="friend-info"><div class="friend-hint">${rl('Got an invite code? Link your Gmail in Settings first, then enter it here.',
            'มีโค้ดเชิญไหม? เชื่อม Gmail ในหน้าตั้งค่าก่อน แล้วค่อยใส่โค้ดที่นี่')}</div></div></div>`;
    }

    const rewardsRows = (cfg.milestones || []).map(m =>
        `<div class="invite-reward"><span>${rl(`Friend reaches Lv. ${m.lv}`, `เพื่อนถึง Lv. ${m.lv}`)}</span><span>${rl('Friend', 'เพื่อน')}: ${escapeHtml(referralRewardText(m.invitee))}</span><span>${rl('You', 'คุณ')}: ${escapeHtml(referralRewardText(m.inviter))}</span></div>`).join('');
    const tiersDone = new Set(d.tiers || []);
    const tierRows = (cfg.tiers || []).map(t =>
        `<div class="invite-reward${tiersDone.has(t.count) ? ' done' : ''}"><span>${rl(`${t.count} friend${t.count > 1 ? 's reach' : ' reaches'} Lv. 10`, `เพื่อน ${t.count} คนถึง Lv. 10`)}</span><span>${escapeHtml(referralRewardText(t.rewards))}</span><span>${tiersDone.has(t.count) ? rl('Received', 'รับแล้ว') : `${Math.min(d.counted || 0, t.count)} / ${t.count}`}</span></div>`).join('');
    const paid = cfg.paid_invites || 20, daily = cfg.daily_invites || 3;
    const rewards = `
    <div class="friend-row invite-box invite-table">
        <div class="friend-info">
            <div class="friend-bond">${rl('Invite Rewards', 'รางวัลคำเชิญ')}</div>
            ${rewardsRows}
            <div class="friend-bond" style="margin-top:10px;">${rl('Recruiter Rewards', 'รางวัลนักชวน')}</div>
            ${tierRows}
            <div class="friend-hint">${rl(`Rewards arrive in your mailbox. Your first ${paid} invited friends who reach Lv. 10 count; up to ${daily} new invites a day.`,
                `รางวัลจะส่งเข้ากล่องจดหมาย นับเฉพาะเพื่อน ${paid} คนแรกที่ถึง Lv. 10 และรับเพื่อนใหม่ได้สูงสุดวันละ ${daily} คน`)}</div>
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
    const invitedHead = `<div class="invite-head">${rl('Invited friends', 'เพื่อนที่ชวนมา')} (${(d.invited || []).length})</div>`;

    list.innerHTML = msg + share + enter + rewards + invitedHead + (invited || `<div class="friend-empty">${rl('No invited friends yet. Share your link!', 'ยังไม่มีเพื่อนที่ชวนมา แชร์ลิงก์ของคุณเลย!')}</div>`);
}

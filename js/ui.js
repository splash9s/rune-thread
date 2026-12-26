// ==========================================
// RUNE THREAD - UI.JS
// ==========================================

// Avatar set. Each entry has an unlock rule; an entry with no rule is open to everyone.
//   lv:   Base Lv. needed
//   boss: defeat the Map Lv. N boss on all four element paths (fire, water, earth, wind)
const AVATAR_SET = [
    { path: "assets/avatars/man1_q85.webp" },
    { path: "assets/avatars/man2_q85.webp" },
    { path: "assets/avatars/man3_q85.webp", lv: 20 },
    { path: "assets/avatars/woman1_q85.webp" },
    { path: "assets/avatars/woman2_q85.webp" },
    { path: "assets/avatars/woman3_q85.webp" },
    { path: "assets/avatars/woman4_q85.webp", lv: 50 },
    { path: "assets/avatars/cat1_q85.webp", lv: 1 },
    { path: "assets/avatars/cat2_q85.webp", lv: 10 },
    { path: "assets/avatars/cat3_q85.webp", lv: 20 },
    { path: "assets/avatars/cat4_q85.webp", lv: 20 },
    { path: "assets/avatars/cat5_q85.webp", lv: 30 },
    { path: "assets/avatars/bosslv1_q85.webp", boss: 1 },
    { path: "assets/avatars/bosslv10_q85.webp", boss: 10 },
    { path: "assets/avatars/bosslv20_q85.webp", boss: 20 },
    { path: "assets/avatars/bosslv30_q85.webp", boss: 30 },
    { path: "assets/avatars/bosslv40_q85.webp", boss: 40 },
    { path: "assets/avatars/bosslv50_q85.webp", boss: 50 },
    { path: "assets/avatars/bosslv60_q85.webp", boss: 60 },
    { path: "assets/avatars/bosslv70_q85.webp", boss: 70 },
    { path: "assets/avatars/bosslv80_q85.webp", boss: 80 },
    { path: "assets/avatars/bosslv90_q85.webp", boss: 90 },
    { path: "assets/avatars/bosslv99_q85.webp", boss: 99 },
    { path: "assets/avatars/man4_q85.webp", lv: 40 },
    { path: "assets/avatars/man5_q85.webp", lv: 60 },
    { path: "assets/avatars/man6_q85.webp", lv: 80 },
    { path: "assets/avatars/man7_q85.webp", die: 1000 },
    { path: "assets/avatars/woman5_q85.webp", lv: 50 },
    { path: "assets/avatars/woman6_q85.webp", lv: 60 },
    { path: "assets/avatars/cat14_q85.webp" }, // new: no condition yet
    { path: "assets/avatars/dog1_q85.webp", lv: 15 },
    { path: "assets/avatars/dog2_q85.webp", lv: 25 },
    { path: "assets/avatars/dog3_q85.webp", lv: 50 },
    { path: "assets/avatars/money1_q85.webp", spend: 10 },
    { path: "assets/avatars/money2_q85.webp", spend: 100 },
    { path: "assets/avatars/money3_q85.webp", spend: 1000 },
    { path: "assets/avatars/girlmeme_q85.webp" }, // new: no condition yet
    { path: "assets/avatars/strawman_q85.webp", hit: 1000 }, // hit the straw man 1000 times
];
const AVATARS = AVATAR_SET.map(a => a.path);
// Avatar value is either an emoji or an image path (assets/avatars/... or data:image...)
function avatarMarkup(av, cls) {
    if (av && (av.startsWith("assets/") || av.startsWith("data:image"))) return `<img src="${av}" class="${cls}" />`;
    return `<img src="assets/avatars/slime_q85.webp" class="${cls}" />`;
}
let selectedAvatarChoice = "assets/avatars/man1_q85.webp";
let currentLanguage = 'en';
// Shop gear, by level. Each weapon is listed twice: the ATK version and its MATK ("Arcane") version.
// Chests draw from this list too, so a chest weapon is ATK or MATK with equal chance.
const armoryList = list => list.slice().sort((a, b) => (a.levelReq || 1) - (b.levelReq || 1))
    .flatMap(t => t.slot === 'weapon' && t.stats && t.stats.atk
        ? [{ ...t, weaponKind: 'atk' }, { ...toMatkWeapon(t), id: (t.id || t.name) + '_m' }]
        : [t]);
const SHOP_ARMORY_ITEMS = armoryList(typeof SHOP_ITEMS !== 'undefined' ? SHOP_ITEMS : []);
// Shop gear plus the Lv 60-90 gear the shop no longer sells (chests still give it)
const ALL_ARMORY_ITEMS = armoryList([...(typeof SHOP_ITEMS !== 'undefined' ? SHOP_ITEMS : []), ...(typeof SHOP_HIGH_ITEMS !== 'undefined' ? SHOP_HIGH_ITEMS : [])]);

const GOLD_SHOP_CONSUMABLES = [
    { id: 'potion_minor', name: "Minor Healing Potion", price: 100, type: 'potion', heal: 200, desc: "Restores 200 HP", lore: "A small red tonic from the camp healers. Quick to drink in the middle of a fight." },
    { id: 'potion_med', name: "Medium Healing Potion", price: 300, type: 'potion', heal: 500, desc: "Restores 500 HP", lore: "A stronger tonic, sharp with mountain herbs. It warms the blood and steadies the hands." },
    { id: 'potion_large', name: "Large Healing Potion", price: 2000, type: 'potion', healPct: 20, desc: "Restores 20% of max HP", lore: "A deep red elixir brewed by the old alchemists. One sip brings back a fifth of your strength." }
];

// Healing potion numbers come from GOLD_SHOP_CONSUMABLES (matched by name), so potions already in a save heal the current amount.
// Minor and Medium heal a fixed HP; Large heals healPct % of max HP.
function potionTemplateOf(item) {
    if (!item) return null;
    return GOLD_SHOP_CONSUMABLES.find(t => t.type === 'potion' && t.name === item.name) || null;
}
function potionHealAmount(item, maxHp) {
    const t = potionTemplateOf(item) || item || {};
    if (t.healPct) return Math.max(1, Math.round(maxHp * t.healPct / 100));
    return t.heal || 0;
}
function potionHealText(item) {
    const t = potionTemplateOf(item) || item || {};
    return t.healPct ? `${t.healPct}% of max HP` : `${t.heal} HP`;
}

const DIAMOND_SHOP_ITEMS = [
    // Real-money top-up: opens Xsolla checkout on the web. Diamonds are credited by the server after payment is confirmed.
    // playSku: the product ID, the same in Google Play (Android app, play-billing.js) and Xsolla (web, xsolla/catalog.json).
    { id: 'topup_usd_1', name: "500 Diamonds", desc: "Top up 500 diamonds for $1.00.", price: 0, type: 'topup', vipCat: 'stone', usd: 1, diamonds: 500, playSku: 'diamonds_500', card: 'assets/diamond/topup/topup_500_q85.webp', icon: 'assets/icons/diamondiconsmall_q85.webp' },
    { id: 'topup_usd_5_9', name: "4,000 Diamonds", desc: "Top up 4,000 diamonds for $5.90.", price: 0, type: 'topup', vipCat: 'stone', usd: 5.9, diamonds: 4000, playSku: 'diamonds_4000', card: 'assets/diamond/topup/topup_4000_q85.webp', icon: 'assets/icons/diamondiconsmall_q85.webp' },
    { id: 'topup_usd_9_9', name: "8,000 Diamonds", desc: "Top up 8,000 diamonds for $9.90.", price: 0, type: 'topup', vipCat: 'stone', usd: 9.9, diamonds: 8000, playSku: 'diamonds_8000', icon: 'assets/icons/diamondiconsmall_q85.webp' },
    { id: 'topup_usd_19', name: "18,000 Diamonds", desc: "Top up 18,000 diamonds for $19.00.", price: 0, type: 'topup', vipCat: 'stone', usd: 19, diamonds: 18000, playSku: 'diamonds_18000', icon: 'assets/icons/diamondiconsmall_q85.webp' },
    { id: 'topup_usd_29', name: "30,000 Diamonds", desc: "Top up 30,000 diamonds for $29.00.", price: 0, type: 'topup', vipCat: 'stone', usd: 29, diamonds: 30000, playSku: 'diamonds_30000', icon: 'assets/icons/diamondiconsmall_q85.webp' },
    { id: 'vip_pass', name: "VIP Pass (30 days)", desc: "Auto stage, 3x battle speed, Get Resurrection Potion everyday.", price: 4000, type: 'vip', days: 30, icon: 'assets/shop/diamond/vip31.png' },
    { id: 'vip_7d', name: "VIP Pass (7 days)", desc: "Auto stage, 3x battle speed, Get Resurrection Potion everyday.", price: 1200, type: 'vip', days: 7, icon: 'assets/shop/diamond/vip7.png' },
    { id: 'vip_1d', name: "VIP Pass (1 day)", desc: "Auto stage, 3x battle speed, Get Resurrection Potion everyday.", price: 200, type: 'vip', days: 1, icon: 'assets/shop/diamond/vip1.png' },
    { id: 'pet_loyal_slime', name: "Orange Stray Cat", desc: "ATK +2%, HP +100 (Thank you for your support!)", price: 500, type: 'pet', stats: { hp: 100, atkPct: 2 }, icon: 'assets/shop/diamond/ocatpet_q85.webp' },
    { id: 'res_potion', name: "Resurrection Potion", price: 10, type: 'resurrection', desc: "Auto-revives you with full HP on death.", lore: "A charm of old magic that glows faintly. It pulls you back from death with full HP.", icon: 'assets/shop/diamond/resurrectionpotion.png' },
    { id: 'ref_stone_bundle', name: "Refining Stone Bundle (x5)", price: 80, type: 'material', qty: 5, desc: "Gain 5 Refining Stones for upgrading equipment.", icon: 'assets/shop/diamond/refiningstone.png' },
    { id: 'bs_rune_stone', name: "Blacksmith Rune Stone", price: 50, type: 'bs_rune', desc: "If a refine fails, the gear keeps its level. Used up when it saves a gear.", icon: 'assets/shop/diamond/blacksmithrunestone.png' },
    { id: 'estone_fire', name: "Fire Elemental Stone", price: 50, type: 'estone', element: 'fire', desc: "Forge Fire onto a weapon at the Blacksmith.", icon: 'assets/items/elemental/stone_fire.webp' },
    { id: 'estone_water', name: "Water Elemental Stone", price: 50, type: 'estone', element: 'water', desc: "Forge Water onto a weapon at the Blacksmith.", icon: 'assets/items/elemental/stone_water.webp' },
    { id: 'estone_earth', name: "Earth Elemental Stone", price: 50, type: 'estone', element: 'earth', desc: "Forge Earth onto a weapon at the Blacksmith.", icon: 'assets/items/elemental/stone_earth.webp' },
    { id: 'estone_wind', name: "Wind Elemental Stone", price: 50, type: 'estone', element: 'wind', desc: "Forge Wind onto a weapon at the Blacksmith.", icon: 'assets/items/elemental/stone_wind.webp' },
    { id: 'exp_2x_3h', name: "2x EXP (3 hours)", price: 100, type: 'boost', boost: 'exp', ms: 3 * 60 * 60 * 1000, desc: "Double Base and Class EXP from kills for 3 hours.", icon: 'assets/shop/diamond/expmulti.png' },
    { id: 'gold_2x_3h', name: "2x Gold (3 hours)", price: 50, type: 'boost', boost: 'gold', ms: 3 * 60 * 60 * 1000, desc: "Double gold from kills for 3 hours.", icon: 'assets/shop/diamond/goldmulti.png' },
    { id: 'stat_reset', name: "Status Reset Service", price: 100, type: 'service', desc: "", icon: 'assets/shop/diamond/resetstat.png' },
    { id: 'skill_reset', name: "Skill Reset Service", price: 100, type: 'skill_reset', desc: "", icon: 'assets/shop/diamond/resetskill.png' },
    { id: 'bag_expand_9', name: "Bag Expansion (+9 slots)", price: 270, type: 'bag', vipCat: 'vip', desc: "Adds 9 more bag slots. The bag holds up to 63.", icon: 'assets/shop/diamond/inventoryexp_q85.webp' },
    { id: 'pet_box', name: "Pet Chest", price: 590, type: 'chest', chestType: 'pet', vipCat: 'pet', desc: "Open for a random pet.", icon: 'assets/chest/pet/peticon_q85.webp' },
    { id: 'pet_box_ticket', name: "Pet Chest (Ticket)", price: 0, ticket: { name: 'Pet Ticket', qty: 10 }, type: 'chest', chestType: 'pet', vipCat: 'pet', desc: "Open for a random pet. Costs 10 Pet Tickets.", icon: 'assets/chest/pet/peticon_q85.webp' },
    { id: 'drop_2x_3h', name: "2x Drop Rate (3 hours)", price: 100, type: 'boost', boost: 'drop', ms: 3 * 60 * 60 * 1000, desc: "Double gold and item drops from kills for 3 hours.", icon: 'assets/shop/diamond/goldmulti.png' },
    { id: 'dchest_costume', name: "Costume Chest", price: 590, type: 'chest', chestType: 'costume', desc: "", icon: 'assets/chest/costume/costumeicon_q85.webp' },
    { id: 'dchest_costume_ticket', name: "Costume Chest (Ticket)", price: 0, ticket: { name: 'Costume Ticket', qty: 10 }, type: 'chest', chestType: 'costume', desc: "Costs 10 Costume Tickets.", icon: 'assets/chest/costume/costumeicon_q85.webp' }
];










function toggleLanguage() {
    currentLanguage = (currentLanguage === 'en') ? 'th' : 'en';
    saveLanguage();
    applyLanguage();
}

function manualSaveGame() {
    saveGame();
    if (typeof cloudFlush === 'function') cloudFlush();
    floatSuccessAt("Progress saved!");
}

// Settings: guest players see Bind Gmail; players already linked see their Gmail as read-only
async function refreshBindEmail() {
    const btn = document.getElementById('bind-email-btn');
    const status = document.getElementById('account-status');
    const user = await cloudCurrentUser();
    if (status) {
        status.textContent = '';
        const addRow = (label, value) => {
            const row = document.createElement('div');
            const k = document.createElement('span');
            k.className = 'text-slate-400';
            k.textContent = label + ' ';
            const v = document.createElement('span');
            v.className = 'break-all font-mono';
            v.textContent = value;
            row.append(k, v);
            status.appendChild(row);
        };
        if (!user) {
            addRow('Account:', 'Not signed in (offline play)');
        } else if (user.is_anonymous) {
            addRow('Account:', 'Guest (not linked)');
        } else {
            addRow('Account:', 'Linked');
            addRow('Gmail:', user.email || '-');
        }
    }
    // Show a Gmail link failure reason (from the OAuth return) once
    const errEl = document.getElementById('bind-msg');
    if (errEl && window.bindErrorMsg) { errEl.textContent = window.bindErrorMsg; window.bindErrorMsg = null; }
    // Not signed in (offline play): Sign in with Gmail instead of Bind
    document.getElementById('settings-signin-box')?.classList.toggle('hidden', !!user);
    // Sign out only for linked accounts (a guest who signs out could never get back in)
    document.getElementById('sign-out-btn')?.classList.toggle('hidden', !user || !!user.is_anonymous);
    if (!btn) return;
    // Bind Gmail only for guests; hidden for offline play and for linked accounts
    if (!user || !user.is_anonymous) { btn.classList.add('hidden'); return; }
    btn.classList.remove('hidden');
    btn.disabled = false;
}
// Settings, offline play: sign in with Gmail. The page leaves for Google; on return cloudStart keeps this
// browser's save unless the Gmail's cloud save is newer.
async function settingsSignInGmail() {
    const msg = document.getElementById('bind-msg');
    if (msg) msg.textContent = '';
    saveGame(); // the latest progress is stored with its time before leaving
    const started = await cloudSignInGmail();
    if (!started && msg) msg.textContent = 'Gmail sign-in could not start. Check your connection and try again.';
}
async function bindGmail() {
    const msg = document.getElementById('bind-msg');
    if (msg) msg.textContent = '';
    const r = await cloudBindGmail();
    if (r.error && msg) msg.textContent = 'Gmail link failed: ' + r.error;
}

// Settings → Sign out: asks first, saves to the cloud, signs out and goes back to the sign-in page
function signOutGame() {
    const html = `<div class="flex flex-col gap-3 text-left">
        <p class="text-xs text-slate-200">Your progress is saved to your account. You can sign in again any time.</p>
        <div class="flex gap-2 justify-end">
            <button onclick="closeModal()" class="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold text-xs cursor-pointer">Cancel</button>
            <button id="sign-out-yes" class="px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-slate-100 font-bold text-xs cursor-pointer">Sign out</button>
        </div></div>`;
    showModal("Sign out?", '', html, null);
    const yes = document.getElementById('sign-out-yes');
    if (!yes) return;
    yes.onclick = async () => {
        yes.disabled = true;
        yes.textContent = 'Saving...';
        saveGame();
        const ok = typeof cloudSignOut === 'function' && await cloudSignOut();
        if (ok) { location.reload(); return; }
        closeModal();
        if (typeof floatFailAt === 'function') floatFailAt('Could not save to the cloud. Check your connection and try again.');
    };
}

// Reset is only confirmed when the player types their exact player name
function resetSaveGame() {
    const name = String((typeof player !== 'undefined' && player && player.name) || 'Hero').trim();
    const esc = typeof escapeHtml === 'function' ? escapeHtml : (x => x);
    const html = `<div class="flex flex-col gap-3 text-left">
        <p class="text-xs text-slate-200 whitespace-pre-line">This deletes all save data and cannot be undone.</p>
        <p class="text-xs text-slate-200">Type your player name <b class="text-red-300">${esc(name)}</b> to confirm:</p>
        <input id="reset-name-input" type="text" autocomplete="off" class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 text-xs">
        <div class="flex gap-2 justify-end">
            <button onclick="closeModal()" class="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold text-xs cursor-pointer">Cancel</button>
            <button id="reset-yes" disabled class="px-3 py-2 rounded-xl bg-red-600 text-slate-100 font-bold text-xs cursor-not-allowed opacity-50">Reset</button>
        </div></div>`;
    showModal("Reset Save", '', html, null);
    const input = document.getElementById('reset-name-input');
    const yes = document.getElementById('reset-yes');
    if (!input || !yes) return;
    const matches = () => input.value.trim() === name;
    input.oninput = () => {
        const ok = matches();
        yes.disabled = !ok;
        yes.classList.toggle('opacity-50', !ok);
        yes.classList.toggle('cursor-not-allowed', !ok);
        yes.classList.toggle('cursor-pointer', ok);
    };
    yes.onclick = () => {
        if (!matches()) return;
        closeModal();
        localStorage.removeItem('ragnatale_save');
        localStorage.removeItem('ragnatale_save_at');
        const done = typeof cloudDeleteSave === 'function' ? cloudDeleteSave() : Promise.resolve();
        done.finally(() => location.reload());
    };
    input.focus();
}

// Unlock check for an avatar path. Custom uploads and unknown paths are always open.
function avatarRule(av) { return AVATAR_SET.find(a => a.path === av) || null; }
function isAvatarUnlocked(av) {
    const rule = avatarRule(av);
    if (!rule) return true;
    if (rule.lv && (player.baseLv || 1) < rule.lv) return false;
    if (rule.spend && (player.diamondsSpent || 0) <= rule.spend) return false;
    if (rule.die && (player.deathCount || 0) < rule.die) return false;
    if (rule.hit && (player.strawHits || 0) < rule.hit) return false;
    if (rule.boss) return FINAL_PATH_KEYS.every(pk => !!(player.clearedMaps && player.clearedMaps[`${pk}:map${rule.boss}`]));
    return true;
}
function avatarLockText(av) {
    const rule = avatarRule(av);
    if (!rule) return '';
    if (rule.lv) return `Lv. ${rule.lv}`;
    if (rule.boss) return `Boss Lv. ${rule.boss}`;
    if (rule.spend) return `Diamonds bought over ${rule.spend}`;
    if (rule.die) return `Died ${rule.die} times`;
    if (rule.hit) return `Straw man hits ${rule.hit}`;
    return '';
}
function avatarLockTitle(av) {
    const rule = avatarRule(av);
    if (!rule) return '';
    if (rule.lv) return `Unlocks at Base Lv. ${rule.lv}`;
    if (rule.boss) return `Defeat the Map Lv. ${rule.boss} boss on all 4 elements`;
    if (rule.spend) return `Buy more than ${rule.spend} diamonds in total`;
    if (rule.die) return `Die ${rule.die} times in total`;
    if (rule.hit) return `Hit the straw man ${rule.hit} times in total`;
    return '';
}

function renderAvatarSelection() {
    let grid = document.getElementById('avatar-selection-grid');
    if (!grid) return;
    grid.innerHTML = '';
    // Name setup page: only the avatars this player can use
    AVATARS.filter(av => isAvatarUnlocked(av)).forEach((av) => {
        let isSelected = (av === selectedAvatarChoice);
        let borderClass = isSelected ? 'border-amber-400 bg-amber-500/20' : 'border-slate-700 bg-slate-900';
        grid.innerHTML += `
            <div onclick="selectAvatar('${av}')" class="aspect-square rounded-xl border ${borderClass} flex items-center justify-center overflow-hidden cursor-pointer hover:border-amber-400 transition">
                ${avatarMarkup(av, 'w-full h-full object-contain')}
            </div>
        `;
    });
}

function selectAvatar(av) {
    selectedAvatarChoice = av;
    renderAvatarSelection();
}

function handleCustomAvatarUpload(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            selectedAvatarChoice = e.target.result;
            let grid = document.getElementById('avatar-selection-grid');
            if (grid) {
                grid.innerHTML += `<div class="h-12 rounded-xl border border-amber-400 bg-amber-500/20 flex items-center justify-center text-xl overflow-hidden"><img src="${selectedAvatarChoice}" class="w-full h-full object-cover" /></div>`;
            }
        };
        reader.readAsDataURL(file);
    }
}

const MAX_NAME_LENGTH = 13;
// Random name for the character select: two parts from these lists, kept within the name length limit
const RANDOM_NAME_FIRST = ['Ash', 'Brine', 'Cinder', 'Dusk', 'Ember', 'Frost', 'Gale', 'Halo', 'Iron', 'Jade', 'Kestrel', 'Lumen', 'Moss', 'Nova', 'Onyx', 'Pike', 'Quill', 'Rune', 'Sable', 'Thorn', 'Umber', 'Vale', 'Wren', 'Xan', 'Yarrow', 'Zephyr'];
const RANDOM_NAME_LAST = ['wood', 'blade', 'fall', 'crest', 'ward', 'mere', 'brand', 'hart', 'stone', 'wing', 'moor', 'shade', 'song', 'mark', 'guard', 'peak'];
function randomPlayerName() {
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    let name = '';
    for (let i = 0; i < 20 && !name; i++) {
        const cand = (pick(RANDOM_NAME_FIRST) + pick(RANDOM_NAME_LAST)).slice(0, MAX_NAME_LENGTH);
        if (cand.length >= 4) name = cand;
    }
    const input = document.getElementById('input-player-name');
    if (input && name) input.value = name;
}
const START_AVATAR = 'assets/avatars/man1_q85.webp'; // every new Vanguard starts with this avatar

// First play: sign-in page first (unless already signed in), then character selection
async function firstPlayStart() {
    if (await cloudHasSession()) {
        await cloudStart(); // returning from a Gmail sign-in: the saved game (if any) is loaded from the cloud
        showCharacterPage();
        return;
    }
    showSignInPage();
}
function showSignInPage() {
    document.getElementById('view-name-select')?.classList.add('hidden');
    document.getElementById('view-signin')?.classList.remove('hidden');
    signinTermsChanged();
}
// Terms and Conditions shown from the sign-in page. Sections are numbered; Accept unlocks only after reading to the end.
const TERMS_SECTIONS = [
    { title: 'Your account', body: 'You can play as a guest or sign in with Gmail. A guest account is tied to this browser until you bind an email in the Settings menu, so bind one if you want to keep your progress on another device.\nYou are responsible for what happens on your account. Keep your sign-in private, and do not let others play on it.' },
    { title: 'What we store', body: 'We store your player name, your characters, inventory, gold, Diamonds, skills, friends, mail and settings, so your progress can be restored.\nWe store your account ID and, if you sign in with Gmail or bind an email, that email address. We never see your Google password.\nCloudflare Turnstile checks that you are a real person when you sign in. It is a Cloudflare service and receives the data it needs for that check.' },
    { title: 'Fair play', body: 'No bots, scripts, auto-play tools, modified game files, exploits or other ways to gain an unfair advantage. If you find a bug, report it to the team instead of using it.' },
    { title: 'Conduct', body: 'No harassment, hate, threats, scams or impersonating the team. Player names and bios must not be offensive, must not pretend to be staff, and must not contain personal details such as phone numbers or addresses.' },
    { title: 'Virtual items and purchases', body: 'Gold, Diamonds, items, pets and other in-game goods are game data with no real-world value. They cannot be sold, traded or exchanged for money outside the game.\nPurchases made with real money are final, unless the law where you live requires a refund.' },
    { title: 'Friends and other players', body: 'Your player name, level and friend list can be seen by other players. Your friends can visit your tent and see your pets.' },
    { title: 'Enforcement', body: 'Breaking these terms can lead to a warning, a reset of affected progress, a temporary suspension or a permanent ban. The team may take back items or currency that came from a bug or from cheating.' },
    { title: 'Your choices and deletion', body: 'You can ask the team to delete your account and its data. Some records, such as a ban record, may be kept for as long as the law or fraud prevention requires.' },
    { title: 'Age', body: 'You must be at least 13 years old to create an account. If you are under 18, you should play with a parent or guardian who has agreed to these terms.' },
    { title: 'Ownership of the game', body: 'The game, its art, characters, maps, music, text and software belong to the game team. Do not copy, extract, modify or redistribute the game or its files. Screenshots and videos of your own play may be shared, with credit to the game.' },
    { title: 'Changes and availability', body: 'We may update the game and these terms. Important changes are announced in the game, and playing after an update means you accept the updated terms.\nThe game is provided as it is. We do not guarantee that it will always be available.' }
];
function renderTermsBody() {
    const body = document.getElementById('terms-body');
    if (!body) return;
    body.innerHTML = TERMS_SECTIONS.map((sec, i) => {
        const paras = sec.body.split('\n').map(p => `<p style="margin:4px 0 0; color:#c3cbda; font-size:14px; line-height:1.55;">${p}</p>`).join('');
        return `<div style="display:flex; gap:12px; padding:14px 0; border-bottom:1px solid #1d2a42;">`
            + `<div style="width:28px; height:28px; flex:0 0 28px; border-radius:50%; border:2px solid #e8720c; color:#f5a00b; font-size:13px; font-weight:800; display:flex; align-items:center; justify-content:center;">${i + 1}</div>`
            + `<div style="min-width:0;"><h4 style="margin:0; color:#e9edf5; font-size:15px; font-weight:800;">${sec.title}</h4>${paras}</div></div>`;
    }).join('') + `<p style="text-align:center; color:#9aa6bd; font-size:13px; margin:14px 0 4px;">End of the terms</p>`;
}
function setTermsAcceptReady(ready) {
    const btn = document.getElementById('terms-accept');
    const status = document.getElementById('terms-status');
    // The sign-in checkbox stays locked until the player has read the terms to the end
    const signinBox = document.getElementById('signin-terms');
    if (signinBox && ready) signinBox.disabled = false;
    if (btn) {
        btn.disabled = !ready;
        btn.style.background = ready ? '#e8720c' : '#1b2740';
        btn.style.borderColor = ready ? '#e8720c' : '#26344f';
        btn.style.color = ready ? '#ffffff' : '#9aa6bd';
        btn.style.opacity = ready ? '1' : '.5';
        btn.style.cursor = ready ? 'pointer' : 'not-allowed';
    }
    if (status) {
        status.textContent = ready ? 'Tick Accept when you are ready' : '';
        status.style.color = ready ? '#7dff9e' : '#9aa6bd';
    }
}
// Accept unlocks when the body is scrolled to its end (or when it fits without scrolling)
function termsScrolled() {
    const body = document.getElementById('terms-body');
    if (!body) return;
    setTermsAcceptReady(body.scrollTop + body.clientHeight >= body.scrollHeight - 8);
}
function showTermsModal() {
    const modal = document.getElementById('terms-modal');
    if (!modal) return;
    renderTermsBody();
    modal.classList.remove('hidden');
    const body = document.getElementById('terms-body');
    if (body) body.scrollTop = 0;
    setTermsAcceptReady(true); // no scroll gate: the player ticks the box and can read the terms at any time
}
function closeTermsModal() {
    document.getElementById('terms-modal')?.classList.add('hidden');
}
function acceptTerms() {
    const btn = document.getElementById('terms-accept');
    if (!btn || btn.disabled) return;
    const box = document.getElementById('signin-terms');
    if (box) box.checked = true;
    signinTermsChanged();
    closeTermsModal();
}
// Sign-in buttons stay locked until the Terms and Conditions are accepted
function signinTermsChanged() {
    const ok = !!document.getElementById('signin-terms')?.checked;
    ['signin-gmail-btn', 'signin-anon-btn'].forEach(id => {
        const b = document.getElementById(id);
        if (b) b.disabled = !ok;
    });
}
function showCharacterPage() {
    dbg('character screen shown');
    document.getElementById('view-signin')?.classList.add('hidden');
    const modal = document.getElementById('view-name-select');
    if (modal) { modal.classList.remove('hidden'); modal.style.display = ''; }
    renderCreateStats();
    refreshAccountBar();
}
async function signInAnonymous() {
    await cloudSignInAnonymous(); // offline or failed: the game still continues on this browser
    if (cloudClient) await cloudStart();
    showCharacterPage();
}
async function signInWithGmail() {
    const started = await cloudSignInGmail(); // the page leaves for Google and comes back signed in
    if (!started) showCharacterPage();
}

// Reserved names: staff-like words are not allowed for players (checked ignoring case, spaces and symbols)
const RESERVED_NAME_WORDS = ['admin', 'administrator', 'gamemaster', 'gamemod', 'moderator', 'gamesupport', 'support', 'staff', 'official', 'system', 'developer', 'owner', 'superuser', 'root'];
const RESERVED_NAME_EXACT = ['gm', 'mod', 'dev', 'sys', 'op'];
function isReservedPlayerName(name) {
    const n = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!n) return false;
    if (RESERVED_NAME_EXACT.includes(n)) return true;
    return RESERVED_NAME_WORDS.some(w => n.includes(w));
}

let startNameBusy = false;
let startNameBusyAt = 0; // when the current Begin Journey started; a start stuck for 20 s can be tapped again
const dbg = msg => { try { if (window.rtDebug) window.rtDebug(msg); } catch (e) { /* debug only */ } };
// Waits for a promise, but gives up after ms and returns fallback (a stalled network call must not freeze Begin Journey)
function withTimeout(promise, ms, fallback) {
    return Promise.race([Promise.resolve(promise).catch(() => fallback), new Promise(r => setTimeout(() => r(fallback), ms))]);
}
async function startGameWithName() {
    dbg(`Begin tapped (busy: ${startNameBusy})`);
    if (startNameBusy && Date.now() - startNameBusyAt < 20000) return;
    startNameBusy = true;
    startNameBusyAt = Date.now();
    const beginBtn = document.querySelector('button[onclick="startGameWithName()"]');
    if (beginBtn) beginBtn.style.opacity = '0.6'; // shows the tap was taken while the game gets ready
    try {
        let nameInputEl = document.getElementById('input-player-name');
        let nameInput = nameInputEl ? nameInputEl.value.trim().slice(0, MAX_NAME_LENGTH) : "VanguardHero";

        // Names that sound like staff are reserved for the game team
        if (nameInput && isReservedPlayerName(nameInput)) {
            floatFailAt(`"${nameInput}" is reserved. Choose a different name.`);
            return;
        }

        // Player names are unique: a name another player uses is refused and the name window stays open
        dbg('name check...');
        const taken = nameInput ? await withTimeout(cloudNameTaken(nameInput), 4000, null) : null;
        dbg(`name check done (${taken})`);
        if (taken) {
            floatFailAt(`"${nameInput}" is already taken. Choose a different name.`);
            return;
        }

        if (nameInput) player.name = nameInput;
        player.avatar = START_AVATAR;
        commitCreateStats(); // the stat points chosen on the character select page are spent when the journey begins
        dbg('stats committed; waiting for town art...');
        // First visit: the town art may still be loading. Waits at most 4 s, then the town opens anyway (images fill in).
        if (typeof waitForTownArt === 'function') {
            const art = await withTimeout(waitForTownArt().then(() => 'ready'), 4000, 'timed out');
            dbg(`town art: ${art}`);
            if (typeof hideLoading === 'function') hideLoading();
        }
        saveGame();
        dbg('saved');
        try { if (typeof cloudPushProfile === 'function') cloudPushProfile(); } catch (e) { console.warn('Profile push failed:', e); } // the friend list shows this name at once

        let nameSelectModal = document.getElementById('view-name-select');
        if (nameSelectModal) {
            nameSelectModal.classList.add('hidden');
            nameSelectModal.style.display = 'none';
        }

        dbg('character screen closed');
        logMessage(`[System] Welcome to Haven of Dawn, ${player.name}!`, 'winlose');
        updateUI();
        dbg('started');
    } catch (e) {
        dbg('ERROR ' + (e && e.message));
        throw e;
    } finally {
        startNameBusy = false;
        if (beginBtn) beginBtn.style.opacity = '';
    }
}

// Combat animation: idle frames loop; after a hit, the damage frames play once (4 frames)
// One damage picture, shown for 480ms after a hit
const COMBAT_SLIME_DAMAGE_FRAMES = ['assets/combat/slime/slimedamaged_q85.webp'];
const COMBAT_DAMAGE_FRAME_MS = 360; // monster damaged animation (longer than before so the hit reads clearly)
// Monster red hit flash: shown over every pose (idle, damaged, attack, death) for this long
const COMBAT_HIT_FLASH_MS = 320;
const COMBAT_HIT_FLASH_FILTER = 'brightness(1.8) sepia(1) hue-rotate(-50deg) saturate(5)';
// Death: slime_dead_0001 to 0006 play once (150ms each), then the monster disappears
const COMBAT_SLIME_DEATH_FRAMES = ['assets/combat/slime/slimedead_q85.webp'];
const COMBAT_DEATH_FRAME_MS = 600;
const COMBAT_SLIME_ATTACK_FRAME = 'assets/combat/slime/slimeattack_q85.webp';
const COMBAT_MONSTER_ATTACK_MS = 300; // attack pose shown when a monster attacks
const COMBAT_MONSTER_LUNGE_PX = -40;  // monsters stand to the right of the player, so forward is left
const COMBAT_DEATH_TOTAL_MS = COMBAT_SLIME_DEATH_FRAMES.length * COMBAT_DEATH_FRAME_MS;
// Monsters with their own art, by monster id. Others use the slime frames (colour comes from CSS).
// idle: looping frames. attack: frame shown during the attack lunge. hurt: frames shown on a hit.
// dead: death frames, each shown for deathMs. shift: px offset per frame (keeps the feet on one spot;
// the frame is natural size, so frames with a different width are centred by their bounding box).
const MONSTER_SPRITES = {
    // Each frame is centred by its own canvas width (flex), so shift is only the correction from the feet-point check.
    // shift: { frame path: [dx, dy] px }. Frames without an entry use [0, 0].
    M006: { // Rock Golem
        idle: ['assets/combat/rockgolem/rockgolem_q85.webp'],
        attack: ['assets/combat/rockgolem/rockgolemattack_q85.webp'],
        hurt: ['assets/combat/rockgolem/rockgolemdamaged_q85.webp'],
        dead: ['assets/combat/rockgolem/rockgolemdead_q85.webp'],
        deathMs: 600
    },
    M007: { // Kobold Sniper
        idle: ['assets/combat/koboltsniper/koboltsniper_q85.webp'],
        attack: ['assets/combat/koboltsniper/koboltsniperattack_q85.webp'],
        hurt: ['assets/combat/koboltsniper/koboltsniperdamaged_q85.webp'],
        dead: ['assets/combat/koboltsniper/koboltsniperdead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/koboltsniper/koboltsniperdamaged_q85.webp': [-9, -2], 'assets/combat/koboltsniper/koboltsniperattack_q85.webp': [0, -2], 'assets/combat/koboltsniper/koboltsniperdead_q85.webp': [0, -1] }
    },
    M003: { // Goblin Archer
        idle: ['assets/combat/goblinarcher/goblinarcher_q85.webp'],
        attack: ['assets/combat/goblinarcher/goblinarcherattack_q85.webp'],
        hurt: ['assets/combat/goblinarcher/goblinarcherdamaged_q85.webp'],
        dead: ['assets/combat/goblinarcher/goblinarcherdead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/goblinarcher/goblinarcherattack_q85.webp': [-3, -2], 'assets/combat/goblinarcher/goblinarcherdead_q85.webp': [0, -1] }
    },
    M004: { // Giant Moss Slime (boss, map lv 1): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/giantmossslime/giantmossslime_q85.webp'],
        attack: ['assets/combat/giantmossslime/giantmossslimeattack0_q85.webp', 'assets/combat/giantmossslime/giantmossslimeattack1_q85.webp'], // wind-up, then the strike
        hurt: ['assets/combat/giantmossslime/giantmossslimedamaged_q85.webp'],
        dead: ['assets/combat/giantmossslime/giantmossslimedead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/giantmossslime/giantmossslimedamaged_q85.webp': [7, 6],
            'assets/combat/giantmossslime/giantmossslimedead_q85.webp': [6, 6]
        }
    },
    M084: { // Hel Stone Mage (earth mage): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/helstonemage/helstonemage_q85.webp'],
        attack: ['assets/combat/helstonemage/helstonemageattack_q85.webp'],
        hurt: ['assets/combat/helstonemage/helstonemagedamaged_q85.webp'],
        dead: ['assets/combat/helstonemage/helstonemagedead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/helstonemage/helstonemageattack_q85.webp': [0, 2],
            'assets/combat/helstonemage/helstonemagedamaged_q85.webp': [-10, 2],
            'assets/combat/helstonemage/helstonemagedead_q85.webp': [0, 1]
        }
    },
    M008: { // Cave Beast (boss, map lv 10): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/cavebeast/cavebeast_q85.webp'],
        attack: ['assets/combat/cavebeast/cavebeastattack0_q85.webp', 'assets/combat/cavebeast/cavebeastattack_q85.webp'], // wind-up, then the strike
        hurt: ['assets/combat/cavebeast/cavebeastdamaged_q85.webp'],
        dead: ['assets/combat/cavebeast/cavebeastdead1_q85.webp', 'assets/combat/cavebeast/cavebeastdead2_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/cavebeast/cavebeastattack_q85.webp': [0, -3],
            'assets/combat/cavebeast/cavebeastdamaged_q85.webp': [0, 0],
            'assets/combat/cavebeast/cavebeastdead1_q85.webp': [0, 50],
            'assets/combat/cavebeast/cavebeastdead2_q85.webp': [0, 49]
        }
    },
    M012: { // Sand King (boss, map lv 20): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/sandking/sandking_q85.webp'],
        attack: ['assets/combat/sandking/sandkingattack_q85.webp'],
        hurt: ['assets/combat/sandking/sandkingdamaged_q85.webp'],
        dead: ['assets/combat/sandking/sandkingdead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/sandking/sandkingattack_q85.webp': [88.0, 3.2],
            'assets/combat/sandking/sandkingdamaged_q85.webp': [-13.0, -4.5],
            'assets/combat/sandking/sandkingdead_q85.webp': [151.0, 47.5]
        }
    },
    M016: { // Abyss Lord (boss): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/abysslord/abysslord_q85.webp'],
        attack: ['assets/combat/abysslord/abysslordattack1_q85.webp', 'assets/combat/abysslord/abysslordattack2_q85.webp'],
        hurt: ['assets/combat/abysslord/abysslorddamaged_q85.webp'],
        dead: ['assets/combat/abysslord/abysslorddead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/abysslord/abysslordattack1_q85.webp': [-9.0, 6.0],
            'assets/combat/abysslord/abysslordattack2_q85.webp': [-15.0, 9.0],
            'assets/combat/abysslord/abysslorddamaged_q85.webp': [6.0, 11.0],
            'assets/combat/abysslord/abysslorddead_q85.webp': [6.0, 8.0]
        }
    },
    M020: { // Fallen Angel (boss, map lv 40): art at 70% size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/fallenangel/fallenangel_q85.webp'],
        attack: ['assets/combat/fallenangel/fallenangelattack_q85.webp'],
        hurt: ['assets/combat/fallenangel/fallenangeldamaged_q85.webp'],
        dead: ['assets/combat/fallenangel/fallenangeldead1_q85.webp', 'assets/combat/fallenangel/fallenangeldead2_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/fallenangel/fallenangelattack_q85.webp': [-124.6, -1.4],
            'assets/combat/fallenangel/fallenangeldamaged_q85.webp': [-50.8, 0.0],
            'assets/combat/fallenangel/fallenangeldead1_q85.webp': [-253.0, -1.4], // death: 250 px right of the original shift
            'assets/combat/fallenangel/fallenangeldead2_q85.webp': [-164.5, 56.3] // final death: 250 px right and 50 px down from the original shift
        }
    },
    M024: { // Dusk World-Eater (boss): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/worldeater/worldeater_q85.webp'],
        attack: ['assets/combat/worldeater/worldeaterattack_q85.webp'],
        hurt: ['assets/combat/worldeater/worldeaterdamaged_q85.webp'],
        dead: ['assets/combat/worldeater/worldeaterdead1_q85.webp', 'assets/combat/worldeater/worldeaterdead2_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/worldeater/worldeaterattack_q85.webp': [-95.0, -1.0],
            'assets/combat/worldeater/worldeaterdamaged_q85.webp': [-122.0, 5.0],
            'assets/combat/worldeater/worldeaterdead1_q85.webp': [-202.0, 2.0],
            'assets/combat/worldeater/worldeaterdead2_q85.webp': [-121.0, 12.0]
        }
    },
    M049: { // Hrym, Frost King (boss): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/frostking/frostking_q85.webp'],
        attack: ['assets/combat/frostking/frostkingattack1_q85.webp', 'assets/combat/frostking/frostkingattack2_q85.webp'],
        hurt: ['assets/combat/frostking/frostkingdamaged_q85.webp'],
        dead: ['assets/combat/frostking/frostkingdead1_q85.webp', 'assets/combat/frostking/frostkingdead2_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/frostking/frostkingattack1_q85.webp': [-37.5, 7.0],
            'assets/combat/frostking/frostkingattack2_q85.webp': [-149.5, 11.0],
            'assets/combat/frostking/frostkingdamaged_q85.webp': [-38.0, 5.0],
            'assets/combat/frostking/frostkingdead1_q85.webp': [-40.5, 15.0],
            'assets/combat/frostking/frostkingdead2_q85.webp': [-31.0, 4.0]
        }
    },
    M062: { // Brynhild (boss): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/valkyrie/valkyrie_q85.webp'],
        attack: ['assets/combat/valkyrie/valkyrieattack_q85.webp'],
        hurt: ['assets/combat/valkyrie/valkyriedamaged_q85.webp'],
        dead: ['assets/combat/valkyrie/valkyriedead1_q85.webp', 'assets/combat/valkyrie/valkyriedead2_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/valkyrie/valkyrieattack_q85.webp': [-127.5, 15.0],
            'assets/combat/valkyrie/valkyriedamaged_q85.webp': [-80.0, 5.0],
            'assets/combat/valkyrie/valkyriedead1_q85.webp': [-79.5, 15.0],
            'assets/combat/valkyrie/valkyriedead2_q85.webp': [-70.5, 11.0]
        }
    },
    M075: { // Surtr (boss): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/surtr/surtr_q85.webp'],
        attack: ['assets/combat/surtr/surtrattack_q85.webp'],
        hurt: ['assets/combat/surtr/surtrdamaged_q85.webp'],
        dead: ['assets/combat/surtr/surtrdead1_q85.webp', 'assets/combat/surtr/surtrdead2_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/surtr/surtrattack_q85.webp': [122.0, 0.0],
            'assets/combat/surtr/surtrdamaged_q85.webp': [70.0, 8.0],
            'assets/combat/surtr/surtrdead1_q85.webp': [118.0, 11.0],
            'assets/combat/surtr/surtrdead2_q85.webp': [213.5, 5.0]
        }
    },
    M088: { // Queen Hel (boss): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/queenhel/queenhel_q85.webp'],
        attack: ['assets/combat/queenhel/queenhelattack_q85.webp'],
        hurt: ['assets/combat/queenhel/queenheldamaged_q85.webp'],
        dead: ['assets/combat/queenhel/queenheldead1_q85.webp', 'assets/combat/queenhel/queenheldead2_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/queenhel/queenhelattack_q85.webp': [91.0, 7.0],
            'assets/combat/queenhel/queenheldamaged_q85.webp': [-77.5, -4.0],
            'assets/combat/queenhel/queenheldead1_q85.webp': [-6.5, 2.0],
            'assets/combat/queenhel/queenheldead2_q85.webp': [-79.5, 3.0]
        }
    },
    M104: { // Void Colossus (boss): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/voidcolossus/voidcolossus_q85.webp'],
        attack: ['assets/combat/voidcolossus/voidcolossusattack_q85.webp'],
        hurt: ['assets/combat/voidcolossus/voidcolossusdamaged_q85.webp'],
        dead: ['assets/combat/voidcolossus/voidcolossusdead1_q85.webp', 'assets/combat/voidcolossus/voidcolossusdead2_q85.webp', 'assets/combat/voidcolossus/voidcolossusdead3_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/voidcolossus/voidcolossusattack_q85.webp': [-209.0, 4.0],
            'assets/combat/voidcolossus/voidcolossusdamaged_q85.webp': [-4.5, 2.0],
            'assets/combat/voidcolossus/voidcolossusdead1_q85.webp': [-29.0, 2.0],
            'assets/combat/voidcolossus/voidcolossusdead2_q85.webp': [131.0, 9.0],
            'assets/combat/voidcolossus/voidcolossusdead3_q85.webp': [272.0, -3.0]
        }
    },
    M060: { // Battle Storm Mage (wind mage): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/battlestormmage/battlestormmage_q85.webp'],
        attack: ['assets/combat/battlestormmage/battlestormmageattack_q85.webp'],
        hurt: ['assets/combat/battlestormmage/battlestormmagedamaged_q85.webp'],
        dead: ['assets/combat/battlestormmage/battlestormmagedead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/battlestormmage/battlestormmageattack_q85.webp': [0, 0],
            'assets/combat/battlestormmage/battlestormmagedamaged_q85.webp': [0, 0],
            'assets/combat/battlestormmage/battlestormmagedead_q85.webp': [0, -9]
        }
    },
    M033: { // Halo Warden (wind tank): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/halowarden/halowarden_q85.webp'],
        attack: ['assets/combat/halowarden/halowardenattack_q85.webp'],
        hurt: ['assets/combat/halowarden/halowardendamaged_q85.webp'],
        dead: ['assets/combat/halowarden/halowardendead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/halowarden/halowardenattack_q85.webp': [11, -5],
            'assets/combat/halowarden/halowardendamaged_q85.webp': [-11, -2],
            'assets/combat/halowarden/halowardendead_q85.webp': [27, -3]
        }
    },
    M056: { // Valkyrie Healer (wind healer): natural size; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/valkyriehealer/valkyriehealer_q85.webp'],
        attack: ['assets/combat/valkyriehealer/valkyriehealerattack_q85.webp'],
        hurt: ['assets/combat/valkyriehealer/valkyriehealerdamaged_q85.webp'],
        dead: ['assets/combat/valkyriehealer/valkyriehealerdead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/valkyriehealer/valkyriehealerattack_q85.webp': [17, 4],
            'assets/combat/valkyriehealer/valkyriehealerdamaged_q85.webp': [29, 3],
            'assets/combat/valkyriehealer/valkyriehealerdead_q85.webp': [0, 1]
        }
    },
    M102: { // Halo Priest (floating: no ground shift, each frame is centred and bottom-aligned)
        idle: ['assets/combat/halopriest/halopriest_q85.webp'],
        attack: ['assets/combat/halopriest/halopriestattack_q85.webp'],
        hurt: ['assets/combat/halopriest/halopriestdamaged_q85.webp'],
        dead: ['assets/combat/halopriest/halopriestdead_q85.webp'],
        deathMs: 600
    },
    M025: { // Mossy Boulder
        idle: ['assets/combat/mossyboulder/mossyboulder_q85.webp'],
        attack: ['assets/combat/mossyboulder/mossyboulderattack_q85.webp'],
        hurt: ['assets/combat/mossyboulder/mossyboulderdamaged_q85.webp'],
        dead: ['assets/combat/mossyboulder/mossyboulderdead_q85.webp'],
        deathMs: 600,
        shift: {
            'assets/combat/mossyboulder/mossyboulderattack_q85.webp': [2, -4],
            'assets/combat/mossyboulder/mossyboulderdamaged_q85.webp': [3, 1],
            'assets/combat/mossyboulder/mossyboulderdead_q85.webp': [3, -2]
        }
    },
    M040: { // Ice Golem: natural size, own art; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/icegolem/icegolem_q85.webp'],
        attack: ['assets/combat/icegolem/icegolemattack_q85.webp'],
        hurt: ['assets/combat/icegolem/icegolemdamaged_q85.webp'],
        dead: ['assets/combat/icegolem/icegolemdead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/icegolem/icegolemattack_q85.webp': [0, 13], 'assets/combat/icegolem/icegolemdamaged_q85.webp': [9, -5], 'assets/combat/icegolem/icegolemdead_q85.webp': [0, 21] }
    },
    M041: { // Frost Archer: natural size, own art; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/frostarcher/frostarcher_q85.webp'],
        attack: ['assets/combat/frostarcher/frostarcherattack_q85.webp'],
        hurt: ['assets/combat/frostarcher/frostarcherdamaged_q85.webp'],
        dead: ['assets/combat/frostarcher/frostarcherdead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/frostarcher/frostarcherattack_q85.webp': [-27, -3], 'assets/combat/frostarcher/frostarcherdamaged_q85.webp': [13, -2], 'assets/combat/frostarcher/frostarcherdead_q85.webp': [0, -1] }
    },
    M043: { // Frost Shaman: natural size, own art; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/frostshaman/frostshaman_q85.webp'],
        attack: ['assets/combat/frostshaman/frostshamanattack_q85.webp'],
        hurt: ['assets/combat/frostshaman/frostshamandamaged_q85.webp'],
        dead: ['assets/combat/frostshaman/frostshamandead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/frostshaman/frostshamanattack_q85.webp': [-23, 2], 'assets/combat/frostshaman/frostshamandamaged_q85.webp': [0, -2], 'assets/combat/frostshaman/frostshamandead_q85.webp': [0, -2] }
    },
    M046: { // Jotun Frost Mage: natural size, own art; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/jotunfrostmage/jotunfrostmage_q85.webp'],
        attack: ['assets/combat/jotunfrostmage/jotunfrostmageattack_q85.webp'],
        hurt: ['assets/combat/jotunfrostmage/jotunfrostmagedamaged_q85.webp'],
        dead: ['assets/combat/jotunfrostmage/jotunfrostmagedead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/jotunfrostmage/jotunfrostmageattack_q85.webp': [0, 2], 'assets/combat/jotunfrostmage/jotunfrostmagedamaged_q85.webp': [-18, 3], 'assets/combat/jotunfrostmage/jotunfrostmagedead_q85.webp': [0, 0] }
    },
    M067: { // Flame Archer: natural size, own art; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/flamearcher/flamearcher_q85.webp'],
        attack: ['assets/combat/flamearcher/flamearcherattack_q85.webp'],
        hurt: ['assets/combat/flamearcher/flamearcherdamaged_q85.webp'],
        dead: ['assets/combat/flamearcher/flamearcherdead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/flamearcher/flamearcherattack_q85.webp': [-6, 4], 'assets/combat/flamearcher/flamearcherdamaged_q85.webp': [0, 5], 'assets/combat/flamearcher/flamearcherdead_q85.webp': [0, 2] }
    },
    M069: { // Ember Priest: natural size, own art; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/emberpriest/emberpriest_q85.webp'],
        attack: ['assets/combat/emberpriest/emberpriestattack_q85.webp'],
        hurt: ['assets/combat/emberpriest/emberpriestdamaged_q85.webp'],
        dead: ['assets/combat/emberpriest/emberpriestdead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/emberpriest/emberpriestattack_q85.webp': [0, -1], 'assets/combat/emberpriest/emberpriestdamaged_q85.webp': [25, -4], 'assets/combat/emberpriest/emberpriestdead_q85.webp': [0, -12] }
    },
    M070: { // Muspel Flame Mage: natural size, own art; shift is [dx, dy] px so the feet stay on the same spot
        idle: ['assets/combat/muspelflamemage/muspelflamemage_q85.webp'],
        attack: ['assets/combat/muspelflamemage/muspelflamemageattack_q85.webp'],
        hurt: ['assets/combat/muspelflamemage/muspelflamemagedamaged_q85.webp'],
        dead: ['assets/combat/muspelflamemage/muspelflamemagedead_q85.webp'],
        deathMs: 600,
        shift: { 'assets/combat/muspelflamemage/muspelflamemageattack_q85.webp': [0, 0], 'assets/combat/muspelflamemage/muspelflamemagedamaged_q85.webp': [-11, -6], 'assets/combat/muspelflamemage/muspelflamemagedead_q85.webp': [17, -3] }
    }
};
function monsterSpriteOf(m) { return MONSTER_SPRITES[m.id] || null; }
function monsterDeathFrames(m) { const s = monsterSpriteOf(m); return s ? s.dead : COMBAT_SLIME_DEATH_FRAMES; }
// Bosses (and mini-bosses) stay on screen BOSS_DEATH_STAY_MS after they fall: first the damaged pose, then the death frames.
const BOSS_DEATH_STAY_MS = 3000;
const FINAL_BOSS_DEATH_STAY_MS = 6000; // the final boss falls more slowly
const BOSS_HURT_MS = 600;
function monsterIsBoss(m) { return !!(m && (m.isBoss || m.isMiniBoss)); }
// Only full bosses get the slow-motion death (mini-bosses play the normal death speed, no fade)
function monsterIsSlowDeath(m) { return !!(m && m.isBoss); }
function monsterDeathHurtMs(m) { return monsterIsBoss(m) && monsterHurtFrames(m).length ? BOSS_HURT_MS : 0; }
function monsterDeathMs(m) {
    const s = monsterSpriteOf(m);
    if (monsterIsSlowDeath(m)) {
        const stay = m.isFinalBoss ? FINAL_BOSS_DEATH_STAY_MS : BOSS_DEATH_STAY_MS;
        return Math.round((stay - monsterDeathHurtMs(m)) / Math.max(1, monsterDeathFrames(m).length));
    }
    return s ? s.deathMs : COMBAT_DEATH_FRAME_MS;
}
function monsterDeathTotalMs(m) { return monsterDeathHurtMs(m) + monsterDeathFrames(m).length * monsterDeathMs(m); }
function monsterAttackFrame(m) { const s = monsterSpriteOf(m); return s && s.attack ? s.attack[0] : COMBAT_SLIME_ATTACK_FRAME; }
// All attack frames in play order (the attack pose splits its time across them)
function monsterAttackFrames(m) { const s = monsterSpriteOf(m); return s && s.attack && s.attack.length ? s.attack : [COMBAT_SLIME_ATTACK_FRAME]; }
function monsterHurtFrames(m) { const s = monsterSpriteOf(m); return s ? (s.hurt || []) : COMBAT_SLIME_DAMAGE_FRAMES; }
// Show a monster frame on its card image, applying that frame's feet shift (px)
// Stun effect above the monster's head; the sprite loop shakes it
// Mini boss aura (version 2): rising embers, coloured by the map element
const MINI_EMBER_COLOR = { fire: '#ff2a1a', water: '#4fb8ff', ice: '#4fb8ff', earth: '#0b5d2b', wind: '#ffffff' };
function miniEmbersHTML(m) {
    if (!m.isMiniBoss || m.hp <= 0) return '';
    const el = m.element || (typeof currentPath !== 'undefined' && CAMPAIGN_PATHS[currentPath] ? CAMPAIGN_PATHS[currentPath].element : 'fire');
    const c = MINI_EMBER_COLOR[el] || '#ffd46b';
    const glow = `<span class="mini-aura" style="--ember:${c}"></span>`;
    const embers = [[30, -10, 0], [38, 14, 0.5], [62, -16, 1], [68, 8, 1.5], [50, -4, 0.25]]
        .map(([l, dx, d]) => `<span class="mini-ember" style="left:${l}%; --dx:${dx}px; --ember:${c}; animation-delay:${d}s"></span>`).join('');
    return glow + embers;
}
// Ignite on a monster: monsters with their own art take a fire colour (ail-burn). Slimes and tinted monsters keep
// their colours (a fire recolour turned the slime's eyes red) and only get the fire glow (ail-glow).
function monsterBurnClass(m) {
    if (m.hp <= 0 || !m.ailments || !m.ailments.ignite) return '';
    return (monsterTintClass(m) || !monsterSpriteOf(m)) ? ' ail-glow' : ' ail-burn';
}
// Poison on a monster (CSS in index.html): green bubbles over a green pool.
// The markup is fixed while the ailment lasts, so renderLineupCards adds it once and leaves it running.
function ailmentFxHTML(m) {
    if (m.hp <= 0 || !m.ailments) return '';
    let h = '';
    if (m.ailments.poison) {
        h += '<span class="ail-pool poison"></span>'
            + [[28, 0], [48, 0.7], [66, 1.3], [40, 1.9]].map(([l, d]) => `<span class="ail-bubble" style="left:${l}%; animation-delay:${d}s"></span>`).join('');
    }
    return h; // ignite is a fire colour on the sprite itself (ail-burn class, see the monster img)
}
// Monster stun (CSS, see index.html): three stars on a 10 x 3 px ellipse at 0.12 rad per tick (period 0.873 s).
// The back half sits behind the monster and is dimmer; the front half is in front. "STUN" floats up once,
// and when the stun ends the stars pop into sparkles while the monster shakes its head (stunEndClass).
const STUN_STAR_PERIOD_S = 0.873;
// The stars, back half first, then the STUN label (when withLabel), then the front half. Used by monsters and the player.
function stunStarsHTML(withLabel) {
    const delay = k => `${(-(k / 3) * STUN_STAR_PERIOD_S).toFixed(3)}s`; // stars 120 degrees apart
    const back = [0, 1, 2].map(k => `<span class="st-star st-back" style="--d:${delay(k)}"></span>`).join('');
    const front = [0, 1, 2].map(k => `<span class="st-star st-front" style="--d:${delay(k)}"></span>`).join('');
    const label = withLabel
        ? `<span class="stun-label"><i class="st-star st-front st-mini"></i>STUN<i class="st-star st-front st-mini"></i></span>`
        : '';
    return `<div class="stun-stars">${back}${label}${front}</div>`;
}
// Six sparkles that fly out when a stun ends
function stunSparksHTML() {
    const sparks = [0, 1, 2, 3, 4, 5].map(i => `<span class="st-spark" style="--sa:${i * 60}deg"></span>`).join('');
    return `<div class="stun-stars">${sparks}</div>`;
}
function stunFxHTML(m) {
    if (m.hp <= 0) return '';
    if (m.status && m.status.kind === 'stun') return stunStarsHTML(Date.now() - (m._stunAt || 0) < 700);
    const endAge = Date.now() - (m._stunEndAt || 0);
    if (m._stunEndAt && endAge < 450) return stunSparksHTML();
    return '';
}
// Player stun: the same effect over the hero's head. Built once when the stun starts (so the label plays once),
// then sparkles and a head shake when it ends. The hero's sway is the stun-sway class on its sprite.
const PLAYER_STUN_TOP = 6; // px below the sprite's top edge, where the star ring is centred
let playerStunEndTimer = null;
function syncPlayerStunFx(pfx, psp, show) {
    const mode = pfx.dataset.mode || '';
    if (show) {
        if (mode !== 'stun') {
            clearTimeout(playerStunEndTimer);
            psp.classList.remove('stun-end');
            pfx.innerHTML = stunStarsHTML(true);
            pfx.dataset.mode = 'stun';
            psp.classList.add('stun-sway');
        }
        pfx.style.display = '';
        return;
    }
    if (mode === 'stun') {   // the stun just ended
        pfx.innerHTML = stunSparksHTML();
        pfx.dataset.mode = 'end';
        pfx.style.display = '';
        psp.classList.remove('stun-sway');
        psp.classList.add('stun-end');
        playerStunEndTimer = setTimeout(() => {
            psp.classList.remove('stun-end');
            pfx.innerHTML = '';
            pfx.dataset.mode = '';
            pfx.style.display = 'none';
        }, 450);
    }
}
// The monster picture gets a head shake for a moment after its stun ends
function stunEndClass(m) {
    return m._stunEndAt && Date.now() - m._stunEndAt < 450 && !(m.status && m.status.kind === 'stun') ? ' stun-end' : '';
}
// The lineup card is rebuilt from HTML on every render, so a dying monster's image must start on the
// frame it should be showing right now (and with its shift and fade), or it flickers back to idle
function monsterInitialFrame(m, idleCsv, deadArr) {
    const idleSrc = idleCsv.split(',')[0];
    if (!m._deathAt) return { src: idleSrc, css: '' };
    const e = Date.now() - m._deathAt;
    const hurtMs = monsterDeathHurtMs(m);
    const hurt = monsterHurtFrames(m);
    let src, opacity = '';
    if (e < hurtMs && hurt.length) {
        src = hurt[Math.min(hurt.length - 1, Math.floor(e / hurtMs * hurt.length))];
    } else {
        src = deadArr[Math.min(deadArr.length - 1, Math.max(0, Math.floor((e - hurtMs) / monsterDeathMs(m))))];
        if (monsterIsSlowDeath(m)) {
            const p = Math.min(1, (e - hurtMs) / Math.max(1, monsterDeathTotalMs(m) - hurtMs));
            opacity = `opacity:${(1 - 0.75 * p * p).toFixed(3)};`;
        }
    }
    const s = MONSTER_SPRITES[m.id];
    const sh = (s && s.shift && s.shift[src]) || [0, 0];
    const [dx, dy] = typeof sh === 'number' ? [sh, 0] : sh;
    return { src, css: `${opacity}left:${dx}px;top:${dy}px;` };
}
// Sprite ticks run every 60 ms. Only values that changed are written: setting the same src or position again
// made the browser redo image and layout work on every tick, which lagged the battle on tablets.
function setStyleIf(el, prop, val) { if (el.style[prop] !== val) el.style[prop] = val; }
function setMonsterFrame(img, src) {
    if (img.getAttribute('src') !== src) img.src = src;
    const s = MONSTER_SPRITES[img.dataset.sprite];
    const sh = (s && s.shift && s.shift[src]) || [0, 0];
    const [dx, dy] = typeof sh === 'number' ? [sh, 0] : sh;
    setStyleIf(img, 'left', dx + 'px');
    setStyleIf(img, 'top', dy + 'px');
}
const COMBAT_SLIME_FRAMES = 'assets/combat/slime/slimebase_q85.webp';
// Floating damage number over a combat sprite: bold white normal, bold orange critical
// elem: the attacker's element when it has advantage; the number is then big and bold in that element's colour
function showCombatNumber(selector, amount, crit, elem) {
    if (!(amount > 0)) return;
    const variant = elem ? ['elem-adv', 'elem-' + elem, crit ? 'crit' : ''].filter(Boolean).join(' ') : (crit ? 'crit' : '');
    showCombatText(selector, String(Math.round(amount)), variant);
}
// Floating words over the combat stage, in Thai
const COMBAT_WORDS_TH = {
    'DODGE': 'หลบ', 'REGENERATED': 'ฟื้นฟู', 'STUNNED': 'สตัน', 'NO POTION': 'ไม่มียา', 'Paused': 'หยุดชั่วคราว', 'Resumed': 'เล่นต่อ',
    'Auto Rune ON': 'รูนอัตโนมัติ เปิด', 'Auto Rune OFF': 'รูนอัตโนมัติ ปิด', 'Resurrection ON': 'ฟื้นคืนชีพ เปิด', 'Resurrection OFF': 'ฟื้นคืนชีพ ปิด',
    'Sound On': 'เสียงเปิด', 'Sound Off': 'เสียงปิด', 'Tap again to leave': 'แตะอีกครั้งเพื่อออก',
};
// Floating text above the top border of a combat sprite (damage numbers, MISS)
// Speech balloon at the top middle of the combat screen (white box, thick black border, big bold black text)
function showBossBalloon(text) {
    const stage = document.querySelector('#combat-stage .ts-inner');
    if (!stage) return;
    document.getElementById('boss-balloon')?.remove();
    const wrap = document.createElement('div');
    wrap.id = 'boss-balloon';
    wrap.style.cssText = 'position:absolute; left:960px; top:103px; transform:translateX(-50%); z-index:20; pointer-events:none;';
    const box = document.createElement('div');
    box.textContent = text;
    box.style.cssText = 'background:#ffffff; border:7px solid #000; padding:16px 34px; font-size:34px; font-weight:900; color:#000; white-space:nowrap; box-shadow:0 5px 0 #000;';
    wrap.appendChild(box);
    stage.appendChild(wrap);
    setTimeout(() => { if (wrap.parentNode) wrap.remove(); }, 3000);
}
// Artwork popups (top-up, purchase success): the art is the whole popup, so the default dark panel goes transparent
function useArtPanel() {
    const panel = document.getElementById('game-modal')?.firstElementChild;
    if (panel) panel.classList.add('art-panel');
}
// Waiting for checkout (Xsolla): the top-up artwork with an OK button over its OK area
function showTopUpWaiting() {
    showModal('', '', `<div style="position:relative; width:min(92vw, 560px); aspect-ratio:1200 / 896; margin:0 auto; background:url(assets/diamond/topup_waiting_q85.webp) center / 100% 100% no-repeat;">
        <button onclick="closeModal()" aria-label="OK" style="position:absolute; left:34.2%; top:72.3%; width:31.7%; height:11.6%; background:transparent; border:0; cursor:pointer;"></button>
    </div>`);    useArtPanel();
}

// Red floating notice (replaces browser alert popups). Floats above the anchor element, or the screen centre.
function showFloatNotice(text, anchorSel) {
    let x = window.innerWidth / 2, y = window.innerHeight * 0.4;
    const a = anchorSel ? document.querySelector(anchorSel) : null;
    if (a) { const b = a.getBoundingClientRect(); x = b.left + b.width / 2; y = b.top; }
    const d = document.createElement('div');
    d.className = 'float-notice';
    d.textContent = text;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1400);
}
// Width of the combat stage in design pixels (the .ts-inner box, which is scaled by fitStage)
function earthStageInnerWidth() {
    const inn = document.querySelector('#combat-stage .ts-inner');
    return (inn && parseFloat(inn.style.width)) || 1920;
}
// Each floating number takes a free slot above its sprite, so numbers that land together stack instead of overlapping
const combatTextSlots = {}; // anchor selector -> Set of slots in use
const COMBAT_TEXT_STEP = 40; // design px between stacked numbers
function takeCombatTextSlot(key) {
    const used = combatTextSlots[key] || (combatTextSlots[key] = new Set());
    let i = 0;
    while (used.has(i)) i++;
    used.add(i);
    return i;
}
function freeCombatTextSlot(key, i) { if (combatTextSlots[key]) combatTextSlots[key].delete(i); }

// delayMs: show the number later (heal numbers wait so they do not cover the hit that caused them)
function showCombatText(selector, text, variant, delayMs = 0) {
    if (currentLanguage === 'th' && typeof COMBAT_WORDS_TH !== 'undefined' && COMBAT_WORDS_TH[text]) text = COMBAT_WORDS_TH[text];
    const view = document.getElementById('view-combat');
    if (!view || view.classList.contains('hidden')) return;
    const spawn = () => {
        const anchor = document.querySelector(selector);
        const stage = document.querySelector('#combat-stage .ts-inner');
        if (!anchor || !stage) return;
        const sc = (parseFloat((stage.style.transform.match(/scale\(([0-9.e-]+)/) || [])[1]) || 1);
        const b = anchor.getBoundingClientRect(), ib = stage.getBoundingClientRect();
        const slot = takeCombatTextSlot(selector);
        const d = document.createElement('div');
        d.className = 'combat-dmg' + (variant ? ' ' + variant : '');
        d.textContent = text;
        // Heal and regen numbers sit to the left of damage numbers so the two never share a spot
        const sideX = variant === 'heal' ? -COMBAT_TEXT_STEP * 1.4 : 0;
        d.style.left = ((b.left + b.width / 2 - ib.left) / sc + sideX) + 'px';
        // 'below' labels sit under the anchor (used by the leave prompt), everything else above it
        d.style.top = variant === 'below'
            ? (((b.bottom - ib.top) / sc) + 6) + 'px'
            : (((b.top - ib.top) / sc) - slot * COMBAT_TEXT_STEP) + 'px';
        stage.appendChild(d);
        const life = /\bcrit\b|elem-adv/.test(variant || '') ? 1400 : 900;
        setTimeout(() => { d.remove(); freeCombatTextSlot(selector, slot); }, typeof fxMs === 'function' ? fxMs(life) : life); // crit and element-advantage numbers stay 0.5s longer
    };
    if (delayMs > 0) setTimeout(spawn, delayMs);
    else spawn();
}

// Item dropped on the ground where a monster fell: it lands with a small bounce, stays 1.5 s, then fades
const GROUND_DROP_STAY_MS = 2500;
const GROUND_DROP_FADE_MS = 400;
function showGroundDrop(monsterIndex, iconHTML) {
    const view = document.getElementById('view-combat');
    if (!view || view.classList.contains('hidden') || monsterIndex < 0) return;
    const anchor = document.querySelector(`#monsters-lineup-container > div:nth-child(${monsterIndex + 1}) img`);
    const stage = document.querySelector('#combat-stage .ts-inner');
    if (!anchor || !stage) return;
    const sc = (parseFloat((stage.style.transform.match(/scale\(([0-9.e-]+)/) || [])[1]) || 1);
    const b = anchor.getBoundingClientRect(), ib = stage.getBoundingClientRect();
    const d = document.createElement('div');
    d.className = 'ground-drop';
    d.innerHTML = iconHTML;
    // Scatter: try a few random spots around the monster and take the one farthest from the drops already on the ground
    const baseX = (b.left + b.width / 2 - ib.left) / sc, baseY = (b.bottom - ib.top) / sc - 6;
    const others = [...stage.querySelectorAll('.ground-drop')].map(e => ({ x: parseFloat(e.style.left), y: parseFloat(e.style.top) }));
    let spot = null, bestGap = -1;
    for (let k = 0; k < 14; k++) {
        const x = baseX + (Math.random() * 2 - 1) * 130;
        const y = baseY + (Math.random() * 2 - 1) * 16;
        let gap = Infinity;
        for (const o of others) gap = Math.min(gap, Math.hypot(o.x - x, o.y - y));
        if (gap > bestGap) { bestGap = gap; spot = { x, y }; }
    }
    if (!spot) spot = { x: baseX, y: baseY };
    d.style.left = spot.x + 'px';
    d.style.top = spot.y + 'px';
    d.style.zIndex = String(3 + Math.max(0, Math.round(spot.y / 10))); // lower on screen draws in front
    stage.appendChild(d);
    const land = 350, fadeStart = land + GROUND_DROP_STAY_MS, total = fadeStart + GROUND_DROP_FADE_MS;
    const at = (t) => t / total;
    // Click the item on the ground: it fades away right away
    d.style.pointerEvents = 'auto';
    d.style.cursor = 'pointer';
    let clicked = false;
    const anim = d.animate([
        { transform: 'translate(-50%, -150px) scale(.6)', opacity: 0, offset: 0 },
        { transform: 'translate(-50%, 0) scale(1)', opacity: 1, offset: at(land), easing: 'ease-out' },   // lands
        { transform: 'translate(-50%, -12px)', opacity: 1, offset: at(land + 120) },                      // small bounce
        { transform: 'translate(-50%, 0)', opacity: 1, offset: at(land + 240) },
        { transform: 'translate(-50%, 0)', opacity: 1, offset: at(fadeStart) },                           // stays on the ground
        { transform: 'translate(-50%, 0)', opacity: 0, offset: 1 }                                         // fades
    ], { duration: total, fill: 'forwards' });
    anim.onfinish = () => d.remove();
    d.addEventListener('click', (e) => {
        e.stopPropagation();
        if (clicked) return;
        clicked = true;
        anim.cancel();
        const fade = d.animate([{ transform: 'translate(-50%, 0)', opacity: 1 }, { transform: 'translate(-50%, 0)', opacity: 0 }], { duration: GROUND_DROP_FADE_MS, fill: 'forwards' });
        fade.onfinish = () => d.remove();
    });
}
// Drop shown for a monster: a gear item (by its icon HTML) or an elemental stone (by its element key)
function showMonsterGroundDrop(m, iconHTML) {
    showGroundDrop(monstersList.indexOf(m), iconHTML);
}

// Green number floating over a healed combat sprite (monster or player)
const HEAL_NUMBER_DELAY_MS = 450; // heal numbers appear after the hit numbers
function showHealNumber(selector, amount) {
    if (amount > 0 && selector) showCombatText(selector, '+' + amount, 'heal', HEAL_NUMBER_DELAY_MS);
}
// Green aura over a combat sprite when it is healed (monster or player). Same placement as the damage numbers.
function showHealAura(selector) {
    const view = document.getElementById('view-combat');
    if (!view || view.classList.contains('hidden')) return;
    const anchor = document.querySelector(selector);
    const stage = document.querySelector('#combat-stage .ts-inner');
    if (!anchor || !stage) return;
    const sc = (parseFloat((stage.style.transform.match(/scale\(([0-9.e-]+)/) || [])[1]) || 1);
    const b = anchor.getBoundingClientRect(), ib = stage.getBoundingClientRect();
    const size = Math.max(b.width, b.height) / sc * 1.2;
    const cx = (b.left + b.width / 2 - ib.left) / sc, cy = (b.top + b.height / 2 - ib.top) / sc;
    const d = document.createElement('div');
    d.className = 'heal-aura';
    d.style.width = size + 'px';
    d.style.height = size + 'px';
    d.style.left = (cx - size / 2) + 'px';
    d.style.top = (cy - size / 2) + 'px';
    stage.appendChild(d);
    setTimeout(() => d.remove(), 900);
}

// Player battle sprite. Every frame is shown at its exact file size (no scaling).
// fx,fy = the frame's feet point (lowest opaque row of the art, x = mean of the bottom rows), tracked per frame.
// Each frame's feet point is placed at COMBAT_PLAYER_FOOT relative to the anchor.
// That offset is the idle frame's feet point, so the idle pose stays where it was.
const COMBAT_PLAYER_FOOT = { x: 23.5, y: -1 };
const COMBAT_PLAYER_SCALE = 0.5; // the battle hero is drawn at half the frame size
// The pose frames come from js/hero-body.js (combatPose)
// The critical frame to show: a set may have several (picked at random when the attack starts)
function combatCriFrame(attack) {
    const cri = combatPose().CRI;
    if (!Array.isArray(cri)) return cri;
    return cri[attack.criIdx || 0];
}
// An attack: a short wind-up (attack pose, the hero draws back), then the strike (attack02 pose, lunges forward and holds).
// A critical does the same with critical and critical02, and holds the strike longer.
const COMBAT_PLAYER_WINDUP_MS = 170;  // wind-up: first pose (attack / critical), drawing back; long enough to see
const COMBAT_PLAYER_ATTACK_MS = 420;  // whole attack: wind-up + attack02 (250 ms)
const COMBAT_PLAYER_CRIT_MS = 590;    // whole critical: wind-up + critical02 (420 ms)
const COMBAT_PLAYER_WINDUP_PX = -12;  // wind-up draws back this far
const COMBAT_PLAYER_LUNGE_PX = 40;    // the strike lunges forward this far and back
let combatPlayerAttack = { at: 0, crit: false };
// The hero dies at the end of a lost battle: the fall pose drops slowly onto the floor (PLAYER_FALL_MS), then rests there until the result.
const PLAYER_FALL_MS = 1500;
const PLAYER_FALL_LIFT_PX = 90; // the fall starts this far above the floor (screen px)
let combatPlayerDeadAt = 0;
let combatPlayerFalling = false;
function playPlayerFallAnim() {
    const el = document.getElementById('combat-player-sprite');
    if (!el) return;
    combatPlayerDeadAt = Date.now();
    el.classList.remove('player-hurt'); // no hit flash on the death: the fall is the only effect
    // Stop a running attack lunge (WAAPI only; the CSS idle/hurt animations stay)
    el.getAnimations().forEach(a => { if (!(a instanceof CSSAnimation)) a.cancel(); });
    // The falling figure is the fall pose (tumbling in the air). It starts raised and drops slowly onto the floor.
    // Without the fall art yet, the standing hero drops in its place.
    const fallen = combatDeadFrame();
    applyPlayerFrame(el, fallen || combatPose().IDLE);
    combatPlayerFalling = true;
    // Drop, impact, then two small bounces (1.5 s in total)
    const drop = el.animate([
        { transform: `translateY(-${PLAYER_FALL_LIFT_PX}px)`, offset: 0, easing: 'cubic-bezier(0.55, 0, 0.9, 0.6)' }, // slow start, speeds up
        { transform: 'translateY(0px)', offset: 0.66, easing: 'ease-out' },                                    // impact on the floor
        { transform: 'translateY(-16px)', offset: 0.8, easing: 'ease-in' },                                    // bounce up
        { transform: 'translateY(0px)', offset: 0.9, easing: 'ease-in' },                                      // lands
        { transform: 'translateY(-5px)', offset: 0.95, easing: 'ease-in' },                                    // small bounce
        { transform: 'translateY(0px)', offset: 1 }
    ], { duration: PLAYER_FALL_MS, fill: 'forwards' });
    drop.onfinish = () => {
        drop.cancel();
        combatPlayerFalling = false;
        if (combatDeadFrame()) applyPlayerFrame(el, combatDeadFrame()); // rests on the floor
    };
}
// A frame placed so its torso is where the reference frame's torso is (the feet stay on the ground)
function alignTorso(f, ref) {
    if (!f || !ref || f === ref || f.tx === undefined || ref.tx === undefined) return f;
    return Object.assign({}, f, { fx: f.tx - (ref.tx - ref.fx) });
}
// The frame of an attack: attack (wind-up), then attack02; critical (wind-up), then critical02
function combatAttackFrame(attack, elapsed) {
    const second = elapsed >= (attack.windup || COMBAT_PLAYER_WINDUP_MS);
    const P = combatPose();
    const first = attack.crit ? combatCriFrame(attack) : P.ATTACK;
    if (!second) return first;
    return alignTorso(attack.crit ? (P.CRI2 || first) : (P.ATTACK2 || first), first);
}
// The dead pose, placed where the idle body stands
function combatDeadFrame() {
    const P = combatPose();
    return alignTorso(P.DEAD, P.IDLE);
}
function playPlayerAttackAnim(isCrit) {
    const cri = combatPose().CRI;
    const criCount = Array.isArray(cri) ? cri.length : 1;
    // Fast attacks (high ASPD, 1.5x / 2x speed) can come sooner than the full animation. Then the whole attack is
    // shortened to fit before the next one, and the wind-up takes only a third of it, so attack02 / critical02
    // (the strike) is always seen instead of being cut off by the next attack.
    const full = isCrit ? COMBAT_PLAYER_CRIT_MS : COMBAT_PLAYER_ATTACK_MS;
    const gap = (typeof combatPlayerIntervalMs !== 'undefined' && combatPlayerIntervalMs > 0) ? combatPlayerIntervalMs - 20 : full;
    const dur = Math.max(150, Math.min(full, gap));
    const windup = Math.min(COMBAT_PLAYER_WINDUP_MS, Math.round(dur / 3));
    combatPlayerAttack = { at: Date.now(), crit: !!isCrit, criIdx: Math.floor(Math.random() * criCount), dur, windup };
    const el = document.getElementById('combat-player-sprite');
    if (!el) return;
    el.dataset.lungeAt = String(combatPlayerAttack.at);
    applyPlayerFrame(el, combatAttackFrame(combatPlayerAttack, 0));
    playPlayerAttackLunge(el, combatPlayerAttack.crit);
}
// Player reactions: 'block' when hit, 'dodge' when an attack is evaded. Each shows one frame for a short time (exact file size).
// Place a battle frame so its feet point sits on the player's feet (exact size)
function applyPlayerFrame(img, f, dy = 0) {
    if (!f) return; // still loading
    if (img.getAttribute('src') !== f.src) img.src = f.src; // same picture: not set again every tick
    const S = COMBAT_PLAYER_SCALE;
    setStyleIf(img, 'left', (combatHeroFeet().x - (f.fx !== undefined ? f.fx : f.w / 2) * S) + 'px');
    setStyleIf(img, 'top', (combatHeroFeet().y - (f.fy !== undefined ? f.fy : f.h) * S + dy * S) + 'px');
    setStyleIf(img, 'width', f.w * S + 'px');
    setStyleIf(img, 'height', f.h * S + 'px');
}

// Equipped pet: the pet's idle art stands beside the player's feet, 10px to the left of the player's feet, on the same ground line.
// Each pet name has its art. The Orange Cat Pet (idle frame ocat1). The old 'Support Slime Pet' name is kept so saved pets still show the cat.
const PET_SPRITES = {
    'Orange Cat Pet': { src: 'assets/combat/ocat/ocat1_q85.webp', w: 100, h: 90, fx: 50, fy: 90 },
    'Support Slime Pet': { src: 'assets/combat/ocat/ocat1_q85.webp', w: 100, h: 90, fx: 50, fy: 90 },
    'Orange Stray Cat': { src: 'assets/combat/ocat/ocat1_q85.webp', w: 100, h: 90, fx: 50, fy: 90 },
    'Orange Cat': { src: 'assets/combat/ocat/ocat1_q85.webp', w: 100, h: 90, fx: 50, fy: 90 },
    // Midnight Stray Cat: sits on the main page like the orange cat (shop cat sitting frame)
    'Midnight Stray Cat': { src: 'assets/cha/page/blackcat/cat_3_q85.webp', w: 139, h: 96, fx: 70, fy: 96, flip: true },
};
// Midnight Stray Cat art: walk = bc1-4 at 400 ms per frame; click = the shopkeeper's black cat (6, 4, 6, angry sound, 10 s cooldown)
const MIDNIGHT_PET_NAME = 'Midnight Stray Cat';
const MIDNIGHT_ART = {
    walk: n => `assets/pet/blackcat/bc${n}_q85.webp`, walkFrames: 4, walkFrameMs: 400,
    sit: 'assets/cha/page/blackcat/cat_3_q85.webp',
    click: n => `assets/cha/page/blackcat/cat_${n}_q85.webp`, clickSeq: [6, 4, 6], clickStepMs: 600,
};
function isMidnightPet(it) { return !!it && it.name === MIDNIGHT_PET_NAME; }
// The pet's icon: its own icon when it has one, else the Midnight icon or the orange cat icon
function petIconSrc(it) {
    if (it && it.icon) return it.icon;
    return isMidnightPet(it) ? 'assets/pet/blackcat/icon_q85.webp?v=2' : 'assets/shop/diamond/ocatpet_q85.webp';
}
let midnightCooldownUntil = 0;
// Plays the Midnight click: angry sound, frames 6, 4, 6 at 600 ms each, then the sitting frame. 1 second cooldown.
function midnightClickPlay(setFrame, onDone) {
    if (Date.now() < midnightCooldownUntil) { onDone(); return; }
    midnightCooldownUntil = Date.now() + 1000; // 1 second cooldown
    playSfx(SFX.angryCat);
    let i = 0;
    const step = () => {
        if (i >= MIDNIGHT_ART.clickSeq.length) { setFrame(3); onDone(); return; }
        setFrame(MIDNIGHT_ART.clickSeq[i++]);
        setTimeout(step, MIDNIGHT_ART.clickStepMs);
    };
    step();
}
const COMBAT_PET_GAP_X = 120;
// Fine position of the combat pet (px) from the player's feet anchor: 50 left, 60 up
const COMBAT_PET_OFFSET = { dx: -50, dy: -60 };
// Main page pet: its feet stand 200px to the right of the straw man's base centre (dummy at left 997, top 602, 171x207; base at (85.5, 200.6))
const TOWN_DUMMY_FEET = { left: 997 + 85.5 + 200, top: 602 + 200.6 };
function petSpriteOf() {
    const pet = player && player.equipped && player.equipped.pet;
    return pet ? (PET_SPRITES[pet.name] || null) : null;
}
function placePetImg(el, spec, feetX, feetY) {
    // While the pet is licking, its frames are not reset to the idle picture
    if (!el.dataset.licking && el.getAttribute('src') !== spec.src) el.src = spec.src;
    el.style.display = '';
    el.style.width = spec.w + 'px';
    el.style.height = spec.h + 'px';
    el.style.left = (feetX - spec.fx) + 'px';
    el.style.top = (feetY - spec.fy) + 'px';
    el.style.scale = spec.flip ? '-1 1' : ''; // Midnight Stray Cat faces the other way (separate from the idle bob transform)
}
function syncPetSprite() {
    const spec = petSpriteOf();
    const el = document.getElementById('combat-pet-sprite');
    if (el) {
        if (!spec) el.style.display = 'none';
        else placePetImg(el, spec, combatHeroFeet().x - COMBAT_PET_GAP_X + COMBAT_PET_OFFSET.dx, combatHeroFeet().y + COMBAT_PET_OFFSET.dy);
    }
    syncPagePetSprites(spec);
}
function syncPagePetSprites(spec) {
    const pet = document.getElementById('town-pet');
    const house = document.getElementById('town-pet-house');
    if (house) {
        // Pet house: 156px wide (about 20% bigger than the first size, aspect kept), floor just under the pet's feet, behind the pet. Always shown on the main page.
        house.style.display = '';
        const hw = 156, hh = Math.round(hw * HOME_PET_RATIO[homePetHouseLevel()]); // each pet house level has its own height (300 px wide art)
        house.style.left = (TOWN_DUMMY_FEET.left - hw / 2 + 35) + 'px'; // 35px right of the pet spot
        house.style.top = (TOWN_DUMMY_FEET.top + 4 - hh - 25) + 'px'; // 25px up (5px down from the last spot)
    }
    if (!pet) return;
    if (!spec) { pet.style.display = 'none'; return; }
    placePetImg(pet, spec, TOWN_DUMMY_FEET.left, TOWN_DUMMY_FEET.top);
}
setInterval(() => { if (!document.hidden) syncPetSprite(); }, 100); // skip while minimised
// Friendship from play: the first play of each day (per pet) adds 1 point and shows a heart. Later plays are animation only.
function petDayKey(d = new Date()) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function petDailyPlay(item) {
    if (!item || friendTentVisiting()) return false; // visiting a friend's tent: animation only, no friendship
    const day = petDayKey();
    if (item.lastPlayDay === day) return false;
    item.lastPlayDay = day;
    addPetFriendship(item, 1);
    if (typeof saveGame === 'function') saveGame();
    return true;
}
// A floating heart above the pet's head (x, y in the same coordinates as the parent element)
function spawnPetHeart(parent, x, y) {
    if (!parent) return;
    const h = document.createElement('div');
    h.className = 'pet-heart';
    h.textContent = '❤️';
    h.style.left = x + 'px';
    h.style.top = y + 'px';
    parent.appendChild(h);
    setTimeout(() => h.remove(), 2500);
}
// Click the pet: it sits, licks and sits again, same timing and frames as the main page cat
const PET_LICK_BASE = 'assets/combat/ocat/ocat';
function petLick(el) {
    if (!el || el.dataset.licking || el.style.display === 'none') return;
    if (petDailyPlay(player.equipped && player.equipped.pet)) {
        spawnPetHeart(el.parentElement, parseFloat(el.style.left) + 50, parseFloat(el.style.top) - 20);
    }
    // First pet of the day: after the lick, the pet shows what it found today (js/pet-finds.js)
    const findPet = player.equipped && player.equipped.pet;
    if (typeof petDailyFind === 'function') setTimeout(() => petDailyFind(findPet), 1600);
    el.dataset.licking = '1';
    if (isMidnightPet(findPet)) {
        midnightClickPlay(n => { el.src = MIDNIGHT_ART.click(n); }, () => { delete el.dataset.licking; el.src = MIDNIGHT_ART.sit; });
        return;
    }
    playSfx(SFX.meow);
    const show = n => { el.src = `${PET_LICK_BASE}${n}_q85.webp`; };
    show(1);
    setTimeout(() => {
        let step = 0;
        show(CAT_LICK_SEQ[step++]);
        const timer = setInterval(() => {
            if (step >= CAT_LICK_SEQ.length) {
                clearInterval(timer);
                show(1);
                setTimeout(() => {
                    delete el.dataset.licking;
                    el.src = `${PET_LICK_BASE}1_q85.webp`;
                }, CAT_LICK_REST_MS);
                return;
            }
            show(CAT_LICK_SEQ[step++]);
        }, CAT_LICK_FRAME_MS);
    }, CAT_LICK_IDLE_MS);
}
document.addEventListener('DOMContentLoaded', () => {
    ['combat-pet-sprite', 'town-pet'].forEach(id => {
        const el = document.getElementById(id);
        if (el) { el.style.cursor = 'pointer'; el.style.pointerEvents = 'auto'; el.addEventListener('click', () => petLick(el)); }
    });
});
// Monster attack: the card's sprite shows the attack pose and lunges forward at once (same moment as the player's lunge)
function monsterCardImg(m) {
    const idx = monstersList.indexOf(m);
    return idx < 0 ? null : document.querySelector(`#monsters-lineup-container > div:nth-child(${idx + 1}) img`);
}
function lungeEl(el, dx, startedAgoMs) {
    if (!el || !el.animate) return;
    const a = el.animate([
        { transform: 'translateX(0px)' },
        { transform: `translateX(${dx}px)`, offset: 0.5 },
        { transform: 'translateX(0px)' }
    ], { duration: 200, easing: 'ease-in-out' });
    if (startedAgoMs) a.currentTime = startedAgoMs; // a redraw in the middle of the lunge resumes it
}
function startMonsterAttack(m, delayMs = 0) {
    if (delayMs > 0) {
        const requestedAt = Date.now();
        // a hit after the request cancels this pending attack
        setTimeout(() => { if (m.hp > 0 && !(m._hitAt > requestedAt)) startMonsterAttack(m, 0); }, delayMs);
        return;
    }
    m._attackAt = Date.now();
    m._animAt = m._attackAt;
    // (the damaged pose is not cleared here: the newer of hurt/attack wins in the frame loop)
    const el = monsterCardImg(m);
    if (!el) return;
    el.dataset.attackAt = String(m._attackAt);
    el.dataset.lungeAt = String(m._attackAt);
    setMonsterFrame(el, monsterAttackFrame(m));
    lungeEl(el, COMBAT_MONSTER_LUNGE_PX, 0);
}
// Short lunge of the player sprite (dx px out and back, 0.2s)
function playPlayerLunge(el, dx) {
    if (!el || !el.animate) return;
    el.animate([
        { transform: 'translateX(0px)' },
        { transform: `translateX(${dx}px)`, offset: 0.5 },
        { transform: 'translateX(0px)' }
    ], { duration: 200, easing: 'ease-in-out' });
    lungeHat(el, dx);
}
// Attack movement: draw back during the wind-up, then lunge forward on the strike and return by the end
function playPlayerAttackLunge(el, crit) {
    if (!el || !el.animate) return;
    const T = combatPlayerAttack.dur || (crit ? COMBAT_PLAYER_CRIT_MS : COMBAT_PLAYER_ATTACK_MS);
    const W = combatPlayerAttack.windup || COMBAT_PLAYER_WINDUP_MS;
    const w = W / T;
    const peak = Math.min(0.9, (W + 90) / T); // the strike reaches its furthest point 90 ms after the wind-up
    const frames = [
        { transform: 'translateX(0px)', offset: 0, easing: 'ease-out' },
        { transform: `translateX(${COMBAT_PLAYER_WINDUP_PX}px)`, offset: w, easing: 'ease-out' },
        { transform: `translateX(${COMBAT_PLAYER_LUNGE_PX}px)`, offset: peak, easing: 'ease-in-out' },
        { transform: 'translateX(0px)', offset: 1 }
    ];
    el.animate(frames, { duration: T });
    const shadow = document.getElementById('combat-player-shadow');
    if (shadow && shadow.animate) shadow.animate(frames, { duration: T });
}
// The hat and the ground shadow move with the body during a lunge (the hat keeps its tilt)
function lungeHat(el, dx) {
    const shadow = document.getElementById('combat-player-shadow');
    if (shadow && shadow.animate) {
        shadow.animate([
            { transform: 'translateX(0px)' },
            { transform: `translateX(${dx}px)`, offset: 0.5 },
            { transform: 'translateX(0px)' }
        ], { duration: 200, easing: 'ease-in-out' });
    }
}
// Place a reaction frame on the player's feet point
function applyPlayerReactFrame(img, f) {
    applyPlayerFrame(img, f);
}
const COMBAT_PLAYER_REACT_MS = 600;
let combatPlayerReact = { at: 0, kind: null };
function playPlayerReactAnim(kind) {
    combatPlayerReact = { at: Date.now(), kind };
    // Show the reaction frame right away (no waiting for the next sprite tick)
    const el = document.getElementById('combat-player-sprite');
    if (el && combatPose().REACT[kind]) applyPlayerReactFrame(el, combatPose().REACT[kind]);
}
// Monster colour by element (CSS filter on the shared slime sprite only). Bosses, mini-bosses and monsters with their own art keep their look.
function monsterTintClass(m) {
    if (m.isMiniBoss) return 'tint-gold'; // mini bosses turn gold (CSS filter)
    if (m.isBoss) return '';
    if (monsterSpriteOf(m)) return ''; // monsters with their own art keep their colours; only the slime art is tinted
    return ({ fire: 'tint-fire', water: 'tint-water', wind: 'tint-wind' })[m.element] || '';
}
// Dodge lunge: the sprite moves 40px back and returns in 0.2s. Web Animations API, so every dodge plays.
function playPlayerDodgeLunge() {
    const el = document.getElementById('combat-player-sprite');
    if (!el || !el.animate) return;
    el.animate([
        { transform: 'translateX(0px)' },
        { transform: 'translateX(-40px)', offset: 0.5 },
        { transform: 'translateX(0px)' }
    ], { duration: 200, easing: 'ease-in-out' });
    lungeHat(el, -40);
}
// Game pages: no text highlighting by drag and no right-click menu (typing fields keep both)
document.addEventListener('contextmenu', (e) => {
    if (!e.target.closest || !e.target.closest('input, textarea, [contenteditable]')) e.preventDefault();
});
// Red flash on the player's battle sprite when it takes damage
// Armor Break: the intact armor shakes hard for 0.7 s, then the broken pieces grow and fade out over 1 s,
// drawn over the player character (a little bigger than the sprite)
function playArmorBreakFx() {
    const sprite = document.getElementById('combat-player-sprite');
    const stage = document.querySelector('#combat-stage .ts-inner');
    if (!sprite || !stage) return;
    const sc = (parseFloat((stage.style.transform.match(/scale\(([0-9.e-]+)/) || [])[1]) || 1);
    const r = sprite.getBoundingClientRect(), ib = stage.getBoundingClientRect();
    const cx = (r.left + r.width / 2 - ib.left) / sc;
    const cy = (r.top + r.height * 0.45 - ib.top) / sc;
    const w = (r.width / sc) * 1.15;
    const img = document.createElement('img');
    img.className = 'armor-break-fx';
    img.alt = '';
    img.src = 'assets/combat/armorbreak/armor_1_q85.webp';
    img.style.cssText = `left:${cx}px; top:${cy}px; width:${w}px;`;
    stage.appendChild(img);
    setTimeout(() => { img.src = 'assets/combat/armorbreak/armor_4_q85.webp'; img.classList.add('armor-break-go'); }, 700);
    setTimeout(() => img.remove(), 1700);
}
function flashPlayerHurt() {
    const el = document.getElementById('combat-player-sprite');
    if (!el) return;
    el.classList.remove('player-hurt');
    void el.offsetWidth; // restart the animation
    el.classList.add('player-hurt');
}
// Player and monster positions for the current earth layout (default: the original layout)
let combatShadowLift = 0; // px the player shadow is raised on fire, wind and ice bases
let combatPlayerAnchor = { x: 515.5, y: 871, left: 464, top: 657 }; // x/y = feet centre, left/top = idle sprite
let combatEarthMonsterPos = null; // per-position [left, top] for the current layout, or null for the default
// Default lineup position for each of the 6 slots (same as the CSS nth-child rules)
const LINEUP_DEFAULT_POS = [[914, 784], [1065, 784], [1218, 769], [1358, 721], [1507, 671], [1658, 659]];
setInterval(() => {
    if (document.hidden) return; // idle animation pauses while minimised
    const now = Date.now();
    document.querySelectorAll('img.idle-anim').forEach(img => {
        if (img.id === 'combat-player-sprite') {
            if (combatPlayerFalling) return; // the slow fall owns the sprite until it lands
            if (combatPlayerDeadAt && !img.classList.contains('player-fall')) {
                // Dead: the fall pose stays until the next battle
                const dead = combatDeadFrame();
                if (dead) {
                    img.getAnimations().forEach(a => { if (!(a instanceof CSSAnimation)) a.cancel(); }); // clear a tilt left from a fall that had no lying frame
                    applyPlayerFrame(img, dead);
                }
                return;
            }
            const ae = now - combatPlayerAttack.at;
            if (combatPlayerAttack.at && ae >= 0 && ae < (combatPlayerAttack.dur || (combatPlayerAttack.crit ? COMBAT_PLAYER_CRIT_MS : COMBAT_PLAYER_ATTACK_MS))) {
                // Attack: the attack pose plays and the sprite lunges forward once per attack
                if (img.dataset.lungeAt !== String(combatPlayerAttack.at)) {
                    img.dataset.lungeAt = String(combatPlayerAttack.at);
                    playPlayerAttackLunge(img, combatPlayerAttack.crit);
                }
                applyPlayerFrame(img, combatAttackFrame(combatPlayerAttack, ae));
                return;
            }
            const re = now - combatPlayerReact.at;
            if (combatPlayerReact.kind && re >= 0 && re < COMBAT_PLAYER_REACT_MS) {
                applyPlayerReactFrame(img, combatPose().REACT[combatPlayerReact.kind]);
                return;
            }
            if (img.style.animation) img.style.animation = ''; // back from the death fall
            applyPlayerFrame(img, combatPose().IDLE);
            return;
        }
        const deathAt = Number(img.dataset.deathAt) || 0;
        if (deathAt) {
            const e = typeof slowmoElapsed === 'function' ? slowmoElapsed(deathAt, now) : now - deathAt; // slowed during a boss's last-hit slow motion
            const total = Number(img.dataset.deathTotal) || COMBAT_DEATH_TOTAL_MS;
            const ms = Number(img.dataset.deathMs) || COMBAT_DEATH_FRAME_MS;
            const dead = img.dataset.deathFrames ? img.dataset.deathFrames.split(',') : COMBAT_SLIME_DEATH_FRAMES;
            const hurtMs = Number(img.dataset.deathHurtMs) || 0; // boss: damaged pose first
            if (e >= total) {
                if (img.parentElement) img.parentElement.style.display = 'none';
                return;
            }
            if (e < hurtMs) {
                const hurt = img.dataset.hurtFrames ? img.dataset.hurtFrames.split(',') : [];
                if (hurt.length) setMonsterFrame(img, hurt[Math.min(hurt.length - 1, Math.floor(e / hurtMs * hurt.length))]);
                setStyleIf(img, 'filter', e < COMBAT_HIT_FLASH_MS ? COMBAT_HIT_FLASH_FILTER : '');
                return;
            }
            setStyleIf(img, 'filter', e < COMBAT_HIT_FLASH_MS ? COMBAT_HIT_FLASH_FILTER : ''); // the killing hit flashes red too
            if (img.dataset.slowDeath === '1') {
                // Boss death in slow motion: the death frames step slowly while the body fades out
                const p = Math.min(1, (e - hurtMs) / Math.max(1, total - hurtMs));
                img.style.opacity = String(1 - 0.75 * p * p);
            }
            setMonsterFrame(img, dead[Math.min(dead.length - 1, Math.floor((e - hurtMs) / ms))]);
            return;
        }
        // Hurt and attack: whichever started later plays and overrides the other (idle is the fallback)
        const hitAt = Number(img.dataset.hitAt) || 0;
        const elapsed = now - hitAt;
        const hurt = img.dataset.hurtFrames ? img.dataset.hurtFrames.split(',') : [];
        const hurtLen = Math.max(1, hurt.length) * COMBAT_DAMAGE_FRAME_MS;
        const hurtOn = hitAt && elapsed >= 0 && elapsed < hurtLen;
        const atkAt = Number(img.dataset.attackAt) || 0;
        const ae = now - atkAt;
        const attackOn = atkAt && ae >= 0 && ae < COMBAT_MONSTER_ATTACK_MS;
        const redFlashOn = hitAt && elapsed >= 0 && elapsed < COMBAT_HIT_FLASH_MS; // same red flash as the player's sprite
        if (attackOn) {
            // Attack pose has priority and plays to the end; the red flash still shows on a hit
            setStyleIf(img, 'filter', redFlashOn ? COMBAT_HIT_FLASH_FILTER : '');
            const aFrames = img.dataset.attackFrames ? img.dataset.attackFrames.split(',') : [img.dataset.attackFrame || COMBAT_SLIME_ATTACK_FRAME];
            setMonsterFrame(img, aFrames[Math.min(aFrames.length - 1, Math.floor(ae / (COMBAT_MONSTER_ATTACK_MS / aFrames.length)))]);
            return;
        }
        if (hurtOn) {
            if (hurt.length) setMonsterFrame(img, hurt[Math.min(hurt.length - 1, Math.floor(elapsed / COMBAT_DAMAGE_FRAME_MS))]);
            setStyleIf(img, 'filter', redFlashOn ? COMBAT_HIT_FLASH_FILTER : '');
            return;
        }
        if (img.style.filter) img.style.filter = '';
        if (img.dataset.stunned === '1') return; // stunned: idle animation stops on its current frame
        const frames = img.dataset.frames.split(',');
        setMonsterFrame(img, frames[Math.floor(now / 500) % frames.length]); // idle: one frame every 500ms
    });
    // Player stun effect (same stars as the monsters): centred over the hero's head while stunned
    const pfx = document.getElementById('combat-player-stun');
    const psp = document.getElementById('combat-player-sprite');
    if (pfx && psp) {
        const stunned = Date.now() < playerStunUntil;
        // Only over the hero once it has a real place on the stage: never at the page's top-left corner
        const placed = psp.style.left !== '' && psp.style.top !== '' && psp.getClientRects().length > 0;
        syncPlayerStunFx(pfx, psp, stunned && placed);
        if (stunned && placed) {
            const sl = parseFloat(psp.style.left) || 0, st = parseFloat(psp.style.top) || 0, sw = parseFloat(psp.style.width) || 95;
            const hx = heroBodyHeadX('base'); // the head's centre in the frame, scaled to the battle size
            const headX = hx === null ? sw / 2 : hx * COMBAT_PLAYER_SCALE;
            pfx.style.left = (sl + headX) + 'px';
            pfx.style.top = (st + PLAYER_STUN_TOP) + 'px';
        }
    }
}, 60);

// Combat page copy of the main page character info: mirror its values (IDs end in -c)
function syncCombatInfo() {
    ['header-player-name', 'header-base-lv', 'header-job-lv', 'top-base-exp-text', 'top-job-exp-text', 'town-gold', 'town-diamonds'].forEach(id => {
        const src = document.getElementById(id), dst = document.getElementById(id + '-c');
        // textContent: reading innerText forced a layout of the whole page on every update
        if (src && dst && dst.textContent !== src.textContent) dst.textContent = src.textContent;
    });
    ['top-base-exp-bar', 'top-job-exp-bar'].forEach(id => {
        const src = document.getElementById(id), dst = document.getElementById(id + '-c');
        if (src && dst) dst.style.width = src.style.width;
    });
    const vip = document.getElementById('header-vip-badge'), vipC = document.getElementById('header-vip-badge-c');
    if (vip && vipC) { vipC.innerText = vip.innerText; vipC.className = vip.className; }
    const av = document.getElementById('header-avatar-container'), avC = document.getElementById('combat-avatar-c');
    if (av && avC) avC.innerHTML = av.innerHTML;
}

function updateAvatarDisplay() {
    let container = document.getElementById('header-avatar-container');
    // The new-avatar alert stays until the player first clicks the avatar (remembered in the save)
    const avatarAlert = document.getElementById('avatar-alert');
    if (avatarAlert) avatarAlert.style.display = player.avatarClicked ? 'none' : 'block'; // inline, so it does not depend on the stylesheet
    if (!container) return;
    container.innerHTML = avatarMarkup(player.avatar, 'w-full h-full object-cover');
}

// Player stat avatar: click to choose a monster avatar (the first click also dismisses the new-avatar alert)
function openAvatarPicker() {
    if (!player.avatarClicked) {
        player.avatarClicked = true;
        saveGame();
        updateAvatarDisplay();
    }
    const options = AVATARS.map(av => {
        // Locked avatars are grey; their requirement shows only when clicked
        if (!isAvatarUnlocked(av)) return `
        <button onclick="showAvatarLockInfo('${av}', this)" class="h-64 w-64 rounded-xl border border-slate-700 bg-slate-900 cursor-pointer overflow-hidden">
            <div class="w-full h-full grayscale opacity-40">${avatarMarkup(av, 'w-full h-full object-cover')}</div>
        </button>`;
        return `
        <button onclick="pickPlayerAvatar('${av}')" class="h-64 w-64 rounded-xl border border-slate-700 bg-slate-900 hover:border-amber-400 cursor-pointer overflow-hidden">
            ${avatarMarkup(av, 'w-full h-full object-cover')}
        </button>`;
    }).join('');
    showModal("Choose Avatar", "", closeCornerHTML() + `<div id="avatar-picker-host" class="relative"><div class="grid grid-cols-2 gap-3 justify-items-center max-h-[70vh] overflow-y-auto p-1">${options}</div></div>`);
    // The picker needs room for two 256px columns
    const box = document.querySelector('#game-modal > div');
    if (box) box.style.maxWidth = '760px';
}
// Locked avatar: a panel slides out on the right of the tile. Clicking outside slides it back.
function showAvatarLockInfo(av, tileEl) {
    closeAvatarLockInfo();
    const host = document.getElementById('avatar-picker-host');
    if (!host || !tileEl) return;
    const panel = document.createElement('div');
    panel.id = 'avatar-lock-panel';
    panel.innerHTML = `<div class="font-bold text-amber-300">Locked</div><div class="mt-1">${avatarLockTitle(av) || 'This avatar is locked.'}</div>`;
    const hostRect = host.getBoundingClientRect();
    const tileRect = tileEl.getBoundingClientRect();
    // Work in the picker's own (unscaled) pixels, so the stage scale does not shift the panel
    const k = (hostRect.width / (host.offsetWidth || 1)) || 1;
    const W = 300, GAP = 12;
    const tileL = (tileRect.left - hostRect.left) / k, tileR = (tileRect.right - hostRect.left) / k;
    const hostW = host.offsetWidth, hostH = host.offsetHeight;
    // Open on the right of the tile when there is room, otherwise on its left; always keep it inside the picker
    const fitsRight = hostW - tileR >= W + GAP;
    let left = fitsRight ? tileR + GAP : tileL - W - GAP;
    left = Math.max(0, Math.min(left, hostW - W));
    let top = (tileRect.top - hostRect.top) / k;
    top = Math.max(0, Math.min(top, hostH - 120));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
    host.appendChild(panel);
    requestAnimationFrame(() => panel.classList.add('open'));
    // Listen after this click finishes, so the opening click does not close it
    setTimeout(() => document.addEventListener('pointerdown', avatarLockOutsideClick, true), 0);
}
function avatarLockOutsideClick(e) {
    if (e.target.closest && e.target.closest('#avatar-lock-panel')) return;
    closeAvatarLockInfo();
}
function closeAvatarLockInfo() {
    document.removeEventListener('pointerdown', avatarLockOutsideClick, true);
    const panel = document.getElementById('avatar-lock-panel');
    if (!panel) return;
    panel.classList.remove('open'); // slide back
    setTimeout(() => panel.remove(), 250);
}

function pickPlayerAvatar(av) {
    player.avatar = av;
    selectedAvatarChoice = av;
    updateUI();
    saveGame();
    closeModal();
}

// Click a rune window in combat to see the rune's full detail
// Click a rune in the combat rune row: show it as a big rune card with its full detail
function showRuneDetail(index) {
    const r = (player.currentRunRunes || [])[index];
    if (!r) return;
    const def = RUNE_DEFS[r.id];
    const rarity = def ? def.rarity : 1;
    const detail = def ? thRuneText(r.id, runeN(r.id), def.text(runeN(r.id))) : r.desc;
    const html = `<div id="rune-card-view" class="flex flex-col items-center gap-4">
            <div class="rune-pick-card rune-acq-card">
                <img class="rune-pick-art" src="assets/combat/runes/bigr${rarity}_q85.webp" alt="">
                <span class="rune-pick-text">
                    <span class="rune-pick-name">${escapeHtml(thRuneName(r.id, r.name))}</span>
                    <span class="rune-pick-desc">${runeHighlightHtml(detail)}</span>
                </span>
            </div>
            <button onclick="closeModal()" class="mx-auto w-40 py-2 border border-slate-700 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer transition">Close</button>
        </div>`;
    showModal(thRuneName(r.id, r.name), '', html);
}

function showModal(title, message, customHTML = '', onCloseCallback = null) {
    document.getElementById('stash-return')?.remove(); // the stash's corner button belongs to the stash only
    let titleEl = document.getElementById('modal-title');
    let msgEl = document.getElementById('modal-message');
    let area = document.getElementById('modal-content-area');
    let btn = document.getElementById('modal-close-btn');
    let modalEl = document.getElementById('game-modal');

    if (titleEl) { titleEl.innerText = title; titleEl.style.display = title ? '' : 'none'; } // an empty title is hidden (the banner replaces it)
    if (msgEl) msgEl.innerText = message;
    if (area) area.innerHTML = customHTML;
    if (modalEl && modalEl.firstElementChild) { modalEl.firstElementChild.classList.add('relative'); modalEl.firstElementChild.classList.remove('art-panel'); modalEl.firstElementChild.style.maxWidth = ''; const isSummary = !!(area && area.querySelector('.summary-banner'));
        modalEl.firstElementChild.classList.toggle('summary-window', isSummary);
        modalEl.firstElementChild.style.overflowX = isSummary ? 'visible' : ''; // the banner's glow and sparks may pass the window edge
        modalEl.firstElementChild.style.overflowY = isSummary ? 'visible' : '';
    }
    if (btn) {
        if (customHTML) btn.classList.add('hidden');
        else btn.classList.remove('hidden');
    }
    window.modalCallback = onCloseCallback;
    if (modalEl) modalEl.classList.remove('hidden');
    // Rune pick: no background blur, no title text
    const isRune = !!document.getElementById('rune-pick-root') || !!document.getElementById('rune-card-view');
    if (titleEl) titleEl.style.display = isRune ? 'none' : '';
    if (modalEl) modalEl.style.backdropFilter = isRune ? 'none' : '';
    fitModalPanel(!!customHTML);
}
// The summary panel is laid out at a fixed design width and scaled to fill the window.
// Plain notifications keep their normal size.
const SUMMARY_PANEL_W = 1000;
function fitModalPanel(isSummary) {
    const panel = document.querySelector('#game-modal > div');
    if (!panel) return;
    if (!isSummary) { panel.style.width = ''; panel.style.maxWidth = ''; panel.style.transform = ''; panel.style.maxHeight = ''; panel.style.overflowY = ''; panel.style.background = ''; return; }
    // Rune pick: a wide panel at true size (three cards side by side), no scaling, half-transparent window
    // Rune card view: a narrow panel around one big rune card
    if (document.getElementById('rune-card-view')) {
        panel.style.width = '380px';
        panel.style.maxWidth = '94vw';
        panel.style.transform = '';
        panel.style.maxHeight = '92vh';
        panel.style.overflowY = 'auto';
        panel.style.background = 'rgba(15, 23, 42, 0.5)';
        return;
    }
    if (document.getElementById('rune-pick-root')) {
        panel.style.width = '1000px';
        panel.style.maxWidth = '94vw';
        panel.style.transform = '';
        panel.style.maxHeight = '92vh';
        panel.style.overflowY = 'auto';
        panel.style.background = 'rgba(15, 23, 42, 0.5)';
        return;
    }
    panel.style.background = '';
    // Scale by width (about 90% of the window), then cap the height and scroll inside the panel if the log is long
    panel.style.width = SUMMARY_PANEL_W + 'px';
    panel.style.maxWidth = 'none';
    const s = Math.min(2.5, (window.innerWidth * 0.9) / SUMMARY_PANEL_W);
    panel.style.transform = `scale(${s})`;
    panel.style.maxHeight = ((window.innerHeight * 0.9) / s) + 'px'; // design px: 90% of the window height when scaled
    // The win/lose banner's glow and sparks may pass the window edge, so the banner window does not clip them
    panel.style.overflowY = panel.classList.contains('summary-window') ? 'visible' : 'auto';
    panel.style.overflowX = panel.classList.contains('summary-window') ? 'visible' : '';
}
window.addEventListener('resize', () => {
    const modalEl = document.getElementById('game-modal');
    if (modalEl && !modalEl.classList.contains('hidden') && document.getElementById('modal-content-area')?.innerHTML) fitModalPanel(true);
});

function closeModal() {
    let modalEl = document.getElementById('game-modal');
    if (modalEl) modalEl.classList.add('hidden');
    if (window.modalCallback) {
        let cb = window.modalCallback;
        window.modalCallback = null;
        cb();
    }
}

// Earth map: each combat picks 1 background, 1 base layer and the foreground
// Battle art per path: each stage picks one background and one base layer; the foreground is fixed
// Flat stage art: one full-stage image per path (no background or foreground layers).
// feet = the player's feet point; monsters = each slot's feet point (sprite bottom on the flat ground). Positions are first-pass placements.
const COMBAT_TRANSPARENT = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
function flatLayout(feet, monsterFeet) {
    const idle = combatPose().IDLE || { fx: 0, fy: 0 }; // frame still composing
    return {
        player: { x: feet[0], y: feet[1], left: feet[0] - idle.fx, top: feet[1] - idle.fy },
        hud: { left: feet[0] - 102, top: feet[1] + 20 }, // HP and armor below the character
        monsters: monsterFeet.map(([x, y]) => [x - 100, y - 100]) // card: 200px wide, sprite bottom at the card's 100px sprite box
    };
}
function flatArt(name, feet, monsterFeet) {
    return {
        bg: [`assets/combat/flat/${name}_flat_q85.webp`],
        base: [COMBAT_TRANSPARENT],
        fg: null,
        layouts: { [`${name}_flat`]: flatLayout(feet, monsterFeet) }
    };
}
// Earth combat art:
//   '3d'   = Blender 2.5D layers (sky, forest, tilted ground), with depth blur, a slow parallax sway,
//            a pan at stage start and a small zoom on crits
//   'e1'   = hand-painted layers (far mountains, front trees, ground on top) with a blur and light glow
//   'flat' = the old flat Earth image
const EARTH_ART_MODE = '3d';
const FIRE_ART_MODE = '3d'; // '3d' = Blender 2.5D layers (same style as Earth); anything else = the old flat fire image
const ICE_ART_MODE = '3d'; // switch to '3d' once assets/combat/ice3d/*.webp are rendered
// Ice combat art: same 3D layers as Fire (sky, tilted ground with the items flat on top, forest)
function ice3dArt() {
    // Fire stand points moved up 50px
    const feet = [500, 790], monsterFeet = [[820, 790], [960, 780], [1150, 775], [1350, 775], [1550, 780], [1740, 785]];
    return {
        bg: ['assets/combat/ice3d/sky.webp'],
        base: ['assets/combat/ice3d/base.webp', 'assets/combat/ice3d/base2.webp', 'assets/combat/ice3d/base3.webp'],
        baseDy: [0, 0, 0], // ground sets 2 and 3: how much lower (px) the fighters stand
        fg: ['assets/combat/ice3d/forest.webp'],
        layouts: { 'ice3d': flatLayout(feet, monsterFeet) }
    };
}
const WIND_ART_MODE = '3d'; // '3d' = Blender 2.5D layers (same style as Earth); anything else = the old flat wind image
// Wind combat art: same 3D layers as the other maps (sky, tilted ground with the items flat on top, forest)
function wind3dArt() {
    // Ice 3D stand points moved up 70px
    const feet = [500, 697], monsterFeet = [[820, 697], [960, 687], [1150, 682], [1350, 682], [1550, 687], [1740, 692]];
    return {
        bg: ['assets/combat/wind3d/sky.webp'],
        base: ['assets/combat/wind3d/base.webp', 'assets/combat/wind3d/base2.webp', 'assets/combat/wind3d/base3.webp'],
        baseDy: [0, 40, 40], // ground sets 2 and 3: how much lower (px) the fighters stand
        fg: ['assets/combat/wind3d/forest.webp'],
        layouts: { 'wind3d': flatLayout(feet, monsterFeet) }
    };
}
const YGG_ART_MODE = '3d'; // '3d' = Blender 2.5D layers (same style as Wind); anything else = the old flat Yggdrasil image
function yggdrasil3dArt() {
    const feet = [500, 650], monsterFeet = [[820, 650], [960, 640], [1150, 635], [1350, 635], [1550, 640], [1740, 645]];
    return {
        bg: ['assets/combat/yggdrasil3d/sky.webp'],
        base: ['assets/combat/yggdrasil3d/base.webp'],
        fg: ['assets/combat/yggdrasil3d/forest.webp'],
        layouts: { 'yggdrasil3d': flatLayout(feet, monsterFeet) }
    };
}
function earth3dArt() {
    // Feet stand on the tilted walkable surface (it runs from about y 690 at the back to 860 at the front edge)
    const feet = [500, 740], monsterFeet = [[820, 740], [960, 730], [1150, 725], [1350, 725], [1550, 730], [1740, 735]];
    return {
        bg: ['assets/combat/earth3d/sky.webp'],
        base: ['assets/combat/earth3d/base.webp', 'assets/combat/earth3d/base2.webp', 'assets/combat/earth3d/base3.webp'],
        baseDy: [0, 0, 0], // ground sets 2 and 3: how much lower (px) the fighters stand
        fg: ['assets/combat/earth3d/forest.webp'],
        layouts: { 'earth3d': flatLayout(feet, monsterFeet) }
    };
}
// Fire combat art: same 3D layers as Earth (sky, tilted ground with the items flat on top, forest)
function fire3dArt() {
    // Same stand points as the Earth 3D stage (the fire ground is drawn in the same place)
    const feet = [500, 690], monsterFeet = [[820, 690], [960, 680], [1150, 675], [1350, 675], [1550, 680], [1740, 685]];
    return {
        bg: ['assets/combat/fire3d/sky.webp'],
        base: ['assets/combat/fire3d/base.webp', 'assets/combat/fire3d/base2.webp', 'assets/combat/fire3d/base3.webp'],
        baseDy: [0, 50, 30], // ground sets 2 and 3: how much lower (px) the fighters stand
        fg: ['assets/combat/fire3d/forest.webp'],
        layouts: { 'fire3d': flatLayout(feet, monsterFeet) }
    };
}
function earthNewArt() {
    // Player stands 100px lower than on the flat Earth art
    const feet = [500, 750], monsterFeet = [[800, 680], [950, 680], [1150, 670], [1350, 670], [1550, 670], [1750, 650]];
    return {
        bg: ['assets/combat/earth1/e1bg.webp'],
        base: ['assets/combat/earth1/e1base.webp'],
        fg: ['assets/combat/earth1/e1mg.webp'],
        layouts: { 'e1base': flatLayout(feet, monsterFeet) }
    };
}
const EARTH_BOSS_FG = 'assets/combat/earth3d/mgnew3_v2_q90.webp';
// Warded Tower art: one background and base for the whole tower, and a midground for each band of floors
const TOWER_ART = { bg: 'assets/combat/castle/bg_q90.webp', base: 'assets/combat/castle/baselayer_q90.webp' };
// Warded Tower: the hero, friends and all six monsters stand on the 6th monster's ground line
const TOWER_GROUND_Y = LINEUP_DEFAULT_POS[5][1] + 100; // card top + the card's 100px sprite box = feet
function towerLayout() {
    return flatLayout([515.5, TOWER_GROUND_Y], LINEUP_DEFAULT_POS.map(([left]) => [left + 100, TOWER_GROUND_Y]));
}
function towerFgForFloor(f) {
    if (f <= 6) return 'assets/combat/castle/mg1_q90.webp';
    if (f <= 15) return 'assets/combat/castle/mg2_q90.webp';
    return 'assets/combat/castle/mg3_q90.webp';
}
// Campaign ground sets: the map level picks the path's base layer. Lv 1 -> set 1, Lv 10 -> set 2, Lv 20 -> set 3,
// Lv 30 -> set 1 again, and so on. Other modes (events, daily, endless) use set 1.
function combatBaseSetIndex() {
    if (typeof currentMode === 'undefined' || currentMode !== 'campaign') return 0;
    const lv = (typeof activeMap !== 'undefined' && activeMap && activeMap.levelReq) || 1;
    return Math.floor(lv / 10) % 3;
}
// The same layout with every stand point moved down by dy px
function shiftLayout(l, dy) {
    if (!dy) return l;
    return {
        player: { ...l.player, y: l.player.y + dy, top: l.player.top + dy },
        hud: { ...l.hud, top: l.hud.top + dy },
        monsters: l.monsters.map(([x, y]) => [x, y + dy])
    };
}
const COMBAT_ART = {
    earth: EARTH_ART_MODE === '3d' ? earth3dArt() : EARTH_ART_MODE === 'e1' ? earthNewArt() : flatArt('earth', [500, 650], [[800, 680], [950, 680], [1150, 670], [1350, 670], [1550, 670], [1750, 650]]),
    fire: FIRE_ART_MODE === '3d' ? fire3dArt() : flatArt('fire', [500, 650], [[800, 650], [950, 650], [1150, 670], [1350, 670], [1550, 620], [1700, 620]]),
    wind: WIND_ART_MODE === '3d' ? wind3dArt() : flatArt('wind', [500, 625], [[800, 620], [950, 630], [1150, 620], [1350, 630], [1550, 620], [1700, 615]]),
    water: ICE_ART_MODE === '3d' ? ice3dArt() : flatArt('ice', [480, 670], [[800, 660], [950, 650], [1150, 660], [1350, 620], [1550, 630], [1700, 650]]),
    final: YGG_ART_MODE === '3d' ? yggdrasil3dArt() : flatArt('yggdrasil', [460, 600], [[800, 598], [950, 598], [1150, 592], [1350, 580], [1550, 580], [1700, 570]])
};
// Each stage picks a new background, base layer and foreground.
// New images are loaded and decoded first, then all of them swap in the same step (no fade).
let earthLayerToken = 0;
function preloadCombatImage(src) {
    const img = new Image();
    img.src = src;
    return img.decode ? img.decode().catch(() => {}) : new Promise(resolve => { img.onload = resolve; img.onerror = resolve; });
}
// Move the monster cards already on screen to the current layout (no waiting for the next redraw)
function applyCombatEarthPositions() {
    // Shadow: the character's right foot (71.5,188 in the 95x193 art) sits on the shadow's dark spot (78,29 in the 102x41 shadow).
    const shadow = document.getElementById('combat-player-shadow');
    if (shadow) {
        shadow.style.left = (combatHeroFeet().x - COMBAT_PLAYER_FOOT.x - 54.5) + 'px';
        shadow.style.top = (combatHeroFeet().y - COMBAT_PLAYER_FOOT.y - 34 - combatShadowLift) + 'px';
    }
    document.querySelectorAll('#monsters-lineup-container > div').forEach(card => {
        const pos = Number(card.dataset.pos);
        const p = (combatEarthMonsterPos && combatEarthMonsterPos[pos]) || (card.dataset.slot === '' ? null : LINEUP_DEFAULT_POS[pos]);
        card.style.left = p ? p[0] + 'px' : '';
        card.style.top = p ? p[1] + 'px' : '';
    });
}
// Fire embers: small glowing sparks rise across the fire map at random moments
function spawnFireSpark() {
    const host = document.getElementById('fire-sparks');
    if (!host || host.style.display === 'none') return;
    const s = document.createElement('div');
    s.className = 'fire-spark';
    const dur = 2.5 + Math.random() * 2.5;
    const size = 2 + Math.random() * 3;
    s.style.width = s.style.height = size + 'px';
    s.style.left = (100 + Math.random() * 1700) + 'px';
    s.style.top = (420 + Math.random() * 480) + 'px';
    s.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
    s.style.setProperty('--dy', (-(120 + Math.random() * 220)) + 'px');
    s.style.animationDuration = dur + 's';
    host.appendChild(s);
    setTimeout(() => s.remove(), dur * 1000 + 100);
}
let fireSparkTimer = null;
function scheduleFireSparks() {
    clearTimeout(fireSparkTimer);
    fireSparkTimer = setTimeout(() => {
        spawnFireSpark();
        if (Math.random() < 0.3) spawnFireSpark(); // sometimes two at once
        scheduleFireSparks();
    }, 500 + Math.random() * 3000); // random gap between 0.5 and 3.5 s
}
scheduleFireSparks();
// Ice snow: small flakes drift down now and then (the spawner only adds them while this host is visible)
function spawnSnowFlake() {
    const host = document.getElementById('snow-flakes');
    if (!host || host.style.display === 'none') return;
    const s = document.createElement('div');
    s.className = 'snow-flake';
    const dur = 4 + Math.random() * 4;
    const size = 2 + Math.random() * 4;
    s.style.width = s.style.height = size + 'px';
    s.style.left = (Math.random() * 1900) + 'px';
    s.style.top = (-20 - Math.random() * 60) + 'px';
    s.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
    s.style.setProperty('--dy', (900 + Math.random() * 200) + 'px');
    s.style.animationDuration = dur + 's';
    host.appendChild(s);
    setTimeout(() => s.remove(), dur * 1000 + 100);
}
let snowTimer = null;
function scheduleSnow() {
    clearTimeout(snowTimer);
    snowTimer = setTimeout(() => {
        spawnSnowFlake();
        if (Math.random() < 0.4) spawnSnowFlake();
        scheduleSnow();
    }, 300 + Math.random() * 2200); // random gap between 0.3 and 2.5 s
}
scheduleSnow();
// Wind gusts: light streaks blow across the wind map at random moments (spawner only adds them while the host is visible)
function spawnWindGust() {
    const host = document.getElementById('wind-gusts');
    if (!host || host.style.display === 'none') return;
    const s = document.createElement('div');
    s.className = 'wind-streak';
    const dur = 1.2 + Math.random() * 1.0;
    const len = 80 + Math.random() * 160;
    s.style.width = len + 'px';
    s.style.left = (-len - 40) + 'px';
    s.style.top = (250 + Math.random() * 650) + 'px';
    s.style.setProperty('--dx', (2100 + len) + 'px');
    s.style.setProperty('--dy', (Math.random() * 60 - 30) + 'px');
    s.style.animationDuration = dur + 's';
    host.appendChild(s);
    setTimeout(() => s.remove(), dur * 1000 + 100);
}
let windTimer = null;
function scheduleWindGusts() {
    clearTimeout(windTimer);
    windTimer = setTimeout(() => {
        spawnWindGust();
        if (Math.random() < 0.35) spawnWindGust(); // sometimes a second gust follows
        scheduleWindGusts();
    }, 1000 + Math.random() * 3000); // random gap between 1 and 4 s
}
scheduleWindGusts();
// Yggdrasil spirit lights: soft teal motes rise and pulse at random moments (spawner only adds them while the host is visible)
function spawnSpiritMote() {
    const host = document.getElementById('spirit-motes');
    if (!host || host.style.display === 'none') return;
    const s = document.createElement('div');
    s.className = 'spirit-mote';
    const dur = 4 + Math.random() * 3;
    const size = 4 + Math.random() * 5;
    s.style.width = s.style.height = size + 'px';
    s.style.left = (150 + Math.random() * 1650) + 'px';
    s.style.top = (480 + Math.random() * 420) + 'px';
    s.style.setProperty('--dx', (Math.random() * 100 - 50) + 'px');
    s.style.setProperty('--dy', (-(160 + Math.random() * 260)) + 'px');
    s.style.animationDuration = dur + 's';
    host.appendChild(s);
    setTimeout(() => s.remove(), dur * 1000 + 100);
}
let spiritTimer = null;
function scheduleSpiritMotes() {
    clearTimeout(spiritTimer);
    spiritTimer = setTimeout(() => {
        spawnSpiritMote();
        if (Math.random() < 0.3) spawnSpiritMote();
        scheduleSpiritMotes();
    }, 700 + Math.random() * 2800); // random gap between 0.7 and 3.5 s
}
scheduleSpiritMotes();
// Fades only the midground (foreground) layer's brightness, keeping its blur: from -> to (1 = normal, 0 = black)
function earthMgFade(el, blur, from, to, ms) {
    return new Promise(resolve => {
        const t0 = performance.now();
        const step = now => {
            const k = Math.min(1, (now - t0) / ms);
            const b = (from + (to - from) * k).toFixed(3);
            el.style.filter = [blur, `brightness(${b})`].filter(Boolean).join(' ');
            if (k < 1) requestAnimationFrame(step); else resolve();
        };
        requestAnimationFrame(step);
    });
}
// First time on a map: a black cover hides the loading, then fades out once the battle art is in place
function firstVisitToCombatMap() {
    const key = 'ragnatale_seen_map_' + (window.combatMapKey || 'other');
    try {
        if (localStorage.getItem(key)) return false;
        localStorage.setItem(key, '1');
        return true;
    } catch (e) { return false; }
}
let mapCoverTimer = null;
function showMapCover() {
    let cover = document.getElementById('map-cover');
    if (!cover) {
        cover = document.createElement('div');
        cover.id = 'map-cover';
        document.body.appendChild(cover);
    }
    cover.classList.add('show');
    clearTimeout(mapCoverTimer);
    mapCoverTimer = setTimeout(hideMapCover, 5000); // never stuck black if the art never reports ready
}
function hideMapCover() {
    clearTimeout(mapCoverTimer);
    document.getElementById('map-cover')?.classList.remove('show');
}
function finishCombatArtLoad() {
    document.getElementById('view-combat')?.classList.remove('art-loading');
    hideMapCover();
}
async function changeEarthLayers() {
    const bg = document.getElementById('earth-bg'), base = document.getElementById('earth-base'), fg = document.getElementById('earth-fg');
    if (!bg || !base || !fg) { finishCombatArtLoad(); return; }
    const token = ++earthLayerToken;
    const hud = document.getElementById('combat-hp-under');
    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    const artKey = (typeof currentPath !== 'undefined' && COMBAT_ART[currentPath]) ? currentPath : 'earth';
    const art = COMBAT_ART[artKey];
    const fgList = Array.isArray(art.fg) ? art.fg : [art.fg]; // a null entry means no foreground
    // Earth map boss stages use their own midground (mgnew3) as the foreground; mini boss stages use the normal midgrounds
    const towerArt = currentMode === 'tower';
    const bossFg = !towerArt && artKey === 'earth' && isBossStage();
    const nextBg = towerArt ? TOWER_ART.bg : pick(art.bg);
    const baseSet = art.baseDy ? combatBaseSetIndex() % art.base.length : -1;
    const nextBase = towerArt ? TOWER_ART.base : baseSet >= 0 ? art.base[baseSet] : pick(art.base);
    const nextFg = towerArt ? towerFgForFloor(currentStage) : (pick(bossFg ? [EARTH_BOSS_FG] : fgList) || null);
    await Promise.all([nextBg, nextBase, nextFg].filter(Boolean).map(preloadCombatImage));
    if (token !== earthLayerToken) return; // a newer stage has started
    // Transitions into and out of a mini boss or boss midground go through black
    const enteringBoss = bossFg && fg.dataset.bossMg !== '1';
    const leavingBoss = fg.dataset.bossMg === '1' && !bossFg;
    // Entering: the stage before the mini boss or boss fades its midground out to black first
    if (enteringBoss) {
        await earthMgFade(fg, fg.dataset.blur || '', 1, 0, 500);
        if (token !== earthLayerToken) return;
    }
    // Leaving a boss midground: it fades to black first (the other layers swap as before)
    if (leavingBoss) {
        await earthMgFade(fg, fg.dataset.blur || '', 1, 0, 500);
        if (token !== earthLayerToken) return;
    }
    bg.src = nextBg;
    base.src = nextBase;
    // No foreground: keep a valid 1x1 transparent image (an empty src fires an error) and hide it
    fg.src = nextFg || 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    fg.style.display = nextFg ? '' : 'none';
    // New Earth art: the front trees sit between the far mountains and the ground, and the far mountains get a live blur
    const is3d = nextBase.includes('/earth3d/') || nextBase.includes('/fire3d/') || nextBase.includes('/ice3d/') || nextBase.includes('/wind3d/') || nextBase.includes('/yggdrasil3d/');
    const isNewEarth = is3d || nextBase.includes('/earth1/');
    // Castle Tower: the base (pillars and arches) sits above its opaque midground
    base.style.zIndex = isNewEarth || towerArt ? '2' : '';
    fg.style.zIndex = isNewEarth || towerArt ? '1' : '';
    bg.style.filter = is3d ? 'blur(2.5px)' : isNewEarth ? 'blur(3px)' : '';
    const fgBlur = is3d ? 'blur(1px)' : '';
    fg.dataset.blur = fgBlur;
    fg.dataset.bossMg = bossFg ? '1' : '0';
    // Boss midground fades in from black; the other midgrounds keep their plain filter
    fg.style.filter = bossFg ? [fgBlur, 'brightness(0)'].filter(Boolean).join(' ') : fgBlur;
    if (bossFg) earthMgFade(fg, fgBlur, 0, 1, 1200);
    // Leaving: the stage after the mini boss or boss fades its midground in from black
    if (leavingBoss) earthMgFade(fg, fgBlur, 0, 1, 1200);
    // Sunlight only on the forest (Earth) map: the glow and both shaft layers
    const isForest = nextBase.includes('/earth3d/');
    const light = document.getElementById('earth-light');
    if (light) light.style.display = isForest ? '' : 'none';
    ['sun-shafts', 'sun-shafts-front'].forEach(id => { const s = document.getElementById(id); if (s) s.style.display = isForest ? '' : 'none'; });
    // Fire map: embers drift up now and then (the spawner only adds them while this host is visible)
    const sparks = document.getElementById('fire-sparks');
    if (sparks) { sparks.style.display = nextBase.includes('/fire3d/') ? '' : 'none'; if (sparks.style.display === 'none') sparks.innerHTML = ''; }
    // Ice map: snow falls now and then
    const snow = document.getElementById('snow-flakes');
    if (snow) { snow.style.display = nextBase.includes('/ice3d/') ? '' : 'none'; if (snow.style.display === 'none') snow.innerHTML = ''; }
    // Wind map: gusts blow across now and then
    const gusts = document.getElementById('wind-gusts');
    if (gusts) { gusts.style.display = nextBase.includes('/wind3d/') ? '' : 'none'; if (gusts.style.display === 'none') gusts.innerHTML = ''; }
    // Yggdrasil map: spirit lights drift up now and then
    const motes = document.getElementById('spirit-motes');
    if (motes) { motes.style.display = nextBase.includes('/yggdrasil3d/') ? '' : 'none'; if (motes.style.display === 'none') motes.innerHTML = ''; }
    // 3D art is rendered 128x72px larger than the screen, so the far layers have room to drift
    [bg, base, fg].forEach(el => {
        el.style.left = is3d ? '-64px' : '0px';
        el.style.top = is3d ? '-36px' : '0px';
        el.style.width = (earthStageInnerWidth() + (is3d ? 128 : 0)) + 'px';
        el.style.height = is3d ? '1152px' : '1080px';
    });
    // Parallax: the ground (with the fighters on it) stays still; the forest and sky drift against it, the sky more
    bg.classList.toggle('earth3d-far', is3d);
    fg.classList.toggle('earth3d-mid', is3d);
    if (is3d) [bg, fg].forEach(el => { el.classList.remove('earth3d-pan'); void el.offsetWidth; el.classList.add('earth3d-pan'); });
    else [bg, fg].forEach(el => el.classList.remove('earth3d-pan'));
    const layoutKey = Object.keys(art.layouts).find(k => nextBase.includes(k) || nextBg.includes(k));
    const layout = towerArt ? towerLayout() : (layoutKey ? shiftLayout(art.layouts[layoutKey], baseSet > 0 ? art.baseDy[baseSet] : 0) : null);
    combatPlayerAnchor = layout ? layout.player : { x: 515.5, y: 871, left: 464, top: 657 };
    combatShadowLift = /(windbase|icebase|firebase)/.test(nextBase) ? 50 : 0;
    combatEarthMonsterPos = layout ? layout.monsters : null;
    if (hud) {
        const h = layout && layout.hud ? layout.hud : { left: 413, top: 896 };
        hud.style.left = h.left + 'px';
        hud.style.top = h.top + 'px';
    }
    applyCombatEarthPositions();
    finishCombatArtLoad(); // first layers are in place
}

// Town and character page heroes: the base frame, with its feet where the base body's feet were before
const HERO_PAGE_ORIGIN = { 'town-hero': { left: 0, top: 0 }, 'char-hero': { left: 350, top: 527 } };
const HERO_PAGE_FEET = { x: 71.5, y: 189 };
const HERO_PAGE_SCALE = 0.5; // main and character page heroes are half the battle size
// Tent (clear screen) player: the standing base (idle breathing in index.html), with a hand-stretch animation now and then
const TENT_HERO = { w: 353, h: 545, fx: 176, fy: 545 }; // 500 x 772 frames: 20% bigger than before, feet stay in place
const TENT_HERO_BASE = 'assets/pages/character/tent/hero_standing_q85.webp';
const TENT_HAND_FRAMES = Array.from({ length: 10 }, (_, i) => `assets/pages/character/tent/hand_${String(i + 1).padStart(2, '0')}_q85.webp`);
let tentHeroSrc = TENT_HERO_BASE;
let tentHandTimer = null, tentHandFrameTimer = null;
function tentHeroSet(src) {
    tentHeroSrc = src;
    const el = document.getElementById('char-hero');
    if (el && el.getAttribute('src') !== src) el.src = src;
}
// One run of the hand-stretch sheet, then back to the base
function tentHandPlay() {
    if (tentHandFrameTimer) return;
    let i = 0;
    tentHandFrameTimer = setInterval(() => {
        if (i < TENT_HAND_FRAMES.length) { tentHeroSet(TENT_HAND_FRAMES[i++]); return; }
        clearInterval(tentHandFrameTimer); tentHandFrameTimer = null;
        tentHeroSet(TENT_HERO_BASE);
    }, 140);
}
// Runs the hand animation every few seconds, only while the tent (clear screen) is on screen
function syncTentHand() {
    const view = document.getElementById('view-character');
    const on = !!view && !view.classList.contains('hidden') && isCharClear();
    // Hand animation removed: the tent player stays on the base idle picture.
    if (!on) {
        if (tentHandTimer) { clearInterval(tentHandTimer); tentHandTimer = null; }
        if (tentHandFrameTimer) { clearInterval(tentHandFrameTimer); tentHandFrameTimer = null; }
        tentHeroSrc = TENT_HERO_BASE;
    }
}
const SHADOW_BASE = { 'town-shadow': { left: 879, top: 770 }, 'char-shadow': { left: 339, top: 684 } };
// Floating pages (mail, settings): the main page stays on screen behind them, blurred (see float-page in index.html)
function showFloatPage(viewId) {
    document.getElementById('view-town')?.classList.remove('hidden');
    document.getElementById('view-town')?.classList.add('friend-under');
    document.getElementById(viewId)?.classList.add('float-page');
    document.getElementById(viewId)?.classList.remove('hidden');
}
// Each page's usage is counted for the developer dashboard (feature names must match supabase/feature_usage.sql)
const FEATURE_BY_VIEW = { town: 'town', shop: 'shop', blacksmith: 'blacksmith', market: 'market', diamond: 'diamond', vip: 'vip', events: 'events', friend: 'friend', quests: 'mail', setting: 'setting', skills: 'skills', character: 'tent', expeditions: 'expedition', inventory: 'inventory' };
// Keep the phone screen on while battling: Screen Wake Lock, re-requested when the page comes back
let screenWakeLock = null;
let wantScreenAwake = false;
async function setScreenAwake(on) {
    wantScreenAwake = on;
    try {
        if (!('wakeLock' in navigator)) return;
        if (on && !screenWakeLock) {
            screenWakeLock = await navigator.wakeLock.request('screen');
            screenWakeLock.addEventListener('release', () => { screenWakeLock = null; });
        } else if (!on && screenWakeLock) {
            const lock = screenWakeLock;
            screenWakeLock = null;
            await lock.release();
        }
    } catch (e) { /* not granted or not supported: the game still plays */ }
}
document.addEventListener('visibilitychange', () => {
    if (wantScreenAwake && document.visibilityState === 'visible') setScreenAwake(true);
});

function switchView(viewName) {
    if (typeof guideWalkClear === 'function') guideWalkClear(); // leaving a page ends the guide walkthrough
    if (typeof trackFeature === 'function' && FEATURE_BY_VIEW[viewName]) trackFeature(FEATURE_BY_VIEW[viewName]);
    if (viewName !== 'character' && typeof closePuzzlePanel === 'function') closePuzzlePanel(); // leaving the tent closes the puzzle
    if (viewName !== 'combat') restoreAfterCombat();
    closePetPanel(); // leaving any page closes the pet menu and pet detail
    syncHeroSprites(); // town and character hero art follow the current gear on every page change
    // The Diamond Cash Shop is a tab on the Shop page now
    if (viewName === 'diamond') viewName = 'vip'; // the Diamond cash shop is the VIP page
    let views = ['view-town', 'view-expeditions', 'view-events', 'view-skills', 'view-library', 'view-setting', 'view-character', 'view-shop', 'view-blacksmith', 'view-diamond', 'view-quests', 'view-combat', 'view-friend', 'view-market', 'view-vip', 'view-tower'];
    document.getElementById('view-town')?.classList.remove('friend-under');
    views.forEach(id => {
        let el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
    // Back from a battle: redraw the pages updateUI skipped while it was on screen
    if (viewName !== 'combat' && uiBattleStale) { uiBattleStale = false; updateUI(); }
    // Music: town theme everywhere except combat (combat sets its own track when a stage starts)
    if (viewName !== 'combat') setMusicTrack(viewName === 'character' ? 'tent' : 'town'); // tent has its own music
    // Refresh badges on every screen change, so the character page shows current point alerts
    if (typeof updateTownAlerts === 'function') updateTownAlerts();
    // Header (gold/diamond) only on non-town screens; town shows the full info panel.
    document.getElementById('app-header')?.classList.toggle('hidden', ['town', 'expeditions', 'events', 'diamond', 'quests', 'setting', 'shop', 'blacksmith', 'character', 'skills', 'combat', 'friend', 'market', 'vip', 'tower'].includes(viewName));
    if (viewName === 'expeditions' && window.closeCampaignPanel) window.closeCampaignPanel();
    // Transparent html/body background on art screens (see .art-mode in index.html)
    const artViews = ['expeditions', 'events', 'diamond', 'quests', 'setting', 'shop', 'blacksmith', 'character', 'skills', 'combat', 'friend', 'market', 'vip', 'tower'];
    document.documentElement.classList.toggle('art-mode', artViews.includes(viewName));
    document.body.classList.toggle('art-mode', artViews.includes(viewName));
    document.documentElement.classList.toggle('page-scroll', viewName === 'library'); // the library is the one page that scrolls as a whole (js/touch-lock.js)

    if (viewName === 'town') document.getElementById('view-town')?.classList.remove('hidden');
    if (viewName === 'expeditions') {
        document.getElementById('view-expeditions')?.classList.remove('hidden');
        renderMapGateUI();
    }
    if (viewName === 'character') {
        // The character page from the menu always opens on the inventory: stats closed, tent off.
        // (The tent opens from the hero on the main page, via openTentPage, after this.)
        const cv = document.getElementById('view-character');
        cv?.classList.remove('hidden');
        toggleCharStats(false);
        if (cv) cv.classList.remove('screen-clear', 'ui-off');
        updateTentTopLabels();
    }
    if (viewName === 'friend') {
        // Friends is a floating window over the main page: the main page stays on screen behind it
        document.getElementById('view-town')?.classList.remove('hidden');
        document.getElementById('view-town')?.classList.add('friend-under');
        document.getElementById('view-friend')?.classList.add('friend-float');
        document.getElementById('view-friend')?.classList.remove('hidden');
        openFriendPage();
    }
    if (viewName === 'skills') {
        document.getElementById('view-skills')?.classList.remove('hidden');
        renderSkillPage();
        skillFocusHub();
    }
    if (viewName === 'setting') { showFloatPage('view-setting'); refreshAudioUI(); } // settings is a floating window over the main page
    if (viewName === 'vip') {
        showFloatPage('view-vip'); // VIP shop is a floating window over the main page
        renderVipShop();
    }
    if (viewName === 'tower') {
        document.getElementById('view-tower')?.classList.remove('hidden');
        if (typeof renderTowerPage === 'function') renderTowerPage();
    }
    if (viewName === 'market') {
        showFloatPage('view-market'); // market is a floating window over the main page
        marketOpen();
    }
    if (viewName === 'library') {
        document.getElementById('view-library')?.classList.remove('hidden');
        renderLibraryView();
    }
    if (viewName === 'events') {
        populateBossGauntletPick();
        // Events is a floating window over the main page: the main page stays on screen behind it
        document.getElementById('view-town')?.classList.remove('hidden');
        document.getElementById('view-town')?.classList.add('friend-under');
        document.getElementById('view-events')?.classList.add('events-float');
        document.getElementById('view-events')?.classList.remove('hidden');
        renderEventsView();
        switchEventsTab(currentEventsTab);
    }
    if (viewName === 'shop') {
        showFloatPage('view-shop'); // shop is a floating window over the main page
        switchShopTab(currentShopTab);
    }
    if (viewName === 'blacksmith') {
        showFloatPage('view-blacksmith'); // blacksmith is a floating window over the main page
        renderRefiningUI();
    }
    if (viewName === 'quests') {
        showFloatPage('view-quests'); // mail is a floating window over the main page
        renderMailBox();
        syncServerMail(); // friend gifts that arrived while playing
    }
    setScreenAwake(viewName === 'combat');
    if (viewName === 'combat') {
        const combatView = document.getElementById('view-combat');
        if (combatView) { combatView.classList.remove('hidden'); combatView.classList.add('art-loading'); }
        if (firstVisitToCombatMap()) showMapCover();
        changeEarthLayers();
    }

    updateUI();
    saveGame();
}

function getMapPrereqTitle(mapKey) {
    const prereq = getPrereqMapKey(mapKey);
    return prereq ? GAME_DATA.maps[prereq].title : '';
}

let campaignPathChoice = 'fire';

function renderMapGateUI() {
    updateFinalMapButton();
    if (window.updateExpoNodes) window.updateExpoNodes();
    const selectEl = document.getElementById('campaign-map-select');
    const listEl = document.getElementById('campaign-map-list');
    const pathEl = document.getElementById('campaign-path-list');
    if (!selectEl) return;
    if (typeof GAME_DATA === 'undefined' || !GAME_DATA.paths) {
        if (listEl) listEl.innerHTML = '<span class="col-span-2 text-xs text-red-400">Map data not loaded. Check that monsters.js and maps.js are included in index.html.</span>';
        return;
    }

    const prev = selectEl.value || '';
    let [pk, mk] = prev.split(':');
    if (!GAME_DATA.paths[pk]) pk = campaignPathChoice;
    campaignPathChoice = pk;
    const order = getMapOrder();

    if (pathEl) {
        pathEl.innerHTML = Object.keys(GAME_DATA.paths).map(k => {
            const p = GAME_DATA.paths[k];
            const on = k === pk;
            return `<button onclick="selectCampaignPath('${k}')" class="p-2 rounded-xl border text-xs font-bold transition cursor-pointer ${on ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-amber-400'}">${p.icon} ${localGameName(p.name)}</button>`;
        }).join('');
    }

    selectEl.innerHTML = order.map(m => `<option value="${pk}:${m}">${localGameName(GAME_DATA.paths[pk].maps[m].title)}</option>`).join('');
    const unlockedKeys = order.filter(m => isMapUnlocked(`${pk}:${m}`));
    const current = (mk && isMapUnlocked(`${pk}:${mk}`)) ? mk : unlockedKeys[unlockedKeys.length - 1];
    selectEl.value = `${pk}:${current}`;

    const pathIconEl = document.getElementById('campaign-path-icon');
    // Sweep (replaces the element icon): a map cleared 3 times can be finished at once for 1 stamina
    if (pathIconEl) {
        const sel = `${pk}:${current}`;
        const ready = typeof campaignSweepReady === 'function' && campaignSweepReady(sel);
        const n = typeof campaignClearCount === 'function' ? Math.min(CAMPAIGN_SWEEP_CLEARS, campaignClearCount(sel)) : 0;
        pathIconEl.style.width = 'auto';
        pathIconEl.innerHTML = `<button class="camp-sweep" ${ready ? '' : 'disabled'} onclick="sweepCampaign('${sel}')" title="${ready ? 'Sweep: uses 1 stamina' : `Clear ${CAMPAIGN_SWEEP_CLEARS} times to sweep (${n}/${CAMPAIGN_SWEEP_CLEARS})`}"><img class="sw-normal" src="assets/cha/button/sweepbutton_q85.webp" alt="Sweep"><img class="sw-press" src="assets/cha/button/sweepbuttonpress_q85.webp" alt=""></button>`;
    }

    if (!listEl) return;
    listEl.innerHTML = order.map(m => {
        const key = `${pk}:${m}`;
        const unlocked = isMapUnlocked(key);
        const cleared = !!(player.clearedMaps && player.clearedMaps[key]);
        const selected = m === current;
        let cls, sub, diamond = false;
        if (!unlocked) {
            cls = 'bg-slate-900/50 border-slate-800 text-slate-600 opacity-60 cursor-not-allowed';
            sub = '';
            diamond = true;
        } else if (selected) {
            cls = 'bg-amber-500/20 border-amber-400 text-amber-300 cursor-pointer';
            sub = cleared ? '✔ ' + tr('exp.cleared') + ' · ' + tr('exp.selected') : tr('exp.selected');
        } else {
            cls = 'bg-slate-950 border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer';
            sub = cleared ? '✔ ' + tr('exp.cleared') : tr('exp.available');
        }
        const bg = '';
        return `<button ${unlocked ? '' : 'disabled'} onclick="selectCampaignMap('${key}')" class="relative overflow-hidden p-3 pl-12 rounded-xl border text-left text-xs transition ${cls}">
            ${unlocked ? '' : '<span class="absolute left-2 top-2 text-base leading-none pointer-events-none">🔒</span>'}
            ${bg}<span class="relative block font-bold">${localGameName(GAME_DATA.paths[pk].maps[m].title)}${unlocked ? (() => { const c = Math.min(CAMPAIGN_SWEEP_CLEARS, cleared ? Math.max(1, (player.clearCounts && player.clearCounts[key]) || 0) : 0); return `<span class="camp-clears${c >= CAMPAIGN_SWEEP_CLEARS ? ' camp-clears-done' : ''}" title="Clears toward Sweep">${c >= CAMPAIGN_SWEEP_CLEARS ? '&#10004;&#xFE0E;' : `${c}/${CAMPAIGN_SWEEP_CLEARS}`}</span>`; })() : ''}</span>
            ${sub ? `<span class="relative block text-[10px] mt-0.5">${sub}</span>` : ''}
        </button>`;
    }).join('');
}

function selectCampaignPath(pathKey) {
    campaignPathChoice = pathKey;
    const selectEl = document.getElementById('campaign-map-select');
    if (selectEl) selectEl.value = `${pathKey}:map1`;
    renderMapGateUI();
}

function selectCampaignMap(key) {
    if (!isMapUnlocked(key)) return;
    const selectEl = document.getElementById('campaign-map-select');
    if (selectEl) selectEl.value = key;
    renderMapGateUI();
}

function selectCampaignMap(key) {
    if (!isMapUnlocked(key)) return;
    const selectEl = document.getElementById('campaign-map-select');
    if (selectEl) selectEl.value = key;
    renderMapGateUI();
}

function slotLabel(slot) {
    const f = INVENTORY_FILTERS.find(x => x.key === slot);
    return f ? f.label : (slot || 'Gear');
}

function updateFinalMapButton() {
    const b = document.getElementById('final-map-btn');
    if (!b) return;
    const ok = isFinalMapUnlocked();
    b.disabled = !ok;
    b.innerText = ok ? 'Void Colossus' : '🔒 Void Colossus';
    b.className = ok
        ? 'py-3 bg-rose-600 hover:bg-rose-500 text-slate-100 font-bold rounded-xl text-xs transition cursor-pointer shadow'
        : 'py-3 bg-slate-800 text-slate-500 font-bold rounded-xl text-xs border border-slate-700 cursor-not-allowed';
}

// ---- Armory shop filters (gear type, level, sort) ----
let armoryFilter = { slot: 'all', level: 'all', sort: 'level-asc' };
function setArmoryFilter(key, val) {
    armoryFilter[key] = val;
    renderShop();
}
function renderArmoryFilterBar(slots, levels) {
    const bar = document.getElementById('armory-filter-bar');
    if (!bar) return;
    const sel = 'px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-amber-400';
    const sorts = [['level-asc', 'Level ↑'], ['level-desc', 'Level ↓'], ['price-asc', 'Price ↑'], ['price-desc', 'Price ↓']];
    bar.innerHTML = `
        <select class="${sel}" onchange="setArmoryFilter('slot', this.value)">
            <option value="all">All gear types</option>
            ${slots.map(s => `<option value="${s}" ${armoryFilter.slot === s ? 'selected' : ''}>${slotLabel(s)}</option>`).join('')}
        </select>
        <select class="${sel}" onchange="setArmoryFilter('level', this.value)">
            <option value="all">All levels</option>
            ${levels.map(l => `<option value="${l}" ${armoryFilter.level === String(l) ? 'selected' : ''}>Lv ${l}</option>`).join('')}
        </select>
        <select class="${sel}" onchange="setArmoryFilter('sort', this.value)">
            ${sorts.map(([v, t]) => `<option value="${v}" ${armoryFilter.sort === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select>`;
}

// ---------- DAILY FREE REWARDS (refresh every day) ----------
const DAILY_FREE_ITEMS = {
    gold: { name: "Free 3000 Gold", desc: "Daily free gift. Refreshes every day.", reward: { gold: 3000 } },
    diamond: { name: "Free 10 Diamond", desc: "Daily free gift. Refreshes every day.", reward: { diamonds: 10 } }
};

function todayKey() {
    return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
}

function isDailyFreeClaimed(key) {
    return !!(player.dailyFree && player.dailyFree[key] === todayKey());
}

function claimDailyFree(key) {
    const item = DAILY_FREE_ITEMS[key];
    if (!item || isDailyFreeClaimed(key)) return;
    if (!player.dailyFree) player.dailyFree = {};
    player.dailyFree[key] = todayKey();
    if (item.reward.gold) player.gold += item.reward.gold;
    if (item.reward.diamonds) player.diamonds += item.reward.diamonds;
    logMessage(`[Free] Received ${item.name}!`, 'levelup');
    // Floating green text, like a shop purchase: "+20 Diamonds" or "+3,000 Gold"
    floatSuccessAt(item.reward.diamonds ? `+${item.reward.diamonds.toLocaleString()} Diamonds` : `+${(item.reward.gold || 0).toLocaleString()} Gold`);
    updateUI();
    renderShop();
    renderDiamondShop();
    saveGame();
}

// Free 20 Diamond: the whole card is the claim (click it); red alert while unclaimed; "Claimed" in green after
function freeDiamondCardHTML() {
    const claimed = isDailyFreeClaimed('diamond');
    const alert = claimed ? '' : '<img id="alert-free-diamond" src="assets/page01/alert_q85.webp" alt="" style="position:absolute; right:-8px; top:-8px; width:30px; height:30px; pointer-events:none;">';
    const overlay = claimed ? '<span style="position:absolute; left:50%; bottom:14px; transform:translateX(-50%); color:#4ade80; font-weight:bold; font-size:16px; background:rgba(0,0,0,.6); padding:4px 14px; border-radius:8px; white-space:nowrap;">Claimed</span>' : '';
    const click = claimed ? '' : ` onclick="watchDiamondAd()" title="Watch an ad to claim 10 diamonds"`;
    const cursor = claimed ? '' : 'cursor:pointer; ';
    return `<div id="free-diamond-card" class="vip-pack"${click} style="${cursor}position:relative; margin-right:12px;"><img src="assets/diamond/free/free_diamond_ad_q85.webp" alt="Free 10 Diamond - Watch Ad" style="height:540px; width:auto; display:block; border-radius:14px;">${overlay}${alert}</div>`;
}
// Watch a rewarded ad (js/rewarded-ad.js) for the free diamonds, then the claim
const DIAMOND_AD_SECONDS = 5;
let diamondAdTimer = null;
function watchDiamondAd() {
    if (diamondAdTimer || isDailyFreeClaimed('diamond')) return;
    diamondAdTimer = playRewardedAd('free-diamond', DIAMOND_AD_SECONDS, (left) => {
        const card = document.getElementById('free-diamond-card');
        if (!card) return;
        let o = document.getElementById('free-diamond-ad-timer');
        if (!o) {
            o = document.createElement('span');
            o.id = 'free-diamond-ad-timer';
            o.style.cssText = 'position:absolute; left:50%; bottom:14px; transform:translateX(-50%); color:#fde68a; font-weight:bold; font-size:16px; background:rgba(0,0,0,.6); padding:4px 14px; border-radius:8px; white-space:nowrap;';
            card.appendChild(o);
        }
        o.textContent = `Watching ad… ${left}s`;
    }, () => {
        diamondAdTimer = null;
        claimDailyFree('diamond'); // grants the 10 diamonds and re-renders the card as Claimed
    }, () => {
        diamondAdTimer = null; // no ad (Android app): the card can be tapped again
        const o = document.getElementById('free-diamond-ad-timer');
        if (o) o.remove();
    });
}
function dailyFreeCardHTML(key) {
    if (key === 'diamond') return freeDiamondCardHTML();
    const item = DAILY_FREE_ITEMS[key];
    // Unclaimed: red card with a Claim button. Claimed today: grey card, button disabled.
    if (isDailyFreeClaimed(key)) {
        return `
        <div class="free-reward-claimed p-3 rounded border flex justify-between items-center">
            <div>
                <span class="font-bold block text-xs">${item.name}</span>
                <span class="text-[10px]">${item.desc}</span>
            </div>
            ${key === 'gold' ? '<span class="font-bold text-xs" style="color:#16a34a;">Claimed</span>' : '<button disabled class="px-3 py-1.5 font-bold rounded-lg text-xs">Claimed today</button>'}
        </div>
    `;
    }
    // The gold gift shows the free-reward alert on its Claim button (only while unclaimed)
    const alert = key === 'gold' ? '<img id="alert-free-gold" src="assets/page01/alert_q85.webp" alt="" style="position:absolute; right:-8px; top:-8px; width:30px; height:30px; pointer-events:none;">' : '';
    return `
        <div class="free-reward-card p-3 rounded border flex justify-between items-center" style="position:relative;">
            <div>
                <span class="font-bold block text-xs">${item.name}</span>
                <span class="text-[10px]">${item.desc}</span>
            </div>
            <button onclick="claimDailyFree('${key}')" class="px-3 py-1.5 bg-white hover:bg-red-100 text-red-700 font-bold rounded-lg cursor-pointer text-xs transition">Claim</button>${alert}
        </div>
    `;
}

// ---------- SHOP PAGE TABS (Diamond default, Shop second) ----------
let currentShopTab = 'shop'; // the Diamond tab is removed from the shop page

function isFreeGoldAvailable() { return !isDailyFreeClaimed('gold'); }
function isFreeDiamondAvailable() { return !isDailyFreeClaimed('diamond'); }

// Balance on the shop row: diamonds on the Diamond tab, gold on the Shop tab
function updateShopBalance() {
    const label = document.getElementById('shop-balance-label');
    const value = document.getElementById('shop-balance-value');
    if (!label || !value) return;
    if (currentShopTab === 'diamond') {
        label.innerHTML = `<img src="assets/icons/diamondiconsmall_q85.webp" alt="" style="width:16px;height:16px;display:inline-block;vertical-align:-3px"> Balance:`;
        value.innerText = player.diamonds;
    } else {
        label.innerText = '💰 Cash Balance:';
        value.innerText = player.gold;
    }
}

// Tab buttons: Diamond keeps the diamond item colour, turns red with white text while the free diamond is unclaimed
function updateShopTabButtons() {
    const btnDiamond = document.getElementById('shop-tab-btn-diamond');
    const btnShop = document.getElementById('shop-tab-btn-shop');
    const isDiamond = currentShopTab === 'diamond';
    const RED = 'background-color: #dc2626; color: #ffffff;';
    const diamondBase = 'background-color: rgba(190, 178, 214, .45); color: #2a1a0e;';
    const shopBase = 'background-color: rgba(214, 190, 140, .5); color: #2a1a0e;';
    const active = 'border: 2px solid #c9a227';
    const inactive = 'border: 1px solid #a593c4';
    const inactiveShop = 'border: 1px solid #b8945a';
    if (btnDiamond) {
        const colors = diamondBase; // original background; the alert badge shows the free reward
        btnDiamond.setAttribute('style', `${colors} ${isDiamond ? active : inactive}`);
    }
    if (btnShop) {
        const colors = shopBase; // original background; the alert badge shows the free reward
        btnShop.setAttribute('style', `${colors} ${!isDiamond ? active : inactiveShop}`);
    }
}

function switchShopTab(tabName) {
    tabName = 'shop'; // only the Shop tab is left on the shop page
    currentShopTab = tabName;
    const isDiamond = false;
    document.getElementById('shop-diamond-section')?.classList.toggle('hidden', !isDiamond);
    document.getElementById('shop-gold-section')?.classList.toggle('hidden', isDiamond);
    // The gear shop (right window) always shows
    renderShop();
    if (isDiamond) renderDiamondShop();
    updateShopTabButtons();
    updateShopBalance();
}

// Town alerts: quests not complete (Events button); free gold or free diamond unclaimed (Shop button); unclaimed mail (Mail button)
// Floating red text at the click position (used for purchase errors)
function floatNoticeAt(text, ev) {
    let x = window.innerWidth / 2, y = window.innerHeight / 2;
    if (ev && (ev.clientX || ev.clientY)) { x = ev.clientX; y = ev.clientY; }
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `position:fixed; left:${x}px; top:${y}px; transform:translate(-50%,-50%); color:#f87171; font-weight:bold; font-size:24px; text-shadow:0 2px 4px #000; pointer-events:none; z-index:9999; white-space:nowrap; transition:transform 1s ease-out, opacity 1s ease-out;`;
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transform = 'translate(-50%,-150%)'; el.style.opacity = '0'; }));
    setTimeout(() => el.remove(), 1100);
}

// Small green note at the click position that fades out by itself (used for successful purchases)
function floatFailAt(text, ev) {
    ev = ev || window.event;
    let x = window.innerWidth / 2, y = window.innerHeight / 2;
    if (ev && (ev.clientX || ev.clientY)) { x = ev.clientX; y = ev.clientY; }
    const half = Math.min(window.innerWidth * 0.45, 280); x = Math.min(Math.max(x, half), window.innerWidth - half); // long text stays on screen
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `position:fixed; left:${x}px; top:${y}px; transform:translate(-50%,-50%); color:#f87171; font-weight:800; font-size:22px; text-shadow:0 2px 4px #000; pointer-events:none; z-index:9999; white-space:normal; width:max-content; max-width:min(90vw, 560px); text-align:center; transition:transform 1.8s ease-out 0.4s, opacity 0.6s ease-in 1.4s;`;
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transform = 'translate(-50%,-220%)'; el.style.opacity = '0'; }));
    setTimeout(() => el.remove(), 2200);
}
function floatSuccessAt(text, ev) {
    ev = ev || window.event;
    let x = window.innerWidth / 2, y = window.innerHeight / 2;
    if (ev && (ev.clientX || ev.clientY)) { x = ev.clientX; y = ev.clientY; }
    const half = Math.min(window.innerWidth * 0.45, 280); x = Math.min(Math.max(x, half), window.innerWidth - half); // long text stays on screen
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `position:fixed; left:${x}px; top:${y}px; transform:translate(-50%,-50%); color:#86efac; font-weight:800; font-size:22px; text-shadow:0 2px 4px #000; pointer-events:none; z-index:9999; white-space:normal; width:max-content; max-width:min(90vw, 560px); text-align:center; transition:transform 1.8s ease-out 0.4s, opacity 0.6s ease-in 1.4s;`;
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transform = 'translate(-50%,-220%)'; el.style.opacity = '0'; }));
    setTimeout(() => el.remove(), 2200);
}

function updateTownAlerts() {
    const questOpen = (player.dailyQuests || []).some(q => !q.completed);
    const shopFree = isFreeGoldAvailable() || isFreeDiamondAvailable();
    const ev = document.getElementById('alert-events');
    const sh = document.getElementById('alert-shop');
    const ml = document.getElementById('alert-mail');
    const mailOpen = (player.mailBox || []).some(m => !m.read); // the alert stays until every mail has been read
    if (ev) ev.style.display = questOpen ? 'block' : 'none';
    if (sh) sh.style.display = shopFree ? 'block' : 'none';
    if (ml) ml.style.display = mailOpen ? 'block' : 'none';
    // Friend button alert: set by friends.js (only when another player's friend request is waiting for a reply)
    // Tab badges: Diamond tab (free diamond unclaimed), Shop tab (free gold unclaimed), Events > Daily Quests (quest open)
    const tabDia = document.getElementById('alert-tab-diamond');
    const tabShop = document.getElementById('alert-free-gold'); // on the free gold Claim card
    const tabQuest = document.getElementById('alert-tab-quests');
    if (tabDia) tabDia.style.display = isFreeDiamondAvailable() ? 'block' : 'none';
    // VIP shop: the Diamond category button and the main-screen VIP Shop button show while the free diamond is unclaimed
    const freeDia = isFreeDiamondAvailable();
    const vipCatAlert = document.getElementById('alert-vip-diamond-cat');
    if (vipCatAlert) vipCatAlert.style.display = freeDia ? 'block' : 'none';
    const vipMainAlert = document.getElementById('alert-vip-main');
    if (vipMainAlert) vipMainAlert.style.display = freeDia ? 'block' : 'none';
    if (tabShop) tabShop.style.display = isFreeGoldAvailable() ? 'block' : 'none';
    if (tabQuest) tabQuest.style.display = questOpen ? 'block' : 'none';
    // Stat and skill points waiting to be spent: Character button, stat points and skill points
    const statPts = (player.statPoints || 0) > 0, skillPts = (player.jobSp || 0) > 0;
    const setAlert = (id, on, disp = 'block') => { const el = document.getElementById(id); if (el) el.style.display = on ? disp : 'none'; };
    setAlert('alert-char', statPts || skillPts);
    setAlert('alert-stat-pts', statPts, 'inline-block');
    setAlert('alert-char-stats', statPts); // STATS tab on the character page
    setAlert('alert-char-skills', skillPts); // SKILLS button on the character page
    setAlert('alert-skill-sp', skillPts);
    // Warded Tower on the main page: red dot while today's attempt is still free
    const towerBtn = document.querySelector('.ui[data-action="tower"]');
    if (towerBtn) {
        let dot = towerBtn.querySelector('.menu-dot');
        const free = eventCanPlay('tower');
        if (free && !dot) {
            dot = document.createElement('span');
            dot.className = 'menu-dot';
            dot.setAttribute('aria-hidden', 'true');
            dot.style.cssText = 'right:8px; top:8px; z-index:2;';
            towerBtn.appendChild(dot);
        } else if (!free && dot) {
            dot.remove();
        }
    }
}

// Refresh everything on the shop row and the town alerts
// Daily quests start over each new day (progress, completion and milestone claims)
function ensureDailyQuestsToday() {
    const today = todayKey();
    if (!player.dailyQuestsDate) { player.dailyQuestsDate = today; return; } // older saves: keep today's progress
    if (player.dailyQuestsDate === today) return;
    player.dailyQuestsDate = today;
    player.dailyQuests = rollDailyQuests();
    player.questMilestoneClaimed = { 1: false, 2: false, 3: false };
    if (document.getElementById('quests-container')) renderQuestsView(); // redraw so milestones show reset
}

function refreshShopAndAlerts() {
    ensureDailyQuestsToday();
    updateShopTabButtons();
    updateShopBalance();
    updateTownAlerts();
}

// ---------- EVENTS PAGE TABS ----------
let currentEventsTab = 'quests'; // Events page opens on Daily Quests

function switchEventsTab(tabName) {
    if (!EVENT_MENU.some(m => m.key === tabName)) tabName = 'quests';
    currentEventsTab = tabName;
    if (tabName === 'tower') towerFriends = null; // reload the friend list each time the tab opens
    renderEventsView();
    updateQuestTabButton();
}

// Daily Quests tab turns red with white text while any daily quest is not complete
function updateQuestTabButton() {
    const btnQuests = document.getElementById('events-tab-btn-quests');
    if (!btnQuests) return;
    const active = currentEventsTab === 'quests' ? 'border: 2px solid #c9a227' : 'border: 1px solid #b8945a';
    // Open quests show the alert graphic (tab badge in the markup), not a red button
    const colors = 'background-color: rgba(214, 190, 140, .5); color: #2a1a0e;';
    btnQuests.setAttribute('style', `${colors} ${active}`);
}

function renderShop() {
    let consumablesContainer = document.getElementById('shop-consumables-container');
    if (consumablesContainer) {
        consumablesContainer.innerHTML = dailyFreeCardHTML('gold');
        GOLD_SHOP_CONSUMABLES.forEach(item => {
            consumablesContainer.innerHTML += `
                <div class="p-3 bg-slate-950/60 rounded border border-slate-800 flex justify-between items-center gap-3">
                    <div class="flex items-center gap-3 flex-1">
                        ${itemIconHTML(item, 48)}
                        <div>
                        <span class="font-bold text-amber-300 block text-xs">${item.name}</span>
                        <span class="text-[10px] text-slate-400">${item.desc} — Price: ${item.price} Gold</span>
                        </div>
                    </div>
                    <button onclick="buyGoldConsumable('${item.id}')" class="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-lg cursor-pointer text-xs transition">Buy</button>
                </div>
            `;
        });
    }

    let armoryContainer = document.getElementById('shop-items-container');
    if (armoryContainer) {
        const pool = typeof SHOP_ARMORY_ITEMS !== 'undefined' ? SHOP_ARMORY_ITEMS : [];
        const slots = [...new Set(pool.map(i => i.slot).filter(Boolean))];
        const levels = [...new Set(pool.map(i => i.levelReq || 1))].sort((a, b) => a - b);
        renderArmoryFilterBar(slots, levels);

        const lvOf = it => it.levelReq || 1;
        const priceOf = it => it.price || 300;
        let rows = pool.map((item, idx) => ({ item, idx }))
            .filter(({ item }) => armoryFilter.slot === 'all' || item.slot === armoryFilter.slot)
            .filter(({ item }) => armoryFilter.level === 'all' || String(lvOf(item)) === armoryFilter.level);
        rows.sort((a, b) => {
            switch (armoryFilter.sort) {
                case 'level-desc': return lvOf(b.item) - lvOf(a.item);
                case 'price-asc': return priceOf(a.item) - priceOf(b.item);
                case 'price-desc': return priceOf(b.item) - priceOf(a.item);
                default: return lvOf(a.item) - lvOf(b.item);
            }
        });

        armoryContainer.innerHTML = rows.length ? '' : '<p class="text-xs" style="color:#3b2716">No items match these filters.</p>';
        // Gear is shown as grid cells like the inventory; a line separates each level group (not used when sorted by price)
        const byLevel = armoryFilter.sort !== 'price-asc' && armoryFilter.sort !== 'price-desc';
        let prevLv = null;
        let html = '';
        // idx is the item's index in SHOP_ARMORY_ITEMS, which buyArmoryItem() expects
        rows.forEach(({ item, idx }) => {
            const lv = lvOf(item);
            if (byLevel && lv !== prevLv) {
                html += `<div class="shop-lv-line"><span>LV ${lv}</span></div>`;
                prevLv = lv;
            }
            html += `<div data-shop-idx="${idx}" onclick="showArmoryItemDetail(${idx})" class="shop-cell cursor-pointer flex items-center justify-center${window.shopDetailIdx === idx ? ' shop-selected' : ''}" title="${shopGearLabel(item).base} · LV${lv} · ${priceOf(item)} Gold">${itemIconHTML(item, 64)}</div>`;
        });
        armoryContainer.innerHTML += html;
    }
}

function buyGoldConsumable(itemId) {
    const item = GOLD_SHOP_CONSUMABLES.find(i => i.id === itemId);
    if (!item) return;
    if (item.type !== 'potion') { buyGoldConsumableQty(item, 1); return; }

    // Potions: pick the amount first. Capped by gold, free bag space and the stack limit.
    const byGold = Math.floor(player.gold / item.price);
    const byRoom = countFreeCapacity({ ...item, qty: 1 });
    const max = Math.min(MAX_STACK, byGold, byRoom);
    if (max < 1) {
        if (byGold < 1) floatNoticeAt("Not enough Gold", window.event);
        else floatFailAt("Inventory is full!");
        return;
    }
    const btn = 'px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-slate-200 font-bold cursor-pointer';
    showModal(item.name, 'How many do you want to buy?', `
        <div style="display:flex; flex-direction:column; align-items:center; gap:12px;">
            <div style="display:flex; align-items:center; gap:8px;">
                <button class="${btn}" onclick="stepBuyQty(-1, ${max}, ${item.price})">−</button>
                <input id="buy-qty" type="number" min="1" max="${max}" value="1" oninput="stepBuyQty(0, ${max}, ${item.price})" style="width:90px; text-align:center; background:#0f172a; color:#e2e8f0; border:1px solid #334155; border-radius:8px; padding:6px;">
                <button class="${btn}" onclick="stepBuyQty(1, ${max}, ${item.price})">+</button>
                <button class="${btn}" onclick="document.getElementById('buy-qty').value = ${max}; stepBuyQty(0, ${max}, ${item.price})">Max</button>
            </div>
            <div id="buy-qty-total" style="color:#fbbf24; font-weight:700;">Total: ${item.price} Gold</div>
            <button class="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer" onclick="confirmBuyPotion('${item.id}')">Buy</button>
        </div>`);
}

// Quantity picker helpers for potion purchases
function stepBuyQty(delta, max, price) {
    const input = document.getElementById('buy-qty');
    if (!input) return;
    let v = parseInt(input.value, 10) || 1;
    v = Math.min(max, Math.max(1, v + delta));
    input.value = v;
    const total = document.getElementById('buy-qty-total');
    if (total) total.textContent = `Total: ${(v * price).toLocaleString()} Gold`;
}

function confirmBuyPotion(itemId) {
    const item = GOLD_SHOP_CONSUMABLES.find(i => i.id === itemId);
    const input = document.getElementById('buy-qty');
    if (!item || !input) return;
    const qty = Math.min(MAX_STACK, Math.max(1, parseInt(input.value, 10) || 1));
    closeModal();
    buyGoldConsumableQty(item, qty);
}

function buyGoldConsumableQty(item, qty) {
    const cost = item.price * qty;
    if (player.gold < cost) {
        floatNoticeAt("Not enough Gold", window.event);
        return;
    }
    if (!placeItemInInventory({ ...item, qty })) {
        floatFailAt("Inventory is full!");
        return;
    }

    player.gold -= cost;
    if (potionTemplateOf(item)) updateQuestProgress('potion', qty);
    playSfx(SFX.coin);
    logMessage(qty > 1 ? `[Shop] Purchased ${qty}x ${item.name}!` : `[Shop] Purchased ${item.name}!`, 'drop');
    markBeginnerFlag('potion');
    floatSuccessAt("Purchased!");
    updateUI();
    saveGame();
}

function shopGearLabel(item) {
    const m = (item.name || '').match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    const base = m ? m[1] : (item.name || '');
    const noun = base.split(' ').slice(-1)[0];
    const tag = m ? `${m[2]} ${noun}` : (item.slot ? item.slot.charAt(0).toUpperCase() + item.slot.slice(1) : 'Gear');
    return { base, tag };
}

function showArmoryItemDetail(itemIndex) {
    const shopPanel = document.getElementById('shop-detail-panel');
    if (window.shopDetailIdx === itemIndex && shopPanel && shopPanel.style.display !== 'none') { closeShopDetail(); return; }
    window.shopDetailIdx = itemIndex;
    markShopSelected();
    const template = SHOP_ARMORY_ITEMS[itemIndex];
    if (!template) return;
    const price = template.price || 300;
    const title = shopGearLabel(template).base;

    const panel = document.getElementById('shop-detail-panel');
    if (!panel) return;
    ddFill(panel, {
        close: 'closeShopDetail()',
        icon: itemIconHTML(template, 80),
        source: itemSourceHTML(template),
        name: title,
        meta: `Shop · ${template.slot || 'Gear'} · Requires Lv ${template.levelReq || 1}`,
        tier: template.rarity, // name and icon frame use the gear tier colour
        stats: ddStatRows(template.stats),
        primary: `<button onclick="buyArmoryFromDetail(${itemIndex})" class="dd-btn primary">Buy ${price} Gold</button>`
    });
    panel.style.display = 'block';
    placeShopDetail();
}
function closeShopDetail() {
    const panel = document.getElementById('shop-detail-panel');
    if (panel) { panel.style.display = 'none'; panel.innerHTML = ''; }
    window.shopDetailIdx = null;
    markShopSelected();
}
// Fit the shop detail window to its content, and put it above or below the selected gear row so it never covers it
function placeShopDetail() {
    const panel = document.getElementById('shop-detail-panel');
    const row = document.querySelector(`#shop-items-container [data-shop-idx="${window.shopDetailIdx}"]`);
    if (!panel || !row || panel.style.display === 'none') return;
    const stage = panel.closest('.ts-inner');
    if (!stage) return;
    const sRect = stage.getBoundingClientRect();
    const k = (sRect.width / stage.offsetWidth) || 1; // stage scale (the stage is scaled to fit the window)
    panel.style.height = 'auto';
    panel.style.maxHeight = '1000px';
    const h = panel.offsetHeight;
    const r = row.getBoundingClientRect();
    const rowTop = (r.top - sRect.top) / k;
    const rowBottom = (r.bottom - sRect.top) / k;
    const below = rowBottom + 14;
    const above = rowTop - 14 - h;
    let y;
    if (below + h <= 1070) y = below;
    else if (above >= 80) y = above;
    else y = Math.max(80, 1070 - h);
    panel.style.top = Math.round(y) + 'px';
}
window.addEventListener('resize', () => { if (window.shopDetailIdx != null) placeShopDetail(); });

// Gold border on the shop gear row whose detail panel is open
function markShopSelected() {
    document.querySelectorAll('#shop-items-container [data-shop-idx]').forEach(el => {
        el.classList.toggle('shop-selected', Number(el.dataset.shopIdx) === window.shopDetailIdx);
    });
}
// Buy from the shop detail panel: close it first, then buy
function buyArmoryFromDetail(itemIndex) {
    closeShopDetail();
    buyArmoryItem(itemIndex);
}

function buyArmoryItem(itemIndex) {
    let template = SHOP_ARMORY_ITEMS[itemIndex];
    if (!template) return;
    let price = template.price || 300;

    if (player.gold < price) {
        floatNoticeAt("Not enough Gold", window.event);
        return;
    }
    if (!Array.isArray(player.inventory)) player.inventory = new Array(BAG_MAX_SLOTS).fill(null);
    let emptyIdx = player.inventory.findIndex(s => s === null);
    if (emptyIdx === -1) {
        floatFailAt("Inventory is full!");
        return;
    }

    player.gold -= price;
    playSfx(SFX.coin);
    let gearItem = generatePoEItem(template, 1, 0);
    gearItem.buffs = [];
    gearItem.debuffs = [];
    addItemToInventory(gearItem);
    logMessage(`[Shop] Purchased ${gearItem.name}!`, 'drop');
    floatSuccessAt("Purchased!");
    updateUI();
    saveGame();
}

// VIP shop: the diamond shop items in inventory-size slots, price under each
// VIP shop: menu (categories) on the left, item list in the middle, item detail on the right, Buy below
// plate: which menu plate picture (0-5) belongs to the category (sheet order: gift, diamond, crown, armor, potion, paw)
const VIP_CATS = [
    { key: 'all', label: 'Highlight', plate: 0, types: null }, // first page: every item at the sale price
    { key: 'stone', label: 'Diamond', plate: 1, types: [] }, // top-up and buy diamond (items to come)
    { key: 'vip', label: 'VIP & Boost', plate: 2, types: ['vip', 'boost'] },
    { key: 'box', label: 'Boxes & Bags', plate: 3, types: ['box', 'chest', 'bag'] },
    { key: 'potion', label: 'Consumable', plate: 4, types: ['potion', 'resurrection', 'service', 'skill_reset', 'estone', 'bs_rune', 'material', 'copper'] },
    { key: 'pet', label: 'Pets', plate: 5, types: ['pet'] },
];
// Diamond shop sale: every item is this percent off
const DIAMOND_SHOP_DISCOUNT = 20;
// fixedPrice: a set price in diamonds that ignores the sale discount
function dsPrice(item) { if (item.fixedPrice) return item.fixedPrice; return item.type === 'topup' ? item.price : Math.floor(item.price * (100 - DIAMOND_SHOP_DISCOUNT) / 100); }
function vipPriceTagHTML(item) {
    if (item.type === 'topup') {
        // Android app: Google Play's price in the player's currency ("…" until Play answers)
        if (typeof isAndroidApp === 'function' && isAndroidApp()) return (typeof playPrices !== 'undefined' && playPrices[item.playSku]) || '…';
        return item.usd ? `$${item.usd.toFixed(2)}` : `${item.thb} THB`;
    }
    // Ticket items are paid in their ticket, so the price shows the ticket icon and count
    if (item.ticket) {
        const icon = item.ticket.name === 'Pet Ticket' ? 'assets/items/mat_petticket_q85.webp' : 'assets/items/mat_costumeticket_q85.webp';
        return `<img src="${icon}" alt="" style="width:1.3em;height:1.3em;object-fit:contain;vertical-align:middle;"> ${item.ticket.qty}`;
    }
    if (item.fixedPrice) return `${dsPrice(item)}`;
    return `<s style="opacity:.6; font-size:.8em;">${item.price}</s> ${dsPrice(item)} <span style="color:#4ade80; font-size:.75em;">-${DIAMOND_SHOP_DISCOUNT}%</span>`;
}
let vipCat = 'all';
let vipSelected = null;
// Diamond tab pack row: a mouse wheel scrolls it left and right, and dragging with the mouse scrolls it too.
// A drag does not count as a tap on a pack.
let vipDrag = null, vipDragMoved = false;
document.addEventListener('wheel', (e) => {
    const row = e.target && e.target.closest ? e.target.closest('#vip-grid.vip-pack-row') : null;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    row.scrollLeft += e.deltaY + e.deltaX;
    e.preventDefault();
    vipPackArrows();
}, { passive: false });
document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const row = e.target && e.target.closest ? e.target.closest('#vip-grid.vip-pack-row') : null;
    if (!row) return;
    vipDrag = { row, x: e.clientX, left: row.scrollLeft };
    vipDragMoved = false;
});
document.addEventListener('pointermove', (e) => {
    if (!vipDrag) return;
    const dx = e.clientX - vipDrag.x;
    if (!vipDragMoved && Math.abs(dx) < 5) return;
    vipDragMoved = true;
    vipDrag.row.scrollLeft = vipDrag.left - dx;
    vipPackArrows();
});
const vipEnd = () => { vipDrag = null; };
document.addEventListener('pointerup', vipEnd);
document.addEventListener('pointercancel', vipEnd);
document.addEventListener('click', (e) => {
    if (!vipDragMoved) return;
    vipDragMoved = false;
    if (e.target && e.target.closest && e.target.closest('#vip-grid.vip-pack-row')) { e.stopPropagation(); e.preventDefault(); }
}, true);

// Top-up pack art for the Diamond tab (diamond packs first, then gold packs), shown as a left-to-right row
const PACK_ART = {
    topup_usd_1: 'assets/diamond/pack/nomagenta/500diamond_q85.webp',
    topup_usd_5_9: 'assets/diamond/pack/nomagenta/4000diamond_q85.webp',
    topup_usd_9_9: 'assets/diamond/pack/nomagenta/8000diamond_q85.webp',
    topup_usd_19: 'assets/diamond/pack/nomagenta/18000diamond_q85.webp',
    topup_usd_29: 'assets/diamond/pack/nomagenta/30000diamond_q85.webp',
    gold_usd_1: 'assets/diamond/pack/nomagenta/30000gold_q85.webp',
    gold_usd_2_9: 'assets/diamond/pack/nomagenta/100000gold_q85.webp',
};
function vipItemsOf(cat) {
    const c = VIP_CATS.find(x => x.key === cat) || VIP_CATS[0];
    if (!c.types) return DIAMOND_SHOP_ITEMS;
    // vipCat pins an item to one tab, overriding its type
    return DIAMOND_SHOP_ITEMS.filter(i => i.vipCat ? i.vipCat === c.key : c.types.includes(i.type));
}
function renderVipShop() {
    renderVipMenu();
    renderVipList();
    renderVipDetail();
    const bal = document.getElementById('vip-diamonds');
    if (bal) bal.innerText = player.diamonds;
}
function renderVipMenu() {
    const m = document.getElementById('vip-menu');
    if (!m) return;
    m.innerHTML = VIP_CATS.map(c => `
        <button class="vip-menu-btn${c.key === vipCat ? ' sel' : ''}" title="${escapeHtml(c.label)}" onclick="vipSetCat('${c.key}')">
            <img class="vm-normal" src="assets/diamond/vip/ui/menu${c.plate}_n_q85.webp" alt="">
            <img class="vm-press" src="assets/diamond/vip/ui/menu${c.plate}_p_q85.webp" alt="">
            ${c.key === 'stone' ? `<img id="alert-vip-diamond-cat" src="assets/page01/alert_q85.webp" alt="" style="display:${isFreeDiamondAvailable() ? 'block' : 'none'}; position:absolute; right:-6px; top:-6px; width:30px; height:30px; pointer-events:none;">` : ''}
        </button>`).join('');
}
// Highlight page: the featured costume and pet cards, and the six featured items
const VIP_HIGHLIGHT_CARDS = [
    { id: 'dcostume_wanderer_samurai', title: 'assets/diamond/highlight/wanderer_title_v1_q90.webp', anim: 'costume', costume: 'wanderer_samurai', alt: 'Wanderer Samurai' },
    { id: 'dcostume_yellow_samurai', title: 'assets/diamond/highlight/yellow_title_v1_q90.webp', anim: 'costume', costume: 'yellow_samurai', alt: 'Yellow Samurai' },
    { id: 'pet_loyal_slime', title: 'assets/diamond/highlight/orange_title_v1_q90.webp', anim: 'pet', alt: 'Orange Stray Cat' },
];
// Highlight card stage (the card's inner area) and the animations played in it
const VH_STAGE_W = 248, VH_STAGE_H = 240;
const VH_PET_SCALE = 1.35; // the cat's pixel art is small; this makes it about the same height as the costume figure
const VH_COOLDOWN_MS = 3000; // rest between one run of the animation and the next
const VH_COSTUME_SEQ = [['base', VH_COOLDOWN_MS], ['attack', 220], ['attack02', 260], ['base', 400], ['critical', 240], ['critical02', 360]];
let vhAnimGen = 0; // bumped on every redraw so old loops stop
function vhPlayAnims(grid) {
    const gen = ++vhAnimGen;
    grid.querySelectorAll('.vh-stage[data-anim]').forEach(stage => {
        const img = document.createElement('img');
        img.className = 'vh-anim';
        img.alt = '';
        stage.appendChild(img);
        if (stage.dataset.anim === 'pet') vhPlayPet(stage, img, gen);
        else vhPlayCostume(stage, img, stage.dataset.costume, gen);
    });
}
// Places one frame with its feet point at the anchor, at scale S, so it never leaves the stage
function vhPlaceFrame(img, f, S, anchorX) {
    img.src = f.src;
    img.style.width = f.w * S + 'px';
    img.style.height = f.h * S + 'px';
    img.style.left = (anchorX - f.fx * S) + 'px';
    img.style.top = (VH_STAGE_H - 6 - f.fy * S) + 'px';
}
// Attack set then critical set, the same frames the battle uses. One scale for all frames so the size stays the same.
function vhPlayCostume(stage, img, id, gen) {
    const set = typeof COSTUME_SETS !== 'undefined' && COSTUME_SETS[id];
    if (!set) return;
    const frames = {};
    ['base', 'attack', 'attack02', 'critical', 'critical02'].forEach(k => { if (set[k]) frames[k] = set[k]; });
    const list = Object.values(frames);
    const maxFx = Math.max(...list.map(f => f.fx)), maxRight = Math.max(...list.map(f => f.w - f.fx));
    const S = Math.min(VH_STAGE_W / (maxFx + maxRight), VH_STAGE_H / Math.max(...list.map(f => f.h)));
    const anchorX = maxFx * S;
    list.forEach(f => { new Image().src = f.src; }); // warm the cache so frames do not blink in
    let i = 0;
    const step = () => {
        if (gen !== vhAnimGen || !stage.isConnected) return;
        const [key, ms] = VH_COSTUME_SEQ[i];
        vhPlaceFrame(img, frames[key], S, anchorX);
        i = (i + 1) % VH_COSTUME_SEQ.length;
        setTimeout(step, ms);
    };
    step();
}
// The cat's lick: sit, lick (same frames and timing as the main page cat), sit again
function vhPlayPet(stage, img, gen) {
    const f = n => ({ src: `assets/combat/ocat/ocat${n}_q85.webp`, w: 100, h: 90, fx: 50, fy: 90 });
    // Sitting still for the cooldown, then the lick; the sit at the start of the next loop is the cooldown
    const seq = [[1, VH_COOLDOWN_MS], ...CAT_LICK_SEQ.map(n => [n, CAT_LICK_FRAME_MS])];
    const anchorX = VH_STAGE_W / 2;
    [1, 2, 3, 4].forEach(n => { new Image().src = f(n).src; });
    let i = 0;
    const step = () => {
        if (gen !== vhAnimGen || !stage.isConnected) return;
        const [n, ms] = seq[i];
        vhPlaceFrame(img, f(n), VH_PET_SCALE, anchorX);
        i = (i + 1) % seq.length;
        setTimeout(step, ms);
    };
    step();
}
const VIP_HIGHLIGHT_ITEMS = ['dchest_costume', 'pet_box', 'vip_pass', 'vip_7d', 'vip_1d', 'res_potion'];
function vipCellHTML(item) {
    return `<div class="vip-cell">
            <button class="vip-slot${vipSelected === item.id ? ' selected' : ''}" title="${escapeHtml(item.name)}" onclick="vipSelect('${item.id}')"><span class="vip-glow"></span>${item.icon ? `<img class="${item.type === 'estone' || item.type === 'bs_rune' || item.type === 'resurrection' ? 'vip-big' : ''}" src="${item.icon}" alt="">` : ''}</button>
            <div class="vip-price">${vipPriceTagHTML(item)}</div>
        </div>`;
}
function vipHighlightHTML() {
    // A costume card opens the diamond Costume Chest it drops from; the pet card opens the Pet Chest it drops from.
    // Only the card that was clicked is highlighted.
    const cards = VIP_HIGHLIGHT_CARDS.map(c => {
        const target = c.anim === 'costume' ? 'dchest_costume' : 'pet_box';
        const hasTarget = DIAMOND_SHOP_ITEMS.some(i => i.id === target);
        return `
        <button class="vh-card${vhPick === c.id ? ' selected' : ''}" title="${escapeHtml(c.alt)}" ${hasTarget ? `onclick="vipSelect('${target}','${c.id}')"` : ''}>
            <span class="vh-stage" data-anim="${c.anim}" data-costume="${c.costume || ''}"></span>
            <img class="vh-title" src="${c.title}" alt="${escapeHtml(c.alt)}">
        </button>`;
    }).join('');
    const cells = VIP_HIGHLIGHT_ITEMS.map(id => DIAMOND_SHOP_ITEMS.find(i => i.id === id)).filter(Boolean).map(vipCellHTML).join('');
    return `<div class="vh-wrap"><div class="vh-top">${cards}</div><div class="vh-bottom">${cells}</div></div>`;
}
function renderVipList() {
    const grid = document.getElementById('vip-grid');
    if (!grid) return;
    const keepScroll = grid.scrollTop, keepLeft = grid.scrollLeft;
    if (vipCat === 'stone') {
        grid.classList.add('vip-pack-row');
        grid.innerHTML = dailyFreeCardHTML('diamond') + vipItemsOf(vipCat).filter(item => PACK_ART[item.id]).map(item => `
            <button class="vip-pack${vipSelected === item.id ? ' selected' : ''}" title="${escapeHtml(item.name)}" onclick="vipSelect('${item.id}')">
                <img src="${PACK_ART[item.id]}" alt="${escapeHtml(item.name)}">
            </button>`).join('');
        grid.scrollLeft = keepLeft;
        vipPackArrows();
        return;
    }
    if (vipCat === 'all') {
        // Highlight: three featured cards on top, six featured items below
        grid.classList.remove('vip-pack-row');
        grid.style.gridTemplateColumns = '1fr'; // one full-width column for the highlight rows
        vipPackArrows();
        grid.innerHTML = vipHighlightHTML();
        vhPlayAnims(grid);
        grid.scrollTop = keepScroll;
        return;
    }
    grid.style.gridTemplateColumns = 'repeat(auto-fill,128px)'; // the shop's own grid columns (the highlight row overrides them)
    grid.classList.remove('vip-pack-row');
    vipPackArrows();
    grid.innerHTML = vipItemsOf(vipCat).map(item => `
        <div class="vip-cell">
            <button class="vip-slot${vipSelected === item.id ? ' selected' : ''}" title="${escapeHtml(item.name)}" onclick="vipSelect('${item.id}')"><span class="vip-glow"></span>${item.icon ? `<img class="${item.type === 'estone' || item.type === 'bs_rune' || item.type === 'resurrection' ? 'vip-big' : ''}" src="${item.icon}" alt="">` : ''}</button>
            <div class="vip-price">${vipPriceTagHTML(item)}</div>
        </div>`).join('');
    grid.scrollTop = keepScroll;
}
function renderVipDetail() {
    const d = document.getElementById('vip-detail');
    if (!d) return;
    const item = DIAMOND_SHOP_ITEMS.find(i => i.id === vipSelected);
    d.innerHTML = item
        ? `<div class="vd-icon">${item.icon ? `<img src="${item.icon}" alt="">` : ''}</div>
           <div class="vd-name">${escapeHtml(item.name)}</div>
           <div class="vd-desc">${escapeHtml(item.desc)}</div>
           <div class="vd-price">${item.type === 'topup' || item.ticket ? '' : '<img src="assets/icons/diamondiconsmall_q85.webp" alt="">'}${vipPriceTagHTML(item)}</div>${item.type === 'chest' ? chestDropRatesHTML(item.chestType) : ''}`
        : '<p class="vd-empty">Select an item</p>';
}
// Drop rates shown on a chest's detail before purchase. Figures come from the same tables that openChest uses.
function chestDropRatesHTML(chestType) {
    const cfg = CHEST_REWARDS[chestType];
    if (!cfg) return '';
    const rows = [];
    if (cfg.costume) {
        const left = opensToTenth('costume');
        rows.push(left === 1 ? 'Next open guarantees a rare costume (10th open)' : `${left} more opens to guarantee a rare costume (10th open)`);
        const n = COSTUME_BOX_POOL.length;
        const total = COSTUME_BOX_POOL.reduce((a, c) => a + (c.weight || 1), 0);
        if (n) COSTUME_BOX_POOL.forEach(c => rows.push(`${escapeHtml(c.name)}: ${((c.weight || 1) / total * 100).toFixed(2).replace(/\.?0+$/, '')}%`));
        else rows.push('Costumes: coming soon');
    }
    if (cfg.pet) {
        const left = opensToTenth('pet');
        rows.push(left === 1 ? 'Next open guarantees a rare pet (10th open)' : `${left} more opens to guarantee a rare pet (10th open)`);
        const total = PET_BOX_POOL.reduce((a, c) => a + (c.weight || 1), 0);
        if (PET_BOX_POOL.length) PET_BOX_POOL.forEach(c => rows.push(`${escapeHtml(c.name)}: ${((c.weight || 1) / total * 100).toFixed(2).replace(/\.?0+$/, '')}%`));
        else rows.push('Pets: coming soon');
    }
    if (cfg.items) {
        const pool = typeof ALL_ARMORY_ITEMS !== 'undefined' ? ALL_ARMORY_ITEMS.length : 0;
        rows.push(`Gear: ${cfg.items} random item${cfg.items > 1 ? 's' : ''} from ${pool} pieces, each piece equally likely`);
        rows.push(`Gear rarity: equal chance of ${cfg.rarities.join(', ')}`);
    }
    if (cfg.potion) rows.push(`Always: ${cfg.potionMin} to ${cfg.potionMax} potions`);
    if (cfg.diamonds) rows.push(`Always: ${cfg.diamonds} diamonds`);
    return `<div class="vd-desc" style="text-align:left; margin-top:8px;"><div style="font-weight:700; margin-bottom:4px;">Drop rates</div>${rows.map(r => `<div>${r}</div>`).join('')}</div>`;
}
// Arrow buttons step the pack row by most of its width; they dim at either end
function vipPackStep(dir) {
    const row = document.getElementById('vip-grid');
    if (!row) return;
    row.scrollBy({ left: dir * Math.round(row.clientWidth * 0.6), behavior: 'smooth' });
}
function vipPackArrows() {
    const row = document.getElementById('vip-grid');
    const prev = document.getElementById('vip-prev'), next = document.getElementById('vip-next');
    if (!row || !prev || !next) return;
    // The window may still be hidden or laying out: measure again shortly
    if (row.classList.contains('vip-pack-row') && !row.clientWidth) { setTimeout(vipPackArrows, 150); return; }
    const show = row.classList.contains('vip-pack-row') && row.scrollWidth > row.clientWidth + 2;
    prev.style.display = show ? 'flex' : 'none';
    next.style.display = show ? 'flex' : 'none';
    prev.disabled = row.scrollLeft <= 2;
    next.disabled = row.scrollLeft >= row.scrollWidth - row.clientWidth - 2;
}
document.addEventListener('scroll', (e) => { if (e.target && e.target.id === 'vip-grid') vipPackArrows(); }, true);
// The row only gets wider once its pack images have loaded, so re-check as each one arrives
document.addEventListener('load', (e) => { if (e.target && e.target.closest && e.target.closest('#vip-grid')) vipPackArrows(); }, true);
function vipSetCat(key) {
    vipCat = key;
    renderVipMenu();
    renderVipList();
}
// vhCard: the highlight card that was clicked (null when a grid item was picked)
let vhPick = null;
function vipSelect(id, vhCard) {
    vipSelected = id;
    vhPick = vhCard || null;
    renderVipList();
    renderVipDetail();
}
function vipBuySelected() {
    if (!vipSelected) return;
    buyDiamondItem(vipSelected);
}

// VIP shop button: the nine shine frames play once every 5 seconds (frame 1 is the base button)
function runVipShine() {
    const img = document.getElementById('vip-btn-img');
    if (!img) return;
    for (let f = 1; f <= 9; f++) setTimeout(() => { img.src = `assets/diamond/vip/vip_btn_${f}_q85.webp`; }, (f - 1) * 90);
    setTimeout(() => { img.src = 'assets/diamond/vip/vip_btn_1_q85.webp'; }, 9 * 90);
}
setInterval(() => { if (!document.hidden) runVipShine(); }, 5000);

function renderDiamondShop() {
    let container = document.getElementById('diamond-shop-items-container');
    updateShopBalance();
    
    if (!container) return;
    container.innerHTML = dailyFreeCardHTML('diamond');

    DIAMOND_SHOP_ITEMS.forEach(item => {
        container.innerHTML += `
            <div class="p-3 bg-slate-900/80 rounded-xl border flex justify-between items-center" style="border-color:#facc15;box-shadow:0 0 10px 2px rgba(250,204,21,.55), inset 0 0 8px rgba(250,204,21,.25);">
                <div class="flex items-center gap-3 min-w-0">
                    ${item.card ? `<img src="${item.card}" alt="${item.name}" style="height:150px;width:auto;max-width:100px;object-fit:contain;flex:0 0 auto;">` : (item.icon ? `<img src="${item.icon}" alt="" style="width:56px;height:56px;object-fit:contain;flex:0 0 auto;">` : '')}
                    <div class="min-w-0">
                        <span class="font-bold text-purple-300 block text-xs">${item.name}</span>
                        <span class="text-[10px] text-slate-400 block">${item.desc}</span>
                    </div>
                </div>
                <button onclick="buyDiamondItem('${item.id}')" class="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-slate-950 font-bold rounded-lg cursor-pointer text-xs transition shadow">${item.ticket ? `<img src="${item.ticket.name === 'Pet Ticket' ? 'assets/items/mat_petticket_q85.webp' : 'assets/items/mat_costumeticket_q85.webp'}" alt="${item.ticket.name}" style="width:22px;height:22px;object-fit:contain;display:inline-block;vertical-align:-5px"> ${item.ticket.qty}` : `<img src="assets/icons/diamondiconsmall_q85.webp" alt="" style="width:16px;height:16px;display:inline-block;vertical-align:-3px"> ${dsPrice(item)}`}</button>
            </div>
        `;
    });
    translateDomIn(container);
}

// Timed boosts (real time): player.boosts[kind] = timestamp when the boost ends
function boostLeftMs(kind) { return Math.max(0, ((player.boosts || {})[kind] || 0) - Date.now()); }
function boostActive(kind) { return boostLeftMs(kind) > 0; }
function startBoost(kind, ms) {
    if (!player.boosts) player.boosts = {};
    player.boosts[kind] = Math.max(Date.now(), player.boosts[kind] || 0) + ms; // buying again adds time
}

function buyDiamondItem(itemId) {
    if (typeof trackFeature === 'function') trackFeature('diamond_buy');
    let item = DIAMOND_SHOP_ITEMS.find(i => i.id === itemId);
    if (!item) return;
    if (item.type === 'topup') { openDiamondTopUp(item); return; }
    if (item.type === 'vip' && isVipActive()) {
        floatFailAt(`VIP active until ${new Date(player.vipUntil).toLocaleDateString()}`);
        return;
    }

    const cost = dsPrice(item);
    if (item.ticket) {
        if (countItemByName(item.ticket.name) < item.ticket.qty) {
            floatFailAt(`Need ${item.ticket.qty} ${item.ticket.name}s`);
            return;
        }
    } else if (player.diamonds < cost) {
        diamondShortPopup();
        return;
    }
    if (item.type === 'bag' && bagSlotCount() >= BAG_MAX_SLOTS) {
        floatFailAt("Bag is already at maximum size");
        return;
    }
    if (item.type === 'box' && countFreeCapacity({ name: item.name, type: 'box', qty: 1 }) < 1) {
        floatFailAt("Inventory is full!");
        return;
    }
    if (item.type === 'costume' && countFreeCapacity({ name: item.name, type: 'costume', qty: 1 }) < 1) {
        floatFailAt("Inventory is full!");
        return;
    }
    if (item.type === 'chest' && countFreeCapacity({ name: item.name, type: 'chest', qty: 1 }) < 1) {
        floatFailAt("Inventory is full!");
        return;
    }

    if (item.ticket) {
        removeItemByName(item.ticket.name, item.ticket.qty); // paid in tickets, not Diamonds
    } else {
        player.diamonds -= cost;
        player.diamondsSpent = (player.diamondsSpent || 0) + cost; // total diamonds spent in the shop (avatar unlocks)
    }
    playSfx(SFX.coin);
    if (item.type === 'resurrection') {
        player.resurrectionPotions = (player.resurrectionPotions || 0) + 1;
        floatSuccessAt("Purchased!");
    } else if (item.type === 'material') {
        player.refiningStones = (player.refiningStones || 0) + 5;
        floatSuccessAt("Purchased!");
    } else if (item.type === 'bs_rune') {
        player.blacksmithRuneStones = (player.blacksmithRuneStones || 0) + 1;
        floatSuccessAt("Purchased!");
    } else if (item.type === 'service') {
        let totalSpent = (player.stats.str - 1) + (player.stats.agi - 1) + (player.stats.vit - 1) + (player.stats.int - 1) + (player.stats.dex - 1) + (player.stats.luk - 1);
        player.statPoints += totalSpent;
        player.stats = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
        floatSuccessAt(`Stats reset! ${totalSpent} Stat Points refunded`);
    } else if (item.type === 'skill_reset') {
        const refunded = skillTakenList().length;
        resetSkillTree();
        if (typeof pendingAlloc !== 'undefined') pendingAlloc.skills = {};
        floatSuccessAt(`Skills reset! ${refunded} Class SP refunded`);
    } else if (item.type === 'bag') {
        player.bagExpansions = (player.bagExpansions || 0) + 1;
        floatSuccessAt(`Bag now has ${bagSlotCount()} slots`);
    } else if (item.type === 'box') {
        openBoxNow(item.boxType, item.name); // opens at once, nothing goes to the bag
    } else if (item.type === 'costume') {
        const tpl = COSTUME_BOX_POOL.find(c => c.costumeId === item.costumeId);
        if (tpl) addItemToInventory({ ...tpl, qty: 1, rarity: boxRarityOf(tpl, false) }); // the costume goes into the bag
        floatSuccessAt("Purchased!");
    } else if (item.type === 'chest') {
        openChest(item.chestType); // opens at once, nothing goes to the bag
    } else if (item.type === 'vip') {
        player.vipUntil = Date.now() + item.days * 24 * 60 * 60 * 1000;
        grantVipDailyMail();
        floatSuccessAt(`${item.name} active! Check mail for today's potion`);
    } else if (item.type === 'boost') {
        startBoost(item.boost, item.ms);
        floatSuccessAt(`${item.name} started (${item.ms / (60 * 60 * 1000)} h)`);
    } else if (item.type === 'estone') {
        if (!player.elementStones) player.elementStones = { fire: 0, wind: 0, earth: 0, water: 0 };
        player.elementStones[item.element] = (player.elementStones[item.element] || 0) + 1;
        floatSuccessAt("Purchased!");
    } else if (item.type === 'pet') {
        addItemToInventory({ name: item.name, type: 'pet', slot: 'pet', qty: 1, stats: item.stats, desc: item.desc });
        floatSuccessAt("Purchased!");
    }

    updateUI();
    renderDiamondShop();
    saveGame();
}

// Blacksmith: pick an equipped gear from the list to load it into the gear slot, then refine it
let blacksmithSelectedSlot = null;
let blacksmithMode = 'refine';   // 'refine' or 'elemental' (the menu on the Blacksmith page)
let blacksmithForgeEl = null;    // the element stone picked for the elemental forge
// ---- Refine Transfer: move a gear's refine level onto another gear of the same slot. Only from higher to lower refine.
// Costs 1 Blacksmith Rune Stone. The source resets to +0; the target takes the level. Gear is equipped or in the bag.
const REFINE_TRANSFER_COST = 1;
let blacksmithTransfer = { from: null, to: null }; // refs: { kind: 'eq', slot } or { kind: 'bag', idx }
function transferIsGear(it) { return !!(it && it.slot && !NO_GEAR_SLOTS.includes(it.slot)); }
function transferGearAt(ref) {
    if (!ref) return null;
    if (ref.kind === 'eq') return player.equipped[ref.slot] || null;
    const it = player.inventory[ref.idx];
    return transferIsGear(it) ? it : null;
}
function transferLevel(gear) { return Math.max(0, Math.floor(Number(gear && gear.refineLevel) || 0)); }
function transferCandidates() {
    const out = [];
    Object.keys(player.equipped || {}).forEach(slot => {
        const g = player.equipped[slot];
        if (transferIsGear(g)) out.push({ kind: 'eq', slot, gear: g });
    });
    (player.inventory || []).forEach((it, idx) => { if (transferIsGear(it)) out.push({ kind: 'bag', idx, gear: it }); });
    return out;
}
let blacksmithTransferTarget = 'from'; // the slot the next gear pick fills: 'from' or 'to'
function transferPlainName(g) { return String(g && g.name || '').replace(/<[^>]+>/g, ''); }
function transferRefOf(c) { return c.kind === 'eq' ? { kind: 'eq', slot: c.slot } : { kind: 'bag', idx: c.idx }; }
function transferSameRef(a, b) { return !!a && !!b && a.kind === b.kind && (a.kind === 'eq' ? a.slot === b.slot : a.idx === b.idx); }
// Can this gear fill the given slot right now?
function transferFits(which, gear) {
    if (!gear) return false;
    if (which === 'from') return transferLevel(gear) > 0;
    const from = transferGearAt(blacksmithTransfer.from);
    return !!from && gear !== from && gear.slot === from.slot && transferLevel(gear) < transferLevel(from);
}
function transferSelectTarget(which) {
    blacksmithTransferTarget = which;
    renderRefiningUI();
}
// A gear picked from the left list fills the targeted slot, if it fits
function transferPick(kind, key) {
    const want = kind === 'eq' ? { kind, slot: key } : { kind, idx: key };
    const c = transferCandidates().find(x => transferSameRef(transferRefOf(x), want));
    if (!c) return;
    const which = blacksmithTransferTarget;
    if (!transferFits(which, c.gear)) {
        showFloatNotice(which === 'from' ? 'Pick gear that has refinement to take from.' : 'Pick gear of the same type with lower refinement.');
        return;
    }
    blacksmithTransfer[which] = transferRefOf(c);
    if (which === 'from') {
        blacksmithTransferTarget = 'to';
        // A target that no longer fits the new source is cleared
        if (blacksmithTransfer.to && !transferFits('to', transferGearAt(blacksmithTransfer.to))) blacksmithTransfer.to = null;
    }
    renderRefiningUI();
}
// Refine Transfer page: left window = every gear (equipped and bag); right window = From -> To slots
function renderTransferUI() {
    const container = document.getElementById('refining-slots-container');
    if (!container) return;
    const from = transferGearAt(blacksmithTransfer.from), to = transferGearAt(blacksmithTransfer.to);
    const runes = player.blacksmithRuneStones || 0;
    const rows = transferCandidates().map(c => {
        const ref = transferRefOf(c);
        const role = transferSameRef(ref, blacksmithTransfer.from) ? 'From' : transferSameRef(ref, blacksmithTransfer.to) ? 'To' : '';
        const fits = transferFits(blacksmithTransferTarget, c.gear);
        const key = c.kind === 'eq' ? `'${c.slot}'` : c.idx;
        // Rows are direct children of the container, so the parchment row style from index.html applies
        return `<div onclick="transferPick('${c.kind}',${key})" class="p-3 rounded border cursor-pointer flex justify-between items-center gap-3 ${role ? 'border-amber-400 border-2' : 'border-slate-700'}" style="${fits ? '' : 'opacity:.45;'}">
            <span class="font-bold text-xs inline-flex items-center gap-2">${itemIconHTML(c.gear, 36)} ${c.gear.name} <span style="color:#7a4a00;">+${transferLevel(c.gear)}</span> <span style="opacity:.75;">${c.kind === 'eq' ? 'equipped' : 'bag'}</span></span>
            ${role ? `<span style="font-size:11px; font-weight:800; color:#7a4a00;">${role}</span>` : ''}
        </div>`;
    }).join('');
    container.innerHTML = `<div class="text-[10px] mb-1" style="color:#2a1a0e;">Select gear. A pick fills the ${blacksmithTransferTarget === 'from' ? 'From' : 'To'} slot.</div>${rows || '<div class="text-xs" style="color:#2a1a0e;">No gear to choose from.</div>'}`;

    // Right window: the two slots, left to right
    const slotBox = (which, g) => {
        const el = document.getElementById(which === 'from' ? 'bs-transfer-from' : 'bs-transfer-to');
        if (!el) return;
        el.style.outline = blacksmithTransferTarget === which ? '3px solid #22c55e' : 'none';
        el.innerHTML = g
            ? `<div style="position:relative; z-index:1; display:flex;">${itemIconHTML(g, 60)}</div><span style="position:absolute; z-index:0; left:50%; bottom:2px; transform:translateX(-50%); font-size:16px; font-weight:900; color:#86efac; text-shadow:0 1px 3px #000; white-space:nowrap;">+${transferLevel(g)}</span>`
            : `<span style="opacity:.6">${which === 'from' ? 'From' : 'To'}</span>`;
    };
    slotBox('from', from);
    slotBox('to', to);

    const ok = !!from && !!to && from.slot === to.slot && transferLevel(from) > transferLevel(to) && runes >= REFINE_TRANSFER_COST;
    let msg = 'Pick the gear to take refinement from, then the gear to move it to.';
    if (from && !to) msg = `Now pick the gear to move +${transferLevel(from)} to (same type, lower refinement).`;
    if (from && to) {
        msg = transferLevel(from) > transferLevel(to)
            ? `+${transferLevel(from)} moves to ${to.name}, which goes to +${transferLevel(from)}. ${from.name} resets to +0.`
            : 'Refinement only moves to lower-refined gear. Pick another target.';
    }
    const statusEl = document.getElementById('bs-transfer-status');
    if (statusEl) statusEl.innerHTML = `${msg}<div class="text-[11px] text-slate-400 mt-1">Costs ${REFINE_TRANSFER_COST} Blacksmith Rune Stone (you have ${runes}).</div>`;
    const btn = document.getElementById('bs-refine');
    if (btn) { btn.innerHTML = 'Transfer'; btn.style.fontSize = '24px'; btn.disabled = !ok; btn.style.opacity = ok ? '1' : '.5'; btn.classList.remove('guide-flash-link'); }
    renderRuneSlot();
}
function transferConfirm() {
    const from = transferGearAt(blacksmithTransfer.from), to = transferGearAt(blacksmithTransfer.to);
    if (!from || !to) { showFloatNotice('Pick the gear to take from and the gear to move to.'); return; }
    if (from.slot !== to.slot) { showFloatNotice('Only gear of the same type can share refinement.'); return; }
    if (transferLevel(from) <= transferLevel(to)) { showFloatNotice('Refinement only moves to lower-refined gear.'); return; }
    if ((player.blacksmithRuneStones || 0) < REFINE_TRANSFER_COST) {
        floatFailAt('Need 1 Blacksmith Rune Stone (Diamond shop)');
        return;
    }
    const fromName = transferPlainName(from), toName = transferPlainName(to);
    showGameConfirm('Inherit', `Move +${transferLevel(from)} from ${fromName} to ${toName}? ${toName} goes from +${transferLevel(to)} to +${transferLevel(from)}, and ${fromName} resets to +0. Costs 1 Blacksmith Rune Stone.`, 'Transfer', doRefineTransfer);
}
function doRefineTransfer() {
    const from = transferGearAt(blacksmithTransfer.from), to = transferGearAt(blacksmithTransfer.to);
    if (!from || !to || from.slot !== to.slot || transferLevel(from) <= transferLevel(to) || (player.blacksmithRuneStones || 0) < REFINE_TRANSFER_COST) {
        showFloatNotice('This transfer is no longer possible.');
        blacksmithTransfer = { from: null, to: null };
        blacksmithTransferTarget = 'from';
        renderRefiningUI();
        return;
    }
    player.blacksmithRuneStones -= REFINE_TRANSFER_COST;
    to.refineLevel = transferLevel(from);
    from.refineLevel = 0;
    logMessage(`[Inherit] ${transferPlainName(to)} is now +${to.refineLevel}; ${transferPlainName(from)} reset to +0.`, 'levelup');
    blacksmithTransfer = { from: null, to: null };
    blacksmithTransferTarget = 'from';
    playSfx(SFX.refineSuccess);
    updateUI();
    saveGame();
    renderRefiningUI();
    showFloatNotice('Refinement transferred.');
}
// Elemental forge costs, from the weapon's item level (levelReq):
// Gold = level x 100; Elemental Stones = level / 10 (rounded up, at least 1). Success is a flat 20%.
const FORGE_SUCCESS_RATE = 20;
const FORGE_ELEMENT_COLOR = { fire: '#ef4444', water: '#38bdf8', earth: '#d97706', wind: '#5eead4' };
function forgeItemLevel(gear) { return Math.max(1, Math.floor(Number(gear && gear.levelReq) || 1)); }
// The first elemental forge is free (no Gold, no stone) and always succeeds
// True once the player has ever done an elemental forge (the flag, or any weapon that carries a forged base name)
function elementForgeEverDone() {
    if (player.guide && player.guide.elemForged) return true;
    const all = [...Object.values(player.equipped || {}), ...(player.inventory || [])];
    return all.some(it => it && it.baseName);
}
function elementForgeFree() { return !elementForgeEverDone(); }
function elementForgeCost(gear) { return elementForgeFree() ? 0 : forgeItemLevel(gear) * 100; }
function elementStoneCost(gear) { return elementForgeFree() ? 0 : Math.max(1, Math.ceil(forgeItemLevel(gear) / 10)); }
function elementForgeRate() { return elementForgeFree() ? 100 : FORGE_SUCCESS_RATE; }
function elementForgeCostText(gear) { return elementForgeFree() ? 'FREE' : `${elementForgeCost(gear)} Gold + ${elementStoneCost(gear)} Stone`; }
// The forged weapon's name: "<player name in green> <Element> <base weapon name>"
function forgedWeaponName(gear, el) {
    const esc = (t) => String(t || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const color = FORGE_ELEMENT_COLOR[el] || '#ffffff';
    // Colours come from the fn-* classes in index.html (player green, element colour, base name orange)
    return `<span class="fn-player">${esc((player.name || 'Hero').slice(0, MAX_NAME_LENGTH))}</span> <span class="fn-el fn-el-${el}">${ELEMENTS[el].name}</span> <span class="fn-base">${esc(gear.baseName || gear.name)}</span>`;
}
function blacksmithSetMode(mode) {
    blacksmithMode = mode;
    blacksmithTransferTarget = 'from';
    blacksmithSelectedSlot = null;
    blacksmithTransfer = { from: null, to: null };
    renderRefiningUI();
}
function blacksmithSelectElement(el) {
    blacksmithForgeEl = el;
    if (el) playSfx(SFX.equip); // the element stone goes into the slot
    renderRefiningUI();
}
// Refine success: +0 to +4 always succeed; from +5 the rate drops 15% per level (minimum 10%)
function refineSuccessRate(lv) {
    return lv >= 5 ? Math.max(10, 100 - ((lv - 4) * 15)) : 100;
}
// Rune Stone slot works like an equip slot: click to equip one stone from stock (it leaves the stock), click again to unequip it back to stock
function blacksmithToggleRune() {
    if (blacksmithMode !== 'refine') return; // elemental and transfer modes use this slot for display only
    if (!player.blacksmithRuneEquipped) {
        if ((player.blacksmithRuneStones || 0) < 1) {
            floatFailAt('Need 1 Blacksmith Rune Stone (Diamond shop)');
            return;
        }
        player.blacksmithRuneStones -= 1;
        player.blacksmithRuneEquipped = true;
    } else {
        player.blacksmithRuneStones = (player.blacksmithRuneStones || 0) + 1;
        player.blacksmithRuneEquipped = false;
    }
    playSfx(SFX.equip);
    renderRefiningUI();
    saveGame();
}
function blacksmithSelect(slot) {
    blacksmithSelectedSlot = slot;
    renderRefiningUI();
}
// Return: clears the picked weapon and, in Elemental mode, puts the picked element stone back (nothing is spent until Forge)
function blacksmithCancel() {
    blacksmithSelectedSlot = null;
    blacksmithTransfer = { from: null, to: null };
    blacksmithTransferTarget = 'from';
    if (blacksmithMode === 'elemental') blacksmithForgeEl = null;
    renderRefiningUI();
}
function blacksmithRefineSelected() {
    if (blacksmithMode === 'elemental') { forgeElementOnWeapon(); return; }
    if (blacksmithMode === 'transfer') { transferConfirm(); return; }
    if (!blacksmithSelectedSlot) return;
    refineEquipment(blacksmithSelectedSlot);
}
function renderRuneSlot() {
    const runeEl = document.getElementById('blacksmith-rune-slot');
    const balEl = document.getElementById('bs-rune-balance');
    if (blacksmithMode === 'transfer') {
        // Refine Transfer: the stone held, shown in the middle on an inventory slot (not clickable here)
        if (runeEl) runeEl.innerHTML = `<div style="display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; height:100%; color:#f5e6c4; text-shadow:0 1px 2px #000;"><img src="assets/shop/diamond/blacksmithrunestone.png" alt="" style="width:38px;height:38px;object-fit:contain;"><span style="font-size:12px; font-weight:800; line-height:1.1;">x${player.blacksmithRuneStones || 0}</span></div>`;
        return;
    }
    if (blacksmithMode === 'elemental') {
        // Elemental mode: this slot shows the picked element stone and how many are held
        const stones = player.elementStones || {};
        if (runeEl) {
            const e = blacksmithForgeEl && ELEMENTS[blacksmithForgeEl];
            runeEl.innerHTML = e
                ? `<img src="assets/items/elemental/stone_${blacksmithForgeEl}.webp" alt="" style="width:44px;height:44px;object-fit:contain;">`
                : '<div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; text-align:center;"><span style="opacity:.6; font-size:11px; line-height:1.2;">Pick stone</span></div>';
        }
        if (balEl) {
            const e = blacksmithForgeEl && ELEMENTS[blacksmithForgeEl];
            balEl.textContent = e ? `${e.name} Elemental Stone: ${stones[blacksmithForgeEl] || 0}` : '';
        }
        return;
    }
    const count = player.blacksmithRuneStones || 0;
    const equipped = !!player.blacksmithRuneEquipped;
    if (runeEl) {
        // Equip slot: shows the stone when one is equipped, empty when not
        runeEl.innerHTML = `<div title="${equipped ? 'Rune Stone equipped (click to unequip)' : 'Click to equip a Rune Stone'}" style="width:66px;height:66px;box-sizing:border-box;border:4px solid ${equipped ? '#22c55e' : '#ef4444'};border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.25);"><img src="assets/shop/diamond/blacksmithrunestone.png" alt="" style="width:40px;height:40px;object-fit:contain;"></div>`;
    }
    if (balEl) balEl.innerHTML = `<img src="assets/shop/diamond/blacksmithrunestone.png" alt="" style="width:20px;height:20px;object-fit:contain;vertical-align:middle;"> Rune Stone: ${count}`;
}
function renderBlacksmithSlot() {
    const slotEl = document.getElementById('blacksmith-gear-slot');
    const refineBtn = document.getElementById('bs-refine');
    renderRuneSlot();
    if (blacksmithMode === 'elemental') { renderElementalSlot(slotEl, refineBtn); return; }
    if (!slotEl) return;
    const gear = blacksmithSelectedSlot ? player.equipped[blacksmithSelectedSlot] : null;
    if (!gear) {
        slotEl.innerHTML = '<span style="opacity:.6">Empty</span>';
        if (refineBtn) { refineBtn.disabled = true; refineBtn.style.opacity = '.5'; refineBtn.innerHTML = 'Refine'; refineBtn.classList.remove('guide-flash-link'); }
        const rateEl0 = document.getElementById('bs-success-rate');
        if (rateEl0) rateEl0.textContent = '';
        return;
    }
    const lv = gear.refineLevel || 0;
    // The +level sits in front of the item icon, at the bottom of the box
    slotEl.innerHTML = `<div style="position:relative; z-index:1; display:flex;">${itemIconHTML(gear, 60)}</div>`
        + (lv > 0 ? `<span style="position:absolute; z-index:2; left:50%; bottom:2px; transform:translateX(-50%); font-size:16px; font-weight:900; color:#86efac; text-shadow:0 0 3px #000, 0 1px 3px #000; white-space:nowrap; pointer-events:none;">+${lv}</span>` : '');
    const isMax = lv >= 10;
    const cost = (lv + 1) * 100;
    const rateEl = document.getElementById('bs-success-rate');
    if (rateEl) rateEl.textContent = isMax ? 'MAX LEVEL' : `Success: ${refineSuccessRate(lv)}%`;
    if (refineBtn) {
        refineBtn.disabled = isMax;
        refineBtn.style.opacity = isMax ? '.5' : '1';
        refineBtn.innerHTML = isMax ? 'MAX LEVEL' : (refineIsFree() ? 'Refine FREE' : `Refine ${cost} Gold`);
        refineBtn.style.fontSize = '12px';
        refineBtn.classList.toggle('guide-flash-link', !isMax && refineIsFree());
    }
}

function renderRefiningUI() {
    let container = document.getElementById('refining-slots-container');
    if (!container) return;
    renderBlacksmithChrome();
    if (blacksmithMode === 'elemental') { renderElementalUI(); return; }
    if (blacksmithMode === 'transfer') { renderTransferUI(); return; }
    let scraps = getScrapCount();
    if (blacksmithSelectedSlot && !player.equipped[blacksmithSelectedSlot]) blacksmithSelectedSlot = null;

    container.innerHTML = `
        <div class="p-3 bg-slate-950 rounded-xl border border-amber-500/30 mb-3 flex flex-col gap-2">
            <div class="flex justify-between items-center text-xs">
                <span class="inline-flex items-center gap-1.5"><img src="assets/items/mat_scrap.png" alt="" style="width:20px;height:20px;object-fit:contain;"> Iron Scraps: <strong class="text-slate-200">${scraps}</strong></span>
            </div>
            <div class="flex flex-col gap-1.5 text-xs">
                <div class="flex justify-between items-center gap-2"><span>5 Planks → 1 Iron Scraps <span class="text-slate-400">(${typeof countPlanks === 'function' ? countPlanks() : 0})</span></span><button onclick="smeltPlank()" class="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-lg text-xs cursor-pointer">Smelt</button></div>
                <div class="flex justify-between items-center gap-2"><span>20 Iron Scraps → 1 Ingot <span class="text-slate-400">(${refineOreCount(1)})</span></span><button onclick="smeltMaterial(1)" class="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-lg text-xs cursor-pointer">Smelt</button></div>
                <div class="flex justify-between items-center gap-2"><span>20 Ingots → 1 Bar <span class="text-slate-400">(${refineOreCount(2)})</span></span><button onclick="smeltMaterial(2)" class="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-lg text-xs cursor-pointer">Smelt</button></div>
                <div class="flex justify-between items-center gap-2"><span>10 Bars → 1 Alloy <span class="text-slate-400">(${refineOreCount(3)})</span></span><button onclick="smeltMaterial(3)" class="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-lg text-xs cursor-pointer">Smelt</button></div>
            </div>
        </div>
        <div class="text-[10px] text-slate-400 mb-1">Select gear to refine:</div>
    `;

    let any = false;
    for (let [slot, gear] of Object.entries(player.equipped)) {
        if (!gear || NO_GEAR_SLOTS.includes(slot) || slot === 'potionSlot') continue;
        any = true;
        let currentRefine = gear.refineLevel || 0;
        let isMax = currentRefine >= 10;
        let successRate = refineSuccessRate(currentRefine);
        let costGold = (currentRefine + 1) * 100;
        let selected = blacksmithSelectedSlot === slot;
        container.innerHTML += `
            <div onclick="blacksmithSelect('${slot}')" class="p-3 rounded border cursor-pointer flex justify-between items-center gap-3 ${!blacksmithSelectedSlot && refineIsFree() ? 'guide-flash-link ' : ''}${selected ? 'bg-amber-900/60 border-amber-400' : 'bg-slate-900/80 border-slate-700 hover:border-amber-600'}">
                <div>
                    <span class="font-bold text-amber-300 text-xs inline-flex items-center gap-2">${itemIconHTML(gear, 36)} ${gear.name} ${currentRefine > 0 ? '+' + currentRefine : ''}</span>
                    <span class="text-[10px] text-slate-400 block capitalize">Slot: ${slot} | Success Rate: ${isMax ? 'MAX' : successRate + '%'}</span>
                </div>
                <span class="text-[10px] text-slate-300 whitespace-nowrap">${isMax ? 'MAX LEVEL' : (refineIsFree() ? 'First refine FREE' : costGold + ' Gold + 1 ' + REFINE_ORE_NAMES[refineOreTier(currentRefine + 1)])}</span>
            </div>
        `;
    }
    if (!any) container.innerHTML += '<div class="text-xs text-slate-400">No equipped gear to refine.</div>';
    renderBlacksmithSlot();
}

// The very first refine is free (no Gold, no Refining Stone); until then the gear and Refine button blink
// Menu tabs, left title and right rules for the current Blacksmith mode
function renderBlacksmithChrome() {
    const elemental = blacksmithMode === 'elemental';
    const title = document.getElementById('bs-left-title');
    const rr = document.getElementById('bs-rules-refine');
    const re = document.getElementById('bs-rules-elemental');
    if (rr) rr.style.display = blacksmithMode === 'refine' ? '' : 'none';
    if (re) re.style.display = elemental ? '' : 'none';
    // Refine Transfer lays out its own From -> To slots on the right; the refine and elemental parts are hidden there
    const transfer = blacksmithMode === 'transfer';
    const showEl = (id, on, disp) => { const e = document.getElementById(id); if (e) e.style.display = on ? (disp || '') : 'none'; };
    showEl('bs-transfer-from', transfer, 'flex');
    showEl('bs-transfer-to', transfer, 'flex');
    showEl('bs-transfer-arrow', transfer, 'block');
    showEl('bs-rules-transfer', transfer, 'block');
    showEl('blacksmith-gear-slot', !transfer, 'flex');
    showEl('bs-success-rate', !transfer);
    showEl('blacksmith-rune-slot', true, 'flex');
    showEl('bs-rune-balance', false);
    const listEl = document.getElementById('refining-slots-container');
    if (listEl) { listEl.style.maxHeight = transfer ? '680px' : ''; listEl.style.overflowY = transfer ? 'auto' : ''; }
    ['refine', 'elemental', 'transfer'].forEach(m => {
        const b = document.getElementById('bs-tab-' + m);
        if (!b) return;
        const on = blacksmithMode === m;
        // Same look as the Events page tabs: parchment background; the active tab gets a gold border
        b.style.backgroundColor = 'rgba(214, 190, 140, .5)';
        b.style.color = '#2a1a0e';
        b.style.border = on ? '2px solid #c9a227' : '1px solid #b8945a';
        b.style.boxShadow = 'none';
    });
}

// Which element beats which (each ELEMENTS entry's beats), shown under the stone list
function elementMatchupHTML() {
    const nm = k => `<span class="fn-el fn-el-${k}">${ELEMENTS[k].name}</span>`;
    const rows = ELEMENT_KEYS.map(k => `<div class="flex items-center gap-2 text-xs text-slate-200">${ELEMENTS[k].icon} ${nm(k)} <span class="text-slate-400">beats</span> ${ELEMENTS[ELEMENTS[k].beats].icon} ${nm(ELEMENTS[k].beats)} <b class="text-slate-200">${elPct(getElementMultiplier(k, ELEMENTS[k].beats))}</b></div>`).join('');
    return `<div class="mt-3 p-3 rounded border border-slate-700 bg-slate-900/70">
        <div class="text-[10px] text-slate-400 mb-2"><span>Element matchup:</span></div>
        ${rows}
        <div class="text-[10px] text-slate-400 mt-2"><span>The other way round:</span> <b class="text-slate-200">50%</b> <span>damage</span></div>
        <div class="text-[10px] text-slate-400"><span>Same element:</span> <b class="text-slate-200">25%</b> <span>damage (Earth 100%)</span></div>
    </div>`;
}

// Elemental mode, left window: the equipped weapon to forge and the element stones held
function renderElementalUI() {
    const container = document.getElementById('refining-slots-container');
    if (!container) return;
    const stones = player.elementStones || {};
    const weapon = player.equipped.weapon;
    let html = '<div class="text-[10px] text-slate-400 mb-1">Select the weapon to forge:</div>';
    if (!weapon) {
        html += '<div class="text-xs text-slate-400">No weapon equipped.</div>';
    } else {
        const selected = blacksmithSelectedSlot === 'weapon';
        const current = weapon.element && ELEMENTS[weapon.element] ? ELEMENTS[weapon.element].icon + ' ' + ELEMENTS[weapon.element].name : 'No element';
        html += `
            <div onclick="blacksmithSelect('weapon')" class="p-3 rounded border cursor-pointer flex justify-between items-center gap-3 ${selected ? 'bg-amber-900/60 border-amber-400' : 'bg-slate-900 border-slate-700 hover:border-amber-500/50'}">
                <div>
                    <span class="font-bold text-amber-300 text-xs inline-flex items-center gap-2">${itemIconHTML(weapon, 36)} ${weapon.name}</span>
                    <span class="text-[10px] text-slate-400 block">Current: ${current} | Item Lv ${forgeItemLevel(weapon)}</span>
                </div>
                <span class="text-[10px] text-slate-300 whitespace-nowrap">${elementForgeCostText(weapon)}</span>
            </div>`;
    }
    html += '<div class="text-[10px] text-slate-400 mt-3 mb-1">Select an Elemental Stone:</div>';
    ELEMENT_KEYS.forEach(k => {
        const e = ELEMENTS[k];
        const picked = blacksmithForgeEl === k;
        html += `
            <div onclick="blacksmithSelectElement('${k}')" class="p-3 rounded border cursor-pointer flex justify-between items-center gap-3 ${picked ? 'bg-amber-900/60 border-amber-400' : 'bg-slate-900 border-slate-700 hover:border-amber-500/50'}">
                <span class="font-bold text-xs inline-flex items-center gap-2 ${e.color}"><img src="assets/items/elemental/stone_${k}.webp" alt="" style="width:30px;height:30px;object-fit:contain;"> ${e.name} Elemental Stone</span>
                <span class="text-xs text-slate-200">x${stones[k] || 0}</span>
            </div>`;
    });
    html += elementMatchupHTML();
    container.innerHTML = html;
    renderBlacksmithSlot();
}

// Elemental mode, right window: the weapon slot, the cost, and the Forge button
function renderElementalSlot(slotEl, forgeBtn) {
    const weapon = blacksmithSelectedSlot === 'weapon' ? player.equipped.weapon : null;
    const stones = player.elementStones || {};
    const rateEl = document.getElementById('bs-success-rate');
    if (slotEl) {
        slotEl.innerHTML = weapon ? `${itemIconHTML(weapon, 60)}` : '<span style="opacity:.6">Empty</span>';
    }
    const cost = weapon ? elementForgeCost(weapon) : 0;
    const need = weapon ? elementStoneCost(weapon) : 0;
    if (rateEl) rateEl.textContent = weapon ? `Success: ${elementForgeRate()}% | ${elementForgeFree() ? 'FREE' : `${cost} Gold + ${need} Stone`}` : '';
    if (!forgeBtn) return;
    const el = blacksmithForgeEl;
    let blocked = '';
    if (!weapon) blocked = 'Select a weapon';
    else if (!el) blocked = 'Pick a stone';
    else if ((stones[el] || 0) < need) blocked = `Need ${need} ${ELEMENTS[el].name} stone`;
    else if (weapon.element === el) blocked = 'Already ' + ELEMENTS[el].name;
    else if (player.gold < cost) blocked = 'Not enough Gold';
    forgeBtn.disabled = !!blocked;
    forgeBtn.style.opacity = blocked ? '.5' : '1';
    forgeBtn.innerHTML = blocked ? blocked : `Forge<br>${elementForgeFree() ? 'FREE' : cost + ' Gold'}`;
}

// Forge the picked element stone onto the selected weapon: flat 20% success.
// The Gold and stones are used up either way; a failed forge never loses the weapon.
function forgeElementOnWeapon() {
    const weapon = player.equipped.weapon;
    const el = blacksmithForgeEl;
    if (blacksmithSelectedSlot !== 'weapon' || !weapon) { showFloatNotice('Select a weapon to forge.'); return; }
    if (!el || !ELEMENTS[el]) { showFloatNotice('Pick an Elemental Stone.'); return; }
    if (!player.elementStones) player.elementStones = { fire: 0, wind: 0, earth: 0, water: 0 };
    const cost = elementForgeCost(weapon);
    const need = elementStoneCost(weapon);
    const baseName = weapon.baseName || weapon.name;
    if ((player.elementStones[el] || 0) < need) { showFloatNotice(`Forging needs ${need} ${ELEMENTS[el].name} Elemental Stone.`); return; }
    if (weapon.element === el) { showFloatNotice(`${baseName} is already ${ELEMENTS[el].name}.`); return; }
    if (player.gold < cost) { showFloatNotice(`Forging needs ${cost} Gold.`); return; }
    const freeForge = elementForgeFree();
    const rate = elementForgeRate();
    player.gold -= cost;
    player.elementStones[el] -= need;
    updateQuestProgress('elemref', 1);
    if (freeForge) markGuide('elemForged'); // the free first forge is used up, win or lose
    if (Math.random() * 100 >= rate) {
        playSfx(SFX.refineFail);
        floatFailAt("Failed!");
        logMessage(`[Forge Failed] Forging ${baseName} failed. ${need} ${ELEMENTS[el].name} Elemental Stone(s) and ${cost} Gold are lost; the weapon is safe.`, 'combat');
    } else {
        if (!weapon.baseName) weapon.baseName = weapon.name;
        weapon.element = el;
        weapon.name = forgedWeaponName(weapon, el);
        playSfx(SFX.refineSuccess);
        floatSuccessAt("Success!");
        logMessage(`[Forge] ${baseName} is now ${ELEMENTS[el].name} (${cost} Gold, ${need} ${ELEMENTS[el].name} Elemental Stone).`, 'levelup');
    }
    updateUI();
    renderRefiningUI();
    saveGame();
}

function refineIsFree() { return !(player.guide && player.guide.refine); }

// Refining uses refine materials instead of Refining Stones: Ingot for +1..+4, Bar for +5..+7, Alloy for +8..+10
const REFINE_ORE_NAMES = { 1: 'Ingot', 2: 'Bar', 3: 'Alloy' };
// Refine materials are bag items (stacks), like Iron Scraps
const REFINE_MATERIAL_ITEMS = {
    1: { name: 'Ingot', type: 'material', price: 10, desc: 'Refine material for +1 to +4. 20 Ingots smelt into 1 Bar.', lore: 'Raw iron cooled from the forge. Refines gear from +1 to +4. Smelt 20 into a Bar.' },
    2: { name: 'Bar', type: 'material', price: 100, desc: 'Refine material for +5 to +7. 10 Bars smelt into 1 Alloy.', lore: 'Iron tempered until it rings. Refines gear from +5 to +7. Smelt 10 into an Alloy.' },
    3: { name: 'Alloy', type: 'material', price: 1000, desc: 'Refine material for +8 to +10.', lore: 'A rare blend of metals that holds an edge forever. Refines gear from +8 to +10.' }
};
function refineOreTier(target) { return target <= 4 ? 1 : (target <= 7 ? 2 : 3); }
function countItemByName(name) {
    return (player.inventory || []).reduce((n, s) => n + (s && s.name === name ? (s.qty || 1) : 0), 0);
}
function removeItemByName(name, n) {
    let left = n;
    for (let i = 0; i < (player.inventory || []).length && left > 0; i++) {
        const s = player.inventory[i];
        if (s && s.name === name) {
            const take = Math.min(left, s.qty || 1);
            s.qty = (s.qty || 1) - take;
            left -= take;
            if (s.qty <= 0) player.inventory[i] = null;
        }
    }
}
function refineOreCount(tier) { return countItemByName(REFINE_MATERIAL_ITEMS[tier].name); }
function addRefineOre(tier, m) {
    const tpl = REFINE_MATERIAL_ITEMS[tier];
    if (!placeItemInInventory({ ...tpl, qty: 1 })) {
        logMessage(`[Bag Full] ${m.name} dropped a ${tpl.name}, but the bag is full.`, 'drop');
        return;
    }
    recordStageDrop({ ...tpl, qty: 1 });
    logMessage(`[Refine Drop] ${m.name} dropped ${tpl.name}!`, 'drop');
    showMonsterGroundDrop(m, itemIconHTML(tpl, 48));
}

function refineEquipment(slot) {
    let gear = player.equipped[slot];
    if (!gear) return;
    // Gear without a valid level counts as +0; the level is never below +0
    gear.refineLevel = Math.max(0, Math.floor(Number(gear.refineLevel) || 0));
    if (gear.refineLevel >= 10) return;

    let current = gear.refineLevel;
    const free = refineIsFree();
    let costGold = free ? 0 : (current + 1) * 100;
    const oreTier = refineOreTier(current + 1);
    if (!free && (player.gold < costGold || refineOreCount(oreTier) < 1)) {
        showFloatNotice(`Refining +${current + 1} needs ${costGold} Gold and 1 ${REFINE_ORE_NAMES[oreTier]}.`);
        return;
    }

    if (free) {
        if (!player.guide) player.guide = { lowHp: false, death: false };
        player.guide.refine = true;
    } else {
        player.gold -= costGold;
        removeItemByName(REFINE_MATERIAL_ITEMS[oreTier].name, 1);
    }

    updateQuestProgress('refine', 1);
    let successRate = refineSuccessRate(current);
    if (Math.random() * 100 <= successRate) {
        gear.refineLevel = current + 1;
        playSfx(SFX.refineSuccess);
        floatSuccessAt("Success!");
        logMessage(`[Refine Success] Upgraded ${gear.name} to +${gear.refineLevel}!`, 'levelup');
    } else {
        if (player.blacksmithRuneEquipped) {
            // Rune Stone equipped: the failed refine keeps the level and uses the equipped stone
            player.blacksmithRuneEquipped = false;
            gear.refineLevel = current;
            playSfx(SFX.refineFail);
            floatFailAt("Failed!");
            logMessage(`[Refine Failed] Rune Stone protected ${gear.name} at +${current}.`, 'combat');
        } else {
            // Failure drops the refine level by 1 (never below +0)
            gear.refineLevel = Math.max(Math.min(current, 4), current - 1);
            playSfx(SFX.refineFail);
            floatFailAt("Failed!");
            logMessage(`[Refine Failed] Upgrade failed. ${gear.name} dropped to +${gear.refineLevel}.`, 'combat');
        }
    }

    updateUI();
    renderRefiningUI();
    saveGame();
}

// Refine material smelting chain: 20 Iron Scraps -> 1 Ingot, 20 Ingots -> 1 Bar, 10 Bars -> 1 Alloy
const SMELT_RECIPES = {
    1: { cost: 20, input: 'Iron Scraps', inputItem: null, label: '20 Iron Scraps' },
    2: { cost: 20, input: 'Ingot', label: '20 Ingots' },
    3: { cost: 10, input: 'Bar', label: '10 Bars' }
};
function smeltMaterial(tier) {
    const r = SMELT_RECIPES[tier];
    const target = REFINE_MATERIAL_ITEMS[tier];
    if (!r || !target) return;
    const have = r.input === SCRAP_ITEM.name ? getScrapCount() : countItemByName(r.input);
    if (have < r.cost) { floatFailAt(`Need ${r.cost} ${r.input} to smelt`); return; }
    const inputTpl = r.input === SCRAP_ITEM.name ? SCRAP_ITEM : REFINE_MATERIAL_ITEMS[tier - 1];
    if (r.input === SCRAP_ITEM.name) removeScraps(r.cost); else removeItemByName(r.input, r.cost);
    if (!placeItemInInventory({ ...target, qty: 1 })) {
        placeItemInInventory({ ...inputTpl, qty: r.cost }); // refund the inputs
        showFloatNotice("Inventory is full! Cannot smelt.");
        return;
    }
    logMessage(`[Forge] Smelted 1 ${target.name} from ${r.label}.`, 'levelup');
    updateQuestProgress(/Alloy/i.test(target.name) ? 'alloy' : (/Bar/i.test(target.name) ? 'bar' : 'ingot'), 1);
    // Smelting success: just the word "Smelted" in green bold, with a Confirm button
    floatSuccessAt("Smelted");
    updateUI();
    renderRefiningUI();
    saveGame();
}


// 5 Planks -> 1 Iron Scraps (Blacksmith)
const PLANK_SMELT_COST = 5;
function smeltPlank() {
    if (countPlanks() < PLANK_SMELT_COST) { floatFailAt(`Need ${PLANK_SMELT_COST} Planks to smelt`); return; }
    removeItemByName(PLANK_ITEM.name, PLANK_SMELT_COST);
    if (!addScraps(1)) {
        placeItemInInventory({ ...PLANK_ITEM, qty: PLANK_SMELT_COST }); // refund the Planks
        showFloatNotice("Inventory is full! Cannot smelt.");
        return;
    }
    logMessage(`[Forge] Smelted 1 Iron Scraps from ${PLANK_SMELT_COST} Planks.`, 'levelup');
    floatSuccessAt("Smelted");
    updateUI();
    renderRefiningUI();
    saveGame();
}

const MAX_STACK = 99;

function stackLimit(item) {
    if (!isStackable(item)) return 1;
    if (item.maxStack) return item.maxStack;
    if (item.type === 'potion' || /Potion/.test(item.name || '')) return MAX_STACK;
    if (item.type === 'material') return 50;
    if (item.type === 'chest') return 20;
    return MAX_STACK;
}

function isStackable(item) {
    return !!item && (item.type === 'potion' || item.type === 'material' || item.type === 'chest' || item.stackable === true || /Potion/.test(item.name || ''));
}

// The bag's open slots (the rest of the 63-cell grid is locked)
function openInventory() { return (player.inventory || []).slice(0, bagSlotCount()); }
function countFreeCapacity(newItem) {
    const limit = stackLimit(newItem);
    const stackable = isStackable(newItem);
    let cap = 0;
    for (const s of openInventory()) {
        if (s === null) cap += limit;
        else if (stackable && s.name === newItem.name && isStackable(s)) cap += Math.max(0, stackLimit(s) - (s.qty || 1));
    }
    return cap;
}

// Places an item into the bag, merging into existing stacks first. All-or-nothing.
function placeItemInInventory(newItem) {
    if (!Array.isArray(player.inventory)) player.inventory = new Array(BAG_MAX_SLOTS).fill(null);
    let qty = newItem.qty || 1;
    if (countFreeCapacity(newItem) < qty) return false;

    const stackable = isStackable(newItem);
    const limit = stackLimit(newItem);
    if (stackable) {
        for (const s of openInventory()) {
            if (qty <= 0) break;
            if (s && s.name === newItem.name && isStackable(s)) {
                const add = Math.min(stackLimit(s) - (s.qty || 1), qty);
                if (add > 0) { s.qty = (s.qty || 1) + add; qty -= add; }
            }
        }
    }
    while (qty > 0) {
        const idx = openInventory().findIndex(x => x === null);
        if (idx === -1) break;
        const put = Math.min(limit, qty);
        player.inventory[idx] = { ...newItem, qty: put };
        qty -= put;
    }
    return true;
}

// Map result: every drop of the stage is listed (gear, planks, refine materials, elemental stones)
function recordStageDrop(item) {
    if (stageSummary) stageSummary.items.push(JSON.parse(JSON.stringify(item))); // full copy: the result page shows its icon and detail
}

function addItemToInventory(newItem) {
    recordStageDrop(newItem);
    if (!placeItemInInventory(newItem)) {
        logMessage(`[Inventory Full] ${newItem.name} was discarded.`, 'combat');
        return false;
    }
    const q = newItem.qty || 1;
    logMessage(`[Inventory] Obtained ${newItem.name}${q > 1 ? ' x' + q : ''}!`, 'drop');
    updateUI();
    saveGame();
    return true;
}

const SCRAP_ITEM = { name: "Iron Scraps", type: 'material', price: 2, desc: "Salvaged metal. 20 make an Ingot.", lore: "Bent and broken metal pulled from old gear. Smelt 20 of them into an Ingot at the Blacksmith." };

function getScrapCount() {
    return (player.inventory || []).reduce((n, s) => n + (s && s.name === SCRAP_ITEM.name ? (s.qty || 1) : 0), 0);
}

function addScraps(n) {
    return placeItemInInventory({ ...SCRAP_ITEM, qty: n });
}

function removeScraps(n) {
    let left = n;
    for (let i = 0; i < player.inventory.length && left > 0; i++) {
        const s = player.inventory[i];
        if (s && s.name === SCRAP_ITEM.name) {
            const take = Math.min(left, s.qty || 1);
            s.qty = (s.qty || 1) - take;
            left -= take;
            if (s.qty <= 0) player.inventory[i] = null;
        }
    }
}

// Splits any stack larger than its limit (e.g. from older saves)
function normalizeInventoryStacks() {
    if (!Array.isArray(player.inventory)) return;
    for (let i = 0; i < player.inventory.length; i++) {
        const s = player.inventory[i];
        if (!s || !isStackable(s)) continue;
        const limit = stackLimit(s);
        if ((s.qty || 1) <= limit) continue;
        const overflow = (s.qty || 1) - limit;
        s.qty = limit;
        if (!placeItemInInventory({ ...s, qty: overflow })) {
            logMessage(`[Inventory] Could not fit ${overflow} extra ${s.name}`, 'combat');
        }
    }
}

// Sort the bag by item type. Empty slots stay at the end.
const TYPE_RANK = { weapon: 1, shield: 2, hat: 3, armor: 4, garment: 5, footgear: 6, ring: 7, pet: 8 };
function itemTypeRank(item) {
    if (item.slot) return TYPE_RANK[item.slot] || 50;
    if (item.type === 'potion' || /Potion/.test(item.name || '')) return 60;
    return 70;
}

// Inventory drag and drop: drag an item onto another cell to swap them (same stackable items merge)
let invDragFrom = null;
function invDragStart(e, index) {
    if (!player.inventory[index]) { e.preventDefault(); return; }
    invDragFrom = index;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(index)); } catch (_) {}
}
function invDragOver(e) {
    if (invDragFrom === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
}
function invDrop(e, to) {
    e.preventDefault();
    const from = invDragFrom;
    invDragFrom = null;
    if (from === null || from === to || !Array.isArray(player.inventory)) return;
    const a = player.inventory[from];
    const b = player.inventory[to];
    if (!a) return;
    if (b && a.name === b.name && isStackable(a) && isStackable(b)) {
        const lim = stackLimit(a);
        const total = (a.qty || 1) + (b.qty || 1);
        if (total <= lim) {
            player.inventory[to] = { ...b, qty: total };
            player.inventory[from] = null;
        } else {
            player.inventory[to] = { ...b, qty: lim };
            player.inventory[from] = { ...a, qty: total - lim };
        }
    } else {
        player.inventory[from] = b || null;
        player.inventory[to] = a;
    }
    playSfx(SFX.move);
    updateUI();
    saveGame();
}
function invDragEnd() { invDragFrom = null; }
// Drag an inventory item onto a gear slot to equip it (rings go to the slot dropped on; potions go to the potion slot)
function eqDragOver(e) {
    if (invDragFrom === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
}
function eqDrop(e, slot) {
    e.preventDefault();
    const from = invDragFrom;
    invDragFrom = null;
    if (from === null) return;
    const item = player.inventory[from];
    if (!item) return;
    if (slot === 'potionSlot') {
        if (item.type === 'potion') useInventoryPotion(from);
        else logMessage(`[Equipment] ${item.name} cannot go in the potion slot`, 'winlose');
        return;
    }
    const fits = item.slot === slot || (item.slot === 'ring' && (slot === 'ringLeft' || slot === 'ringRight'));
    if (!fits) {
        logMessage(`[Equipment] ${item.name} cannot be equipped in this slot`, 'winlose');
        return;
    }
    if (executeEquipItem(from, slot)) closeInvDetail();
}


function sortInventory(key) {
    const [field, dir] = String(key || 'type_asc').split('_');
    const sign = dir === 'desc' ? -1 : 1;
    const valueOf = {
        type: it => itemTypeRank(it),
        level: it => it.levelReq || 0,
        rarity: it => it.rarity || 0
    }[field] || (() => 0);
    const items = player.inventory.filter(Boolean);
    items.sort((a, b) =>
        ((b.favorite ? 1 : 0) - (a.favorite ? 1 : 0)) ||
        ((valueOf(a) - valueOf(b)) * sign) ||
        a.name.localeCompare(b.name));
    player.inventory = [...items, ...new Array(BAG_MAX_SLOTS - items.length).fill(null)];
    playSfx(SFX.move);
    logMessage(`[Inventory] Sorted by ${field} (${dir === 'desc' ? 'high to low' : 'low to high'}). Locked first.`, 'drop');
    updateUI();
    saveGame();
}

function unequipPotionSlot() {
    const ps = player.equipped.potionSlot;
    if (!ps || !ps.name) return;
    if ((ps.qty || 0) > 0) {
        if (!placeItemInInventory({ ...ps, qty: ps.qty })) {
            showFloatNotice("Inventory is full! Make room before unequipping potions.");
            return;
        }
        logMessage(`[Potion] Unequipped ${ps.name} x${ps.qty}`, 'drop');
    }
    player.equipped.potionSlot = { name: "", type: "potion", heal: 0, qty: 0, desc: "" };
    updateUI();
    saveGame();
}

function unequipItem(slotName) {
    if (slotName === 'potionSlot') { unequipPotionSlot(); return; }
    let item = player.equipped[slotName];
    if (!item) return;

    if (!Array.isArray(player.inventory)) player.inventory = new Array(BAG_MAX_SLOTS).fill(null);
    let emptyIdx = player.inventory.findIndex(s => s === null);
    if (emptyIdx === -1) {
        showFloatNotice("Inventory is full!");
        return;
    }

    player.inventory[emptyIdx] = { ...item };
    player.equipped[slotName] = null;
    logMessage(`[Equipment] Unequipped ${item.name}`, 'drop');
    updateUI();
    saveGame();
}

const STAT_LABELS = { atk: 'ATK', matk: 'MATK', def: 'DEF', hp: 'HP', flee: 'FLEE', hit: 'HIT', aspd: 'ASPD', crit: 'CRIT', block: 'Block', mdef: 'MDEF', armor: 'ARMOR', atkPct: 'ATK%' };

function formatStatLine(key, val) {
    const pct = key === 'crit' || key === 'block' || key === 'atkPct' || key.startsWith('res_');
    const label = key.startsWith('res_') ? `${ELEMENTS[key.slice(4)] ? ELEMENTS[key.slice(4)].name : key} Res` : (STAT_LABELS[key] || key.toUpperCase());
    return `${label} ${val >= 0 ? '+' : ''}${val}${pct ? '%' : ''}`;
}

// Class icon for a monster role (melee, tank, range, healer, mage)
const ROLE_ICONS = { melee: '⚔️', tank: '🛡️', range: '🏹', healer: '💚', mage: '🔮' };
function roleIconOf(m) {
    if (!m) return '';
    const r = typeof roleOf === 'function' ? roleOf(m) : (m.role || 'melee');
    return ROLE_ICONS[r] || '';
}

function elemTagHTML(m) {
    if (!m) return '';
    const role = roleIconOf(m);
    const e = m.element && ELEMENTS[m.element] ? ELEMENTS[m.element] : null;
    if (!role && !e) return '';
    const parts = [role, e ? e.icon : '', e ? e.name : ''].filter(Boolean).join(' ');
    return `<span class="${e ? e.color : 'text-slate-300'} text-[10px] font-bold">${parts}</span>`;
}

function elemIconText(item) {
    return (item && item.element && ELEMENTS[item.element]) ? ` ${ELEMENTS[item.element].icon}` : '';
}

// Inventory picture: gear by slot, consumables by type
const ITEM_SLOT_EMOJI = { weapon: '⚔️', shield: '🛡️', armor: '🥋', garment: '🧣', footgear: '👢', hat: '🎩', ring: '💍', pet: '🐾' };
const ITEM_TYPE_EMOJI = { guide: '📖', potion: '🧪', chest: '🎁', material: '🪨', pet: '🐾', resurrection: '✨', vip: '👑', service: '🛠️', skill_reset: '📜' };
// Inventory icons (PNG, transparent) for consumables and materials; other items keep the emoji
const ITEM_ICON_RULES = [
    [/Pet Box/, 'assets/shop/diamond/silverchest.png'],
    [/Costume Box/, 'assets/shop/diamond/copperchest.png'],
    [/Orange (Stray )?Cat( Pet)?|Support Slime Pet/, 'assets/shop/diamond/ocatpet_q85.webp'],
    [/Midnight Stray Cat/, 'assets/pet/blackcat/icon_q85.webp?v=2'],
    [/Minor Healing Potion/, 'potion_minor'],
    [/Medium Healing Potion/, 'potion_med'],
    [/Large Healing Potion/, 'potion_large'],
    [/Resurrection Potion/, 'potion_res'],
    [/Copper Chest/, 'assets/shop/diamond/copperchest.png'],
    [/Silver Chest/, 'assets/shop/diamond/silverchest.png'],
    [/Gold Chest/, 'assets/shop/diamond/goldchest.png'],
    [/Refining Stone/, 'mat_refining'],
    [/^Ingot$/, 'assets/items/mat_ingot_q85.webp'],
    [/^Bar$/, 'assets/items/mat_bar_q85.webp'],
    [/^Alloy$/, 'assets/items/mat_alloy_q85.webp'],
    [/^Plank$/, 'assets/items/mat_plank_q85.webp'],
    [/^Pet Ticket$/, 'assets/items/mat_petticket_q85.webp'],
    [/^Costume Ticket$/, 'assets/items/mat_costumeticket_q85.webp'],
    [/Iron Scraps/, 'mat_scrap'],
    [/Skill Reset/, 'scroll_skillreset'],
    [/Worn Iron Sword/, 'gear_sword'],
    [/Leather Boots/, 'gear_boots'],
    [/Apprentice Ring/, 'gear_ring'],
    [/Wooden Buckler/, 'gear_buckler'],
    [/Iron Cuirass/, 'gear_cuirass'],
    [/Mossbloom Cap/, 'gear_mossbloomcap'],
    [/Cotton Cloak/, 'gear_cloak'],
    // Level 10 gear icons
    [/Iron Ring/, 'gear_lv10_ring'],
    [/Steel Broadsword/, 'gear_lv10_sword'],
    [/Iron Vanguard Shield/, 'gear_lv10_shield'],
    [/Steel Plate Armor/, 'gear_lv10_armor'],
    [/Chain Mail Mantle/, 'gear_lv10_cloak'],
    [/Armored Greaves/, 'gear_lv10_boots'],
    [/Iron Helm/, 'gear_lv10_helm'],
    [/Magma Horn Helm/, 'gear_lv10_boss'],
    // Level 20 gear icons
    [/Ring of Swiftness/, 'gear_lv20_ring'],
    [/Commander Blade/, 'gear_lv20_sword'],
    [/Royal Aegis/, 'gear_lv20_shield'],
    [/Mithril Cuirass/, 'gear_lv20_armor'],
    [/Valkyrie Cloak/, 'gear_lv20_cloak'],
    [/Knight Striders/, 'gear_lv20_boots'],
    [/Knight Helm/, 'gear_lv20_helm'],
    [/Pharaoh's Gold Crown/, 'gear_lv20_boss'],
    // Level 30 gear icons
    [/Eagle Ring/, 'gear_lv30_ring'],
    [/Excalibur Fragment/, 'gear_lv30_sword'],
    [/Shield of Asgard/, 'gear_lv30_shield'],
    [/Divine Armor of Valhalla/, 'gear_lv30_armor'],
    [/Winged Shroud/, 'gear_lv30_cloak'],
    [/Boots of Swift Retribution/, 'gear_lv30_boots'],
    [/Winged Helm/, 'gear_lv30_helm'],
    [/Abyssal Coral Crown/, 'gear_lv30_boss'],
    // Level 40 gear icons
    [/Titan Ring/, 'gear_lv40_ring'],
    [/Solar Blade/, 'gear_lv40_sword'],
    [/Aegis of Light/, 'gear_lv40_shield'],
    [/Solar Plate/, 'gear_lv40_armor'],
    [/Solar Mantle/, 'gear_lv40_cloak'],
    [/Solar Greaves/, 'gear_lv40_boots'],
    [/Solar Crown/, 'gear_lv40_helm'],
    [/Cracked Halo Crown/, 'gear_lv40_boss'],
    // Level 50 gear icons
    [/Ring of Odin/, 'gear_lv50_ring'],
    [/Blade of Asgard/, 'gear_lv50_sword'],
    [/Ultimate Aegis/, 'gear_lv50_shield'],
    [/Armor of the Gods/, 'gear_lv50_armor'],
    [/Shroud of Eternity/, 'gear_lv50_cloak'],
    [/Striders of Odin/, 'gear_lv50_boots'],
    [/Helm of Odin/, 'gear_lv50_helm'],
    [/Worldshell Helm/, 'gear_lv50_boss'],
    // Level 60 gear icons
    [/Ring of Jotun Frost/, 'gear_lv60_ring'],
    [/Jotun Ice Sword/, 'gear_lv60_sword'],
    [/Jotun Rime Shield/, 'gear_lv60_shield'],
    [/Jotun Fur Armor/, 'gear_lv60_armor'],
    [/Jotun Snow Cloak/, 'gear_lv60_cloak'],
    [/Jotun Ice Striders/, 'gear_lv60_boots'],
    [/Jotun Helm/, 'gear_lv60_helm'],
    [/Icicle Crown of Hrym/, 'gear_lv60_boss'],
    // Level 70 gear icons
    [/Ring of the Valkyrie/, 'gear_lv70_ring'],
    [/Einherjar Blade/, 'gear_lv70_sword'],
    [/Valkyrie Bulwark/, 'gear_lv70_shield'],
    [/Valkyrie Plate/, 'gear_lv70_armor'],
    [/Valkyrie Wing Mantle/, 'gear_lv70_cloak'],
    [/Valkyrie Greaves/, 'gear_lv70_boots'],
    [/^Valkyrie Helm$/, 'gear_lv70_helm'],
    [/Black Feather Valkyrie Helm/, 'gear_lv70_boss'],
    // Level 80 gear icons
    [/Ring of Muspel Ember/, 'gear_lv80_ring'],
    [/Muspel Flame Blade/, 'gear_lv80_sword'],
    [/Muspel Ember Shield/, 'gear_lv80_shield'],
    [/Muspel Forged Plate/, 'gear_lv80_armor'],
    [/Muspel Ash Cloak/, 'gear_lv80_cloak'],
    [/Muspel Ember Boots/, 'gear_lv80_boots'],
    [/Muspel Crown/, 'gear_lv80_helm'],
    [/Burning Stone Crown/, 'gear_lv80_boss'],
    // Level 90 gear icons
    [/Ring of Hel/, 'gear_lv90_ring'],
    [/Hel Bone Blade/, 'gear_lv90_sword'],
    [/Hel Grave Shield/, 'gear_lv90_shield'],
    [/Hel Death Plate/, 'gear_lv90_armor'],
    [/Hel Shroud/, 'gear_lv90_cloak'],
    [/Hel Walkers/, 'gear_lv90_boots'],
    [/Hel Helm/, 'gear_lv90_helm'],
    [/Hel's Bone Crown/, 'gear_lv90_boss'],
    // Level 99 gear icons
    [/Dusk Oath Ring/, 'gear_lv99_ring'],
    [/Dusk Reaper Blade/, 'gear_lv99_sword'],
    [/Dusk Ward Shield/, 'gear_lv99_shield'],
    [/Dusk Titan Plate/, 'gear_lv99_armor'],
    [/Dusk Veil Cloak/, 'gear_lv99_cloak'],
    [/Dusk Walkers/, 'gear_lv99_boots'],
    [/Dusk Crown/, 'gear_lv99_helm'],
    [/Starlight Void Crown/, 'gear_lv99_boss']
];
// Chest icon (small chest art) for a chest type: 'copper', 'silver' or 'gold'
function chestIconHTML(chestType, size = 64) {
    const t = ['copper', 'silver', 'gold', 'costume', 'pet'].includes(chestType) ? chestType : 'copper';
    const file = (t === 'costume' || t === 'pet') ? `${t}icon_q85.webp?v=${CHEST_ART_VER}` : `${t}csmall_q85.webp`; // costume and pet have their own item icons
    return `<img src="assets/chest/${t}/${file}" alt="${t} chest" style="width:${size}px;height:${Math.round(size * 0.8)}px;object-fit:contain;" />`;
}
// MATK ("Arcane") weapons get a purple glow and a small "M" badge, so they stand apart from the ATK version
function itemIconHTML(item, size = 70) {
    const inner = itemIconInnerHTML(item, size);
    if (!item || item.slot !== 'weapon' || !(item.weaponKind === 'matk' || (item.stats && item.stats.matk))) return inner;
    return `<span class="matk-icon" style="width:${size}px;height:${size}px;">${inner}<span class="matk-badge">M</span></span>`;
}
function itemIconInnerHTML(item, size = 70) {
    const rule = item && item.name ? ITEM_ICON_RULES.find(r => r[0].test(item.name)) : null;
    if (rule) {
        const src = rule[1].includes('/') ? rule[1] : `assets/items/${rule[1]}.png`; // full path, or an items-folder name
        return `<img src="${src}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;" />`;
    }
    if (item && item.type === 'chest' && item.chestType) return chestIconHTML(item.chestType, size);
    if (item && item.type === 'estone' && item.icon) return `<img src="${item.icon}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;" />`;
    // A costume taken from an older save may hold a retired icon path: use the current icon from the costume list
    const costumeTpl = item && item.costumeId ? COSTUME_BOX_POOL.find(c => c.costumeId === item.costumeId) : null;
    const costumeSrc = (costumeTpl && costumeTpl.icon) || (item && item.icon);
    if (item && item.costumeId && costumeSrc) return `<img src="${costumeSrc}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;" />`;
    return `<span style="font-size:${Math.round(size * 0.63)}px;line-height:1;">${itemEmoji(item)}</span>`;
}
function itemEmoji(item) {
    if (!item) return '';
    if (item.slot && ITEM_SLOT_EMOJI[item.slot]) return ITEM_SLOT_EMOJI[item.slot];
    if (item.type && ITEM_TYPE_EMOJI[item.type]) return ITEM_TYPE_EMOJI[item.type];
    return '📦';
}

function elementDetailHTML(el) {
    const e = ELEMENTS[el];
    if (!e) return '';
    const weakKey = Object.keys(ELEMENTS).find(k => ELEMENTS[k].beats === el);
    const nm = k => `<span class="fn-el fn-el-${k}">${ELEMENTS[k].name}</span>`;
    // Damage this element deals: strong vs its target, weak vs the element that beats it, and vs itself
    return `<span class="el-line">${e.icon} ${nm(el)} element: ${elPct(getElementMultiplier(el, e.beats))} vs ${nm(e.beats)}, ${elPct(getElementMultiplier(el, weakKey))} vs ${nm(weakKey)}, ${elPct(getElementMultiplier(el, el))} vs ${nm(el)}</span>`;
}

function buffsDetailHTML(buffs, debuffs) {
    const up = (buffs || []).map(b => {
        const tier = RARITY_INFO[b.tier] || RARITY_INFO[1];
        // Inline colour so the detail panel's forced text colours do not hide the rarity colour
        const hex = { 1: '#cbd5e1', 2: '#34d399', 3: '#60a5fa', 4: '#c084fc', 5: '#fbbf24' }[b.tier] || '#cbd5e1';
        return `<div>• ${b.desc} <span class="text-[9px]" style="color:${hex} !important">[Tier ${b.tier} ${tier.name}]</span></div>`;
    }).join('');
    const down = (debuffs || []).map(d => `<div class="text-red-400">▾ ${d.desc}</div>`).join('');
    if (!up && !down) return '<span class="text-slate-500">No buffs</span>';
    return up + down;
}

function setInfoHTML(setKey, activeOnly = false) {
    const def = SET_DATA[setKey];
    if (!def) return '';
    const have = getSetBonuses().counts[setKey] || 0;
    const reached = def.bonuses.filter(bn => have >= bn.pieces);
    const best = reached[reached.length - 1];
    if (activeOnly && !best) return '';
    const rows = def.bonuses.filter(bn => !activeOnly || bn === best).map(bn => {
        const on = bn === best;
        const sub = !on && have >= bn.pieces ? ' (replaced)' : '';
        // Activated tier is green; tiers not reached (or replaced by a higher tier) stay neutral
        return `<div class="${on ? 'font-semibold set-green' : 'text-slate-400'}" ${on ? 'style="color:#4ade80 !important"' : ''}>(${bn.pieces} pcs) ${bn.desc}${sub}</div>`;
    }).join('');
    return `<div class="p-2 rounded-lg border ${have > 0 ? 'border-amber-500/40' : 'border-slate-800'} bg-slate-950/60 flex flex-col gap-1 text-[10px]">
        <span class="font-bold ${have > 0 ? 'set-green' : 'text-slate-400'}" ${have > 0 ? 'style="color:#4ade80 !important"' : ''}>${def.name}: ${have} / ${def.pieces} equipped</span>${rows}</div>`;
}

function renderSetBonusPanel() {
    const c = document.getElementById('set-bonus-panel');
    if (!c) return;
    const html = Object.keys(SET_DATA).map(k => setInfoHTML(k, true)).filter(Boolean).join('');
    c.innerHTML = html || '<span class="text-[10px] text-slate-500">No set bonus active.</span>';
}

// Total value per stat for an item: base + buffs + debuffs
function effectiveStats(item) {
    const m = {};
    if (!item) return m;
    for (const k in (item.stats || {})) m[k] = (m[k] || 0) + item.stats[k];
    (item.buffs || []).forEach(b => { m[b.stat] = (m[b.stat] || 0) + b.value; });
    (item.debuffs || []).forEach(d => { m[d.stat] = (m[d.stat] || 0) + d.value; });
    return m;
}

function gearCardHTML(item, label) {
    if (!item || !item.name) {
        return `<div class="flex-1 min-w-0 p-2 rounded-lg border border-dashed border-slate-700 text-slate-500 text-[10px] text-center flex flex-col justify-center gap-1">
            <span class="uppercase tracking-wider">${label}</span><span>Nothing equipped</span></div>`;
    }
    const r = RARITY_INFO[item.rarity] || RARITY_INFO[1];
    const stats = Object.entries(item.stats || {}).map(([k, v]) => `<div class="text-slate-200">${formatStatLine(k, v)}</div>`).join('') || '<div class="text-slate-500">No base stats</div>';
    const buffs = (item.buffs || []).map(b => `<div class="${(RARITY_INFO[b.tier] || RARITY_INFO[1]).text}">• ${b.desc}</div>`).join('');
    const debuffs = (item.debuffs || []).map(d => `<div class="text-red-400">▾ ${d.desc}</div>`).join('');
    // Selected and Equipped cards each have their own background colour
    const bg = label === 'Selected' ? 'bg-sky-900/50 border border-sky-600/60' : 'bg-amber-900/40 border border-amber-700/60';
    return `<div class="flex-1 min-w-0 p-2 rounded-lg ${bg} flex flex-col gap-1 text-[10px]">
        <span class="text-[9px] uppercase tracking-wider text-slate-500">${label}</span>
        <span class="font-bold ${r.text} break-words">${item.name}${item.refineLevel > 0 ? ' +' + item.refineLevel : ''}</span>
        <span class="${r.text}">${r.name} · R${item.rarity}</span>
        ${item.element && ELEMENTS[item.element] ? `<span class="text-cyan-300">${ELEMENTS[item.element].icon} <span class="fn-el fn-el-${item.element}">${ELEMENTS[item.element].name}</span></span>` : ''}
        ${stats}${buffs}${debuffs}
    </div>`;
}

// The gear this item would replace: rings compare with whichever ring slot is worn
function equippedForCompare(item) {
    if (item.slot === 'ring') return player.equipped.ringLeft || player.equipped.ringRight;
    return player.equipped[item.slot];
}
function compareHTML(selected, equipped) {
    // Compare table in the Item Details draft style: Stat | This item | Equipped | Diff
    const s = effectiveStats(selected);
    const e = effectiveStats(equipped);
    const keys = [...new Set([...Object.keys(s), ...Object.keys(e)])];
    const fmt = v => (v > 0 ? '+' : '') + v;
    const rows = keys.map(k => {
        const now = s[k] || 0, eq = e[k] || 0, d = now - eq;
        const cls = d > 0 ? 'up' : d < 0 ? 'down' : 'zero';
        const diff = d === 0 ? '0' : (d > 0 ? '+' : '') + d;
        return `<div class="dd-cmp-row"><span class="dd-cmp-label">${STAT_LABELS[k] || k.toUpperCase()}</span>`
            + `<span class="dd-cmp-now">${fmt(now)}</span><span class="dd-cmp-eq">${equipped ? fmt(eq) : '—'}</span>`
            + `<span class="dd-cmp-delta ${cls}">${diff}</span></div>`;
    }).join('');
    if (!rows) return `<div class="dd-cmp"><div class="dd-cmp-note">No stats to compare</div></div>`;
    const eqName = equipped && equipped.name ? equipped.name : 'Nothing equipped';
    const head = `<div class="dd-cmp-head"><span>Stat</span><span>This item</span><span class="dd-cmp-eqhead">Equipped<br><small>${eqName}</small></span><span>Diff</span></div>`;
    return `<div class="dd-cmp">
        ${head}${rows}
    </div>`;
}

// Close button in the top-right corner of gear detail windows, same graphic as the character page return button
function closeCornerHTML() {
    return `<button onclick="closeModal()" class="gear-close absolute top-3 right-3 p-0 border-0 bg-transparent cursor-pointer" style="width:66px;height:67px;">`
        + `<img class="ret-normal" src="assets/cha/button/returnbuttonsmall_q85.webp" alt="Close" style="width:66px;height:67px;">`
        + `<img class="ret-press" src="assets/cha/button/returnbuttonpresssmall_q85.webp" alt="" style="display:none;width:66px;height:67px;">`
        + `</button>`;
}

// Equipment: only the header, requirements, set info and the comparison window (no duplicate stat list)
function closeInvDetail() {
    const panel = document.getElementById('inv-detail-panel');
    if (panel) { panel.style.display = 'none'; panel.innerHTML = ''; }
    window.invDetailIndex = null;
    window.invDetailKey = null;
    markInvSelected();
}
// Gold border on the clicked bag cell (the one whose detail panel is open)
function markInvSelected() {
    document.querySelectorAll('#inventory-grid > [data-idx]').forEach(el => {
        el.classList.toggle('inv-selected', Number(el.dataset.idx) === window.invDetailIndex);
    });
    document.querySelectorAll('#equipment-slots-container [data-eq]').forEach(el => {
        el.classList.toggle('inv-selected', window.invDetailKey === 'eq:' + el.dataset.eq);
    });
}
// True when the detail window is open for this gear ('inv:<index>' or 'eq:<slot>'); clicking it again closes the window
function isDetailOpen(key) {
    const panel = document.getElementById('inv-detail-panel');
    return !!panel && panel.style.display !== 'none' && window.invDetailKey === key;
}
// Rarity tag (R1..R5 in the rarity color) and the base level requirement (green when met, red when not)
function reqLevelHTML(item, levelReq) {
    const rarity = RARITY_INFO[item.rarity];
    const req = levelReq || 1;
    const ok = (player.baseLv || 1) >= req;
    return `<span class="${rarity ? rarity.text : 'text-slate-300'} font-bold text-[11px]">R${item.rarity}</span>` +
        `<span class="${ok ? 'text-emerald-400' : 'text-red-400'} font-bold text-[11px]">, Requires Base Lv. ${req}</span>`;
}
// Combat result: a dropped item's detail, in a window above the result (same body as the inventory detail)
function showResultItemDetail(index) {
    const item = stageSummary && stageSummary.items ? stageSummary.items[index] : null;
    if (!item) return;
    let ov = document.getElementById('result-item-detail');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'result-item-detail';
        ov.style.cssText = 'position:fixed; inset:0; z-index:80; display:none; align-items:center; justify-content:center; background:rgba(2,6,23,.6); padding:16px;';
        ov.onclick = () => closeResultItemDetail();
        document.body.appendChild(ov);
    }
    // Same layout and colours as the inventory item detail (ddFill), in a card on the result overlay
    ov.innerHTML = '<div id="result-item-detail-panel" class="art-panel dd-skin" onclick="event.stopPropagation()" style="position:relative; width:756px; max-width:95vw; max-height:90vh; overflow-y:auto; background-color:#111a2c !important; border:2px solid #26344f !important; border-radius:16px; padding:24px 26px; box-shadow:none; text-align:left;"></div>';
    const card = document.getElementById('result-item-detail-panel');
    const isEquip = !!item.slot;
    const isPotion = item.type === 'potion';
    const rarity = RARITY_INFO[item.rarity];
    const kind = isEquip ? item.slot : (isPotion ? 'Consumable' : 'Item');
    const title = (item.favorite ? '★ ' : '') + item.name + (item.refineLevel > 0 ? ` +${item.refineLevel}` : '');
    const canSell = !NO_GEAR_SLOTS.includes(item.slot) && !item.noSell;
    ddFill(card, {
        close: 'closeResultItemDetail()',
        icon: itemIconHTML(item, 80),
        source: itemSourceHTML(item),
        name: title,
        meta: `${kind} · ${rarity ? rarity.name : ''}${isEquip ? ` · Requires Lv ${item.levelReq || 1}` : ''}`,
        tier: item.rarity, // name and icon frame use the gear tier colour
        stats: isPotion ? `<span>Restores ${potionHealText(item)} · Qty ${item.qty || 1}</span>` : '',
        compare: isEquip && !NO_GEAR_SLOTS.includes(item.slot) ? compareHTML(item, equippedForCompare(item)) : '',
        lore: !isEquip ? (item.lore || item.desc || '') : '',
        price: '',
        secondary: iconActionButtons(item, isEquip, canSell, `resultSalvageItem(${index})`, `resultSellItem(${index})`),
        rowRight: true
    });
    // one close id only: the inventory panel owns #inv-detail-close
    card.innerHTML = card.innerHTML.replace('id="inv-detail-close"', 'id="result-detail-close"');
    ov.style.display = 'flex';
}
function closeResultItemDetail() {
    const ov = document.getElementById('result-item-detail');
    if (ov) { ov.style.display = 'none'; ov.innerHTML = ''; }
}
// Salvage and Sell as the same round picture buttons as Salvage All / Sell All (inventory detail and combat result)
function iconActionButtons(item, isEquip, canSell, salvageCall, sellCall) {
    const out = [];
    // Costume and pet salvage shows the ticket pictures; gear keeps the Salvage All pictures
    const salvageImg = item && (item.slot === 'costume' || item.slot === 'pet')
        ? `<img class="cb-normal" src="assets/cha/button/btn_ticket_q85.webp" alt=""><img class="cb-press" src="assets/cha/button/btn_ticketpress_q85.webp" alt="">`
        : `<img class="cb-normal" src="assets/cha/page/btn_salvageall_q85.webp" alt=""><img class="cb-press" src="assets/cha/page/btn_salvageallpress_q85.webp" alt="">`;
    const sellImg = `<img class="cb-normal" src="assets/cha/page/btn_sellall_q85.webp" alt=""><img class="cb-press" src="assets/cha/page/btn_sellallpress_q85.webp" alt="">`;
    if (isEquip && !item.favorite && (!NO_GEAR_SLOTS.includes(item.slot) || (salvageCall && salvageCall.indexOf('salvage') >= 0))) {
        const rw = salvageRewardOf(item);
        const short = rw.tpl === SCRAP_ITEM ? `+${rw.qty} Scrap` : `+1 ${rw.tpl.name}`; // full name: "+1 Costume Ticket" / "+1 Pet Ticket"
        out.push(`<span style="display:inline-flex; flex-direction:column; align-items:center; gap:2px;"><button onclick="${salvageCall}" class="inv-icon-btn" title="Salvage for ${salvageRewardText(item)}" aria-label="Salvage for ${salvageRewardText(item)}">${salvageImg}</button><span style="font-size:10px; font-weight:700; color:#fde68a; white-space:nowrap;">${short}</span></span>`);
    }
    if (canSell && !item.favorite) out.push(`<button onclick="${sellCall}" class="inv-icon-btn" title="Sell for ${getSellPrice(item)} Gold" aria-label="Sell">${sellImg}</button>`);
    return out;
}
// The result card shows a copy of the item; find the same item in the bag before selling or salvaging it
function resultItemBagIndex(item) {
    const key = JSON.stringify({ ...item, qty: 1 });
    return player.inventory.findIndex(it => it && JSON.stringify({ ...it, qty: 1 }) === key);
}
function resultSellItem(index) {
    const item = stageSummary && stageSummary.items ? stageSummary.items[index] : null;
    if (!item) return;
    const bag = resultItemBagIndex(item);
    if (bag < 0) { showFloatNotice("This item is no longer in your bag."); closeResultItemDetail(); return; }
    sellInventoryItem(bag, closeResultItemDetail, closeResultItemDetail); // back to the combat result once sold or cancelled
}
function resultSalvageItem(index) {
    const item = stageSummary && stageSummary.items ? stageSummary.items[index] : null;
    if (!item) return;
    const bag = resultItemBagIndex(item);
    if (bag < 0) { showFloatNotice("This item is no longer in your bag."); closeResultItemDetail(); return; }
    salvageEquipmentItem(bag, closeResultItemDetail, closeResultItemDetail); // back to the combat result once salvaged or cancelled
}

// Shared item detail body (inventory detail and the combat result's item detail use it)
function itemDetailBodyHTML(item) {
    const isEquip = !!item.slot;
    const isPotion = item.type === 'potion';
    const rarity = RARITY_INFO[item.rarity];
    const kind = isEquip ? item.slot : (isPotion ? 'Consumable' : 'Item');
    let body = '<div class="char-detail-2x flex flex-col gap-2 text-left text-xs">';
    body += `<div class="flex justify-between items-center">
        <span>${rarity ? reqLevelHTML(item, isEquip ? item.levelReq : 0) : ''}</span>
        <span class="text-[10px] text-slate-400 capitalize">${item.favorite ? '<span class="text-yellow-300 font-bold">★ Locked</span> · ' : ''}${kind}</span></div>`;
    if (isEquip && item.element) body += `<span class="text-[11px]">${elementDetailHTML(item.element)}</span>`;
    if (!isEquip && (item.lore || item.desc)) body += `<p class="text-[11px] text-slate-400">${item.lore || item.desc}</p>`;
    if (isPotion) body += `<span class="text-[11px] text-emerald-300">Restores ${potionHealText(item)} · Qty ${item.qty || 1}</span>`;
    if (item.setName) body += setInfoHTML(item.setName);
    if (isEquip && !NO_GEAR_SLOTS.includes(item.slot)) {
        body += compareHTML(item, equippedForCompare(item));
    } else if (isEquip && item.stats) {
        body += `<div class="p-2 rounded-lg bg-slate-950/60 border border-slate-800 flex flex-col gap-0.5">` +
            Object.entries(item.stats).map(([k, v]) => `<span class="text-slate-200">${formatStatLine(k, v)}</span>`).join('') + `</div>`;
    }
    if (item.slot === 'costume' && COSTUME_ALL_STAT[item.rarity]) {
        body += `<div class="p-2 rounded-lg bg-slate-950/60 border border-slate-800 flex flex-col gap-0.5">
            <span class="text-slate-200">+${COSTUME_ALL_STAT[item.rarity]} to all stats while worn</span></div>`;
    }
    body += '</div>';

    return body;
}
// Item detail layout shared by inventory, equipped gear and shop (the "Item Details" draft style)
// "Where it drops from" block for item detail panels
// Where an item comes from: short lines shown in a small box when the Source button is tapped
function itemShopLabel(item) {
    const hit = (list) => (list || []).some(s => s && (s.id === item.id || s.name === item.name));
    const shops = [
        typeof DIAMOND_SHOP_ITEMS !== 'undefined' ? DIAMOND_SHOP_ITEMS : [],
        typeof GOLD_SHOP_CONSUMABLES !== 'undefined' ? GOLD_SHOP_CONSUMABLES : [],
        typeof SHOP_ITEMS !== 'undefined' ? SHOP_ITEMS : []
    ];
    return shops.some(hit) ? 'Shop' : null;
}
function itemSourceLines(item) {
    if (!item || !item.name) return [];
    const lines = [];
    if (item.name === SCRAP_ITEM.name) return ['Salvage gear'];
    if (item.name === PLANK_ITEM.name) return ['Drop from monster'];
    if (item.name === REFINE_MATERIAL_ITEMS[1].name) return ['Smelt 20 Iron Scraps', 'Drop from monster'];
    if (item.name === REFINE_MATERIAL_ITEMS[2].name) return ['Smelt 20 Ingots', 'Drop from monster'];
    if (item.name === REFINE_MATERIAL_ITEMS[3].name) return ['Smelt 10 Bars', 'Drop from boss'];
    if (item.type === 'estone') {
        const sh = itemShopLabel(item); if (sh) lines.push(sh);
        lines.push('Drop from boss');
    } else if (item.dropOnly && item.slot === 'hat' && item.boss) {
        lines.push('Drop from boss');
    } else if (item.slot && item.levelReq) {
        const sh = itemShopLabel(item); if (sh) lines.push(sh);
        lines.push('Drop from monster');
    } else if (item.slot === 'pet') {
        const sh = itemShopLabel(item); if (sh) lines.push(sh);
        lines.push('Pet Chest');
    } else {
        const sh = itemShopLabel(item); if (sh) lines.push(sh);
    }
    return lines;
}
// The Source button; its lines go in data-src and the box opens on tap
function itemSourceHTML(item) {
    const lines = itemSourceLines(item);
    if (!lines.length) return '';
    const data = encodeURIComponent(lines.join('|'));
    return `<div style="margin-top:8px;"><button type="button" class="src-btn" data-src="${data}" onclick="toggleSourceBox(this)">Source</button></div>`;
}
function closeSourceBox() {
    const pop = document.getElementById('src-pop');
    if (pop) pop.remove();
}
function toggleSourceBox(btn) {
    const was = document.getElementById('src-pop');
    closeSourceBox();
    if (was && was.dataset.owner === btn.dataset.src) return; // same button tapped again: closed
    const lines = decodeURIComponent(btn.dataset.src).split('|');
    const pop = document.createElement('div');
    pop.id = 'src-pop';
    pop.dataset.owner = btn.dataset.src;
    pop.style.cssText = 'position:fixed; z-index:400; background:#0b1322; border:1px solid #b8945a; border-radius:8px; padding:6px 10px; font-size:12px; color:#e2e8f0; line-height:1.6; box-shadow:0 4px 14px rgba(0,0,0,.5); white-space:nowrap;';
    pop.innerHTML = lines.map(l => `<div>- ${escapeHtml(thExact(l))}</div>`).join('');
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    let left = r.left, top = r.bottom + 6;
    if (top + pr.height > window.innerHeight) top = r.top - pr.height - 6;
    if (left + pr.width > window.innerWidth - 8) left = window.innerWidth - pr.width - 8;
    pop.style.left = Math.max(8, left) + 'px';
    pop.style.top = Math.max(8, top) + 'px';
}
// Tapping anywhere outside the box (another item, the panel, the page) closes it
document.addEventListener('pointerdown', (e) => {
    const pop = document.getElementById('src-pop');
    if (!pop) return;
    if (pop.contains(e.target) || (e.target.closest && e.target.closest('.src-btn'))) return;
    closeSourceBox();
}, true);
function ddFill(panel, o) {
    const n = o.secondary ? o.secondary.length : 0;
    const rowStyle = o.rowRight ? `grid-template-columns:repeat(${n},64px); justify-content:end;` : `grid-template-columns:repeat(${n},minmax(0,1fr))`;
    const row = n ? `<div class="dd-row" style="${rowStyle}">${o.secondary.join('')}</div>` : '';
    panel.scrollTop = 0;
    // Gear tier colour for the name and the icon frame (CSS --dd-tier); orange when the item has no tier
    const tierHex = typeof RARITY_HEX !== 'undefined' && RARITY_HEX[o.tier];
    if (tierHex) panel.style.setProperty('--dd-tier', tierHex); else panel.style.removeProperty('--dd-tier');
    panel.innerHTML = `
        <button id="inv-detail-close" onclick="${o.close}" class="dd-close" aria-label="Close">✕</button>
        <div class="dd-head">
            <span class="dd-icon">${o.icon}</span>
            <div class="dd-name-wrap">
                <span class="dd-name">${o.name}</span>
                <span class="dd-meta">${o.meta}</span>
            </div>
        </div>
        <div class="dd-body">
            ${o.stats ? `<div class="dd-stats">${o.stats}</div>` : ''}
            ${o.extra || ''}
            ${o.source || ''}
            ${o.compare || ''}
            ${o.lore ? `<p class="dd-lore">${o.lore}</p>` : ''}
            ${o.price ? `<div class="dd-price">${o.price}</div>` : ''}
            ${o.primary || ''}
            ${row}
        </div>`;
    translateDomIn(panel);
}
function ddStatRows(stats) {
    if (!stats || !Object.keys(stats).length) return '';
    return Object.entries(stats).map(([k, v]) => `<span>${formatStatLine(k, v)}</span>`).join('');
}
// One line in a costume's detail: the flat all-stat bonus its rarity gives while worn
function costumeAllStatRow(item) {
    if (!item || item.slot !== 'costume') return '';
    const n = COSTUME_ALL_STAT[item.rarity];
    return n ? `<span class="text-slate-200">+${n} to all stats while worn</span>` : '';
}
function showItemDetail(index, refresh = false) {
    const item = player.inventory[index];
    if (!item) { closeInvDetail(); return; }
    const key = 'inv:' + index;
    if (!refresh && isDetailOpen(key)) { closeInvDetail(); return; } // same gear clicked again: close
    window.invDetailIndex = index;
    window.invDetailKey = key;
    markInvSelected();
    const isEquip = !!item.slot;
    const isPotion = item.type === 'potion';
    const rarity = RARITY_INFO[item.rarity];
    const kind = isEquip ? item.slot : (isPotion ? 'Consumable' : 'Item');
    const title = (item.favorite ? '★ ' : '') + item.name + (item.refineLevel > 0 ? ` +${item.refineLevel}` : '');
    const canSell = !NO_GEAR_SLOTS.includes(item.slot) && !item.noSell;
    const canSalvage = isEquip && !NO_GEAR_SLOTS.includes(item.slot) && !item.favorite;
    const primary = item.type === 'box'
        ? `<button onclick="openBoxFromDetail(${index})" class="dd-btn primary">Open</button>`
        : item.type === 'chest'
        ? `<button onclick="openChestFromDetail(${index})" class="dd-btn primary">Open</button>`
        : isEquip ? `<button onclick="equipFromDetail(${index})" class="dd-btn primary">Equip</button>`
        : isPotion ? `<button onclick="usePotionFromDetail(${index})" class="dd-btn primary">Equip</button>` : '';
    const secondary = iconActionButtons(item, isEquip, canSell, `salvageFromDetail(${index})`, `sellFromDetail(${index})`);
    if (isGearItem(item) && canSell) secondary.push(`<button onclick="toggleFavorite(${index})" class="dd-btn ghost">${item.favorite ? '★ Unlock' : '☆ Lock'}</button>`);
    const panel = document.getElementById('inv-detail-panel');
    if (!panel) return;
    ddFill(panel, {
        close: 'closeInvDetail()',
        icon: itemIconHTML(item, 80),
        source: itemSourceHTML(item),
        name: title,
        meta: `${kind} · ${rarity ? rarity.name : ''}${isEquip && item.slot !== 'pet' ? ` · Requires Lv ${item.levelReq || 1}` : ''}`,
        tier: item.rarity, // name and icon frame use the gear tier colour
        stats: isPotion ? `<span>Restores ${potionHealText(item)} · Qty ${item.qty || 1}</span>` : (item.slot === 'pet' ? ddStatRows(item.stats) : costumeAllStatRow(item)),
        compare: isEquip && (!NO_GEAR_SLOTS.includes(item.slot) || item.slot === 'pet') ? compareHTML(item, equippedForCompare(item)) : '', // pets compare with the worn pet
        lore: !isEquip ? (item.lore || item.desc || '') : '',
        price: canSell ? `Sells for <b>${getSellPrice(item)} Gold</b>` : '',
        primary, secondary
    });
    panel.style.left = '0px'; // inventory items keep their original place and width
    panel.style.width = '756px';
    panel.style.display = 'block';
}

function equipFromDetail(index) { if (executeEquipItem(index)) closeInvDetail(); }
function usePotionFromDetail(index) { if (useInventoryPotion(index)) closeInvDetail(); }
function salvageFromDetail(index) { salvageEquipmentItem(index, closeInvDetail); } // detail stays open while the confirm shows, like Sell
function sellFromDetail(index) { if (sellInventoryItem(index)) closeInvDetail(); }

function useOrEquipItem(index) { showItemDetail(index); }

function showEquippedDetail(slot, refresh = false) {
    const item = player.equipped[slot];
    if (!item || !item.name) return;
    const key = 'eq:' + slot;
    if (!refresh && isDetailOpen(key)) { closeInvDetail(); return; } // same gear clicked again: close
    window.invDetailKey = key;
    markInvSelected();
    const isPotion = slot === 'potionSlot';
    const title = (item.favorite ? '★ ' : '') + item.name + (item.refineLevel > 0 ? ` +${item.refineLevel}` : '');
    const extra = [];
    if (item.element) extra.push(`<span class="dd-note">${elementDetailHTML(item.element)}</span>`);
    if (!isPotion && !NO_GEAR_SLOTS.includes(slot)) extra.push(`<div class="dd-stats">${buffsDetailHTML(item.buffs, item.debuffs)}</div>`);
    if (item.setName) extra.push(setInfoHTML(item.setName));
    if (slot === 'costume' && costumeAllStatRow(item)) extra.push(`<div class="dd-stats">${costumeAllStatRow(item)}</div>`);
    const unequip = isPotion ? 'unequipPotionFromDetail()' : `unequipFromDetail('${slot}')`;
    const secondary = [];
    if (!isPotion && !NO_GEAR_SLOTS.includes(slot)) secondary.push(`<button onclick="toggleEquippedFavorite('${slot}')" class="dd-btn ghost">${item.favorite ? '★ Unlock' : '☆ Lock'}</button>`);
    const rarity = RARITY_INFO[item.rarity];
    showEquippedPanelDD(item, {
        close: 'closeInvDetail()',
        icon: itemIconHTML(item, 80),
        source: itemSourceHTML(item),
        name: title,
        meta: `Equipped · ${slot}${rarity ? ` · ${rarity.name}` : ''}${item.levelReq ? ` · Requires Lv ${item.levelReq}` : ''}`,
        tier: item.rarity, // name and icon frame use the gear tier colour
        stats: isPotion ? `<span>Restores ${potionHealText(item)} · Qty ${item.qty || 1}</span>` : ddStatRows(item.stats),
        extra: extra.join(''),
        primary: `<button onclick="${unequip}" class="dd-btn primary">Unequip</button>`,
        secondary
    });
}
function showEquippedPanelDD(item, o) {
    const panel = document.getElementById('inv-detail-panel');
    if (!panel) return;
    window.invDetailIndex = null;
    ddFill(panel, o);
    panel.style.left = '700px'; // near side of the inventory bag (green box)
    panel.style.width = '668px';
    panel.style.display = 'block';
}

// Equipped gear, pet and potion open in the same detail panel as inventory items, on the right side of the window
function showEquippedPanel(item, title, favBtn, body, actions) {
    const panel = document.getElementById('inv-detail-panel');
    if (!panel) return;
    window.invDetailIndex = null;
    const favInPanel = favBtn ? favBtn.replace('absolute top-3 left-3 ', '') : '';
    panel.innerHTML = `
        <button id="inv-detail-close" onclick="closeInvDetail()" class="absolute top-3 right-3 px-3 py-1 rounded-lg font-bold text-sm">✕</button>
        <div class="flex items-center gap-4 pr-12 pb-3 mb-3" style="border-bottom:2px solid #b8945a;">
            <span class="flex items-center justify-center" style="width:86px;height:86px;flex:none;">${itemIconHTML(item)}</span>
            <div class="flex flex-col gap-2"><span class="font-black" style="font-size:28px;line-height:1.15;">${title}</span>${favInPanel}</div>
        </div>` + body + actions;
    panel.style.left = '700px'; // near side of the inventory bag (green box)
    panel.style.width = '668px';
    panel.style.display = 'block';
}

function unequipPotionFromDetail() {
    unequipPotionSlot();
    if (!player.equipped.potionSlot || !player.equipped.potionSlot.name) closeInvDetail();
}

function unequipFromDetail(slot) {
    unequipItem(slot);
    if (!player.equipped[slot]) closeInvDetail();
}

function useInventoryPotion(index) {
    const item = player.inventory[index];
    if (!item || item.type !== 'potion') return false;
    const MAX_SLOT = typeof MAX_POTION_SLOT !== 'undefined' ? MAX_POTION_SLOT : 5;

    // A different potion is equipped: return it to the inventory first
    const old = player.equipped.potionSlot;
    if (old && old.name !== item.name && (old.qty || 0) > 0) {
        if (!placeItemInInventory({ ...old, qty: old.qty })) {
            showFloatNotice("Inventory is full! Make room before swapping potions.", "#potion-slot-box");
            return false;
        }
        logMessage(`[Potion] Returned ${old.name} x${old.qty} to inventory`, 'drop');
        player.equipped.potionSlot = { name: "", type: "potion", heal: 0, qty: 0, desc: "" };
    }

    const slot = player.equipped.potionSlot;
    const current = (slot && slot.name === item.name) ? (slot.qty || 0) : 0;
    const space = MAX_SLOT - current;
    if (space <= 0) {
        showFloatNotice("Potion slot is full", "#potion-slot-box");
        return false;
    }
    const moveQty = Math.min(space, item.qty || 1);
    if (slot && slot.name === item.name) {
        slot.qty = current + moveQty;
    } else {
        player.equipped.potionSlot = { ...item, qty: moveQty };
    }
    item.qty = (item.qty || 1) - moveQty;
    if (item.qty <= 0) player.inventory[index] = null;
    updateUI();
    saveGame();
    return true;
}

// Opens checkout for a top-up pack: Xsolla on the web (openXsollaCheckout), Google Play in the Android app.
// In the Android app the top-up goes through Google Play instead (Play policy; play-billing.js).
function openDiamondTopUp(item) {
    const uid = typeof cloudUserId !== 'undefined' ? cloudUserId : null;
    if (typeof isAndroidApp === 'function' && isAndroidApp()) {
        if (!item.playSku || typeof playBuy !== 'function') { floatFailAt('This pack is not available yet'); return; }
        if (!uid) { floatFailAt('Sign in with Google to top up'); return; }
        playBuy(item);
        return;
    }
    if (!item.playSku) { floatFailAt('This pack is not available yet'); return; }
    if (!uid) { floatFailAt('Sign in with Google to top up'); return; }
    openXsollaCheckout(item);
}

// Web top-up through Xsolla: the xsolla-token server function makes a checkout for this player and pack, and
// xsolla-webhook records the pack after payment. The window opens at the click (so it is not blocked as a pop-up)
// and is pointed at Xsolla once the checkout address arrives.
let xsollaBusy = false;
async function openXsollaCheckout(item) {
    if (xsollaBusy) return;
    if (typeof cloudInitClient !== 'function' || !cloudInitClient()) { floatFailAt('Top-up needs the cloud. Sign in first.'); return; }
    xsollaBusy = true;
    const win = window.open('', '_blank');
    if (win) { try { win.document.title = 'Rune Thread'; win.document.body.style.cssText = 'background:#111;color:#ccc;font:16px sans-serif;padding:24px'; win.document.body.textContent = 'Opening checkout...'; } catch (e) { } }
    try {
        const lang = typeof currentLanguage !== 'undefined' && currentLanguage === 'th' ? 'th' : 'en';
        const { data, error } = await cloudClient.functions.invoke('xsolla-token', { body: { sku: item.playSku, lang } });
        let msg = '';
        if (error) {
            try { msg = (await error.context.json()).error || ''; } catch (e) { }
            msg = msg || 'Checkout is not available right now';
        } else if (!data || !data.ok || !data.url) msg = (data && data.error) || 'Checkout is not available right now';
        if (msg) { if (win) win.close(); floatFailAt(msg); return; }
        if (win && !win.closed) win.location.href = data.url;
        else window.location.href = data.url; // pop-up blocked: open checkout in this tab instead
        if (typeof startTopUpWatch === 'function') startTopUpWatch();
        showTopUpWaiting();
    } finally {
        xsollaBusy = false;
    }
}

function getItemBasePrice(item) {
    if (item.price) return item.price;
    const pools = [
        ...(typeof SHOP_ITEMS !== 'undefined' ? SHOP_ITEMS : []),
        ...(typeof SHOP_HIGH_ITEMS !== 'undefined' ? SHOP_HIGH_ITEMS : []), // Lv 60+ gear keeps its old shop price for selling
        ...(typeof GOLD_SHOP_CONSUMABLES !== 'undefined' ? GOLD_SHOP_CONSUMABLES : [])
    ];
    const found = pools.find(p => p.name === item.name);
    if (found) return found.price;
    return Math.max(20, (item.levelReq || 1) * 12); // fallback for drops not in the shop
}

// Sell value = half of the item's shop price (per unit, times quantity for stacks)
function getSellPrice(item) {
    const unit = Math.floor(getItemBasePrice(item) / 2 * (1 + skillBonus('sellPct') / 100));
    return unit * (item.qty || 1);
}

// ---- Confirm dialog helpers ----
// Stats the item carries (base + buffs + debuffs), as plain text for the confirm window
function confirmStatText(item) {
    const entries = Object.entries(effectiveStats(item)).filter(([, v]) => v !== 0);
    return entries.length ? entries.map(([k, v]) => formatStatLine(k, v)).join(', ') : 'no stats';
}
function confirmRarityText(item) {
    const r = RARITY_INFO[item.rarity] || RARITY_INFO[1];
    return `R${item.rarity} ${r.name}`;
}
// One line per item for bulk confirms (first 8, then a count of the rest)
function confirmItemList(targets) {
    const shown = targets.slice(0, 8).map(({ it }) => `• ${it.name} (${confirmRarityText(it)}) — ${confirmStatText(it)}`);
    if (targets.length > 8) shown.push(`…and ${targets.length - 8} more`);
    return shown.join('\n');
}

function sellInventoryItem(index, onDone, onCancel = null) {
    const item = player.inventory[index];
    if (!item) return false;
    if (item.favorite) { showFloatNotice("Locked items cannot be sold. Unlock it first."); return false; }
    if (item.slot && (item.levelReq || 1) >= 99) { showFloatNotice("Level 99 gear cannot be sold to the shop."); return false; }
    const total = getSellPrice(item);
    // Same confirmation window as Sell All; the sale happens only after the player confirms
    showBulkConfirm("Sell", `${total} Gold`, [{ it: item, i: index }], "Sell", () => {
        if (player.inventory[index] !== item) return; // the slot changed while the window was open
        player.gold += total;
        playSfx(SFX.coin);
        player.inventory[index] = null;
        logMessage(`[Shop] Sold ${item.name}${(item.qty || 1) > 1 ? ` x${item.qty}` : ''} for ${total} Gold`, 'drop');
        if (window.invDetailIndex === index) closeInvDetail();
        updateUI();
        saveGame();
        if (onDone) onDone();
    }, item.slot ? 'equipment item(s)' : 'item(s)', onCancel);
    return false;
}

// Two-handed weapons (knuckles, and older saved two-handed swords named "(2H)") take the shield slot
function isTwoHanded(item) {
    return !!(item && item.slot === 'weapon' && (item.twoHanded || /\(2H\)/.test(item.name || '')));
}
// Swap a hero picture only once the new picture is loaded: until then the old one is hidden,
// so the browser never shows a frame of the previous picture (e.g. the gear figure) in the new place.
const heroImgCache = {};
function setHeroSrc(el, src) {
    if (!el || !src) return;
    if (el.getAttribute('src') === src) { el.style.visibility = ''; return; }
    el.dataset.wantSrc = src;
    let pre = heroImgCache[src];
    if (!pre) { pre = new Image(); pre.src = src; heroImgCache[src] = pre; }
    if (pre.complete && pre.naturalWidth > 0) { el.src = src; el.style.visibility = ''; return; }
    el.style.visibility = 'hidden';
    const show = () => { if (el.dataset.wantSrc === src) { el.src = src; el.style.visibility = ''; } };
    pre.addEventListener('load', show, { once: true });
    pre.addEventListener('error', show, { once: true });
}
function syncHeroSprites() {
    const f = combatPose().IDLE;
    if (!f) return; // still loading
    syncTentHand(); // hand animation runs only while the tent is on screen
    ['town-hero', 'char-hero'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        // The tent sit and sleep poses have their own picture and place
        if (id === 'char-hero' && isCharClear() && tentPose !== 'stand') { tentPoseLayout(el); return; }
        // The tent (clear screen) shows the standing base with its hand animation; the gear page keeps the gear-composed hero
        const tentNow = id === 'char-hero' && isCharClear();
        // A costume stand with its own aspect keeps that shape at the standing height (the feet stay on the same line)
        const standLay = tentNow ? costumeTentLayout('stand') : null;
        const spec = !tentNow ? f
            : (standLay && standLay.aspect)
                ? { w: TENT_HERO.h * standLay.aspect, h: TENT_HERO.h, fx: TENT_HERO.h * standLay.aspect / 2, fy: TENT_HERO.h }
                : TENT_HERO;
        const src = tentNow ? tentStandSrc() : f.src;
        setHeroSrc(el, src);
        // The main page hero is 10% smaller than the character page hero
        const costumeScale = tentNow ? ((costumeTentLayout('stand') || {}).scale || 1) : 1;
        const s = (id === 'town-hero' ? HERO_PAGE_SCALE * 0.9 : HERO_PAGE_SCALE) * costumeScale;
        el.style.width = spec.w * s + 'px';
        el.style.height = spec.h * s + 'px';
        // The Tailwind base style caps every img at its parent's size: lift the cap so the size stays true
        el.style.maxWidth = 'none';
        el.style.maxHeight = 'none';
        // On the character page the hero moves to the centre of the tent while the screen is cleared
        const base = HERO_PAGE_ORIGIN[id];
        const o = (id === 'char-hero' && isCharClear()) ? { left: base.left + CHAR_CLEAR_OFFSET.dx, top: base.top + CHAR_CLEAR_OFFSET.dy } : base;
        el.style.left = (o.left + HERO_PAGE_FEET.x - spec.fx * s) + 'px';
        // On the tent (clear screen) the player stands 20 px higher
        const lift = (id === 'char-hero' && isCharClear()) ? 20 : 0;
        el.style.top = (o.top + HERO_PAGE_FEET.y - spec.fy * s - lift) + 'px';
    });
    // The character's shadow moves with the character
    const sh = document.getElementById('char-shadow');
    if (sh) {
        const off = isCharClear() ? CHAR_CLEAR_OFFSET : { dx: 0, dy: 0 };
        sh.style.left = (339 + off.dx) + 'px';
        sh.style.top = (684 + off.dy) + 'px';
    }
    if (typeof syncTentLights === "function") syncTentLights();
    ['town-shadow', 'char-shadow'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.style.display = '';
        el.style.left = SHADOW_BASE[id].left + 'px';
        el.style.top = SHADOW_BASE[id].top + 'px';
    });
    // Asleep on the tent floor: no shadow under the player
    if (isCharClear() && tentPose === 'sleep') { const s = document.getElementById('char-shadow'); if (s) s.style.display = 'none'; }
}
function executeEquipItem(index, targetSlot) {
    let item = player.inventory[index];
    if (!item) return false;
    if (player.baseLv < (item.levelReq || 1)) {
        floatFailAt(`Requires Base Lv ${item.levelReq || 1}`);
        return false;
    }
    const slotKey = targetSlot || (item.slot === 'ring' ? (!player.equipped.ringLeft ? 'ringLeft' : (!player.equipped.ringRight ? 'ringRight' : 'ringLeft')) : item.slot);
    // Two-handed weapons take the shield slot: a shield cannot be worn with one, so equipping one moves the shield to the bag
    if (slotKey === 'shield' && isTwoHanded(player.equipped.weapon)) {
        showFloatNotice("A two-handed weapon is equipped. Unequip it first.");
        return false;
    }
    if (slotKey === 'weapon' && isTwoHanded(item) && player.equipped.shield) {
        const free = player.inventory.findIndex((s, i) => s === null && i !== index);
        if (free === -1) {
            showFloatNotice("Inventory is full! Make room for your shield first.");
            return false;
        }
        player.inventory[free] = { ...player.equipped.shield };
        player.equipped.shield = null;
        logMessage(`[Equipment] Shield moved to bag (two-handed weapon)`, 'drop');
    }
    let currentEquipped = player.equipped[slotKey];
    player.equipped[slotKey] = item;
    player.inventory[index] = currentEquipped ? { ...currentEquipped } : null;
    playSfx(SFX.equip);
    logMessage(`[Equipment] Equipped ${item.name}`, 'drop');
    updateUI();
    saveGame();
    return true;
}

// Auto Equip (bag): for each gear slot, wears the rarest gear the hero can use, if it beats what is worn.
// Ties: higher refine, then higher level requirement, then more buffs. Pets, costumes and potions are left alone.
const AUTO_EQUIP_SLOTS = ['weapon', 'shield', 'armor', 'garment', 'footgear', 'hat', 'midHead', 'mouth'];
function autoEquipRank(it) { return [it.rarity || 1, it.refineLevel || 0, it.levelReq || 1, (it.buffs || []).length]; }
function autoEquipBetter(a, b) {
    if (!a) return false;
    if (!b) return true;
    const x = autoEquipRank(a), y = autoEquipRank(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
}
function autoEquipBest() {
    const usable = it => it && it.slot && player.baseLv >= (it.levelReq || 1);
    const bestInBag = itemSlot => {
        let idx = -1;
        player.inventory.forEach((it, i) => { if (usable(it) && it.slot === itemSlot && autoEquipBetter(it, idx >= 0 ? player.inventory[idx] : null)) idx = i; });
        return idx;
    };
    let equipped = 0;
    AUTO_EQUIP_SLOTS.forEach(slot => {
        if (slot === 'shield' && isTwoHanded(player.equipped.weapon)) return; // no shield with a two-handed weapon
        const idx = bestInBag(slot);
        if (idx >= 0 && autoEquipBetter(player.inventory[idx], player.equipped[slot]) && executeEquipItem(idx, slot)) equipped++;
    });
    ['ringLeft', 'ringRight'].forEach(rs => {
        const idx = bestInBag('ring');
        if (idx >= 0 && autoEquipBetter(player.inventory[idx], player.equipped[rs]) && executeEquipItem(idx, rs)) equipped++;
    });
    showFloatNotice(equipped ? `Auto Equip: equipped ${equipped} item${equipped > 1 ? 's' : ''}` : 'You are already wearing your rarest gear');
}

// Salvaging a pet or costume gives a ticket instead of scraps
const PET_TICKET_ITEM = { name: 'Pet Ticket', type: 'material', noSell: true, maxStack: 99, desc: 'Ticket from a salvaged pet.', lore: 'A worn token from a pet that has gone home. Keep it for a pet to come.' };
const COSTUME_TICKET_ITEM = { name: 'Costume Ticket', type: 'material', noSell: true, maxStack: 99, desc: 'Ticket from a salvaged costume.', lore: 'A folded ticket stitched from an old costume. Keep it for a new outfit.' };
// What salvaging an item gives: { tpl, qty } where tpl is the bag item to add
function salvageRewardOf(item) {
    if (item && item.slot === 'pet') return { tpl: PET_TICKET_ITEM, qty: 1 };
    if (item && item.slot === 'costume') return { tpl: COSTUME_TICKET_ITEM, qty: 1 };
    return { tpl: SCRAP_ITEM, qty: salvageScrapGain(item) };
}
function salvageRewardText(item) {
    const r = salvageRewardOf(item);
    return `${r.qty} ${r.tpl.name}`;
}
// Iron Scraps per salvaged gear: 1 base, +0 to +4 from rarity (Common to Legendary), +0 to +5 from refine level (+2 per 2 levels). Range 1-10.
function salvageScrapGain(item) {
    const rarity = Math.min(5, Math.max(1, Math.floor(Number(item.rarity) || 1)));
    const refine = Math.min(10, Math.max(0, Math.floor(Number(item.refineLevel) || 0)));
    return Math.min(10, 1 + (rarity - 1) + Math.floor(refine / 2));
}

function salvageEquipmentItem(index, onDone, onCancel = null) {
    const item = player.inventory[index];
    if (!item || !item.slot) return;
    if (item.favorite) { showFloatNotice("Locked items cannot be salvaged. Unlock it first."); return; }
    const reward = salvageRewardOf(item);
    // Same confirmation window as Salvage All (always shown for a single item)
    showBulkConfirm("Salvage", `${reward.qty} ${reward.tpl.name}`, [{ it: item, i: index }], "Salvage", () => {
        if (player.inventory[index] !== item) return; // the slot changed while the window was open
        player.inventory[index] = null;
        if (!placeItemInInventory({ ...reward.tpl, qty: reward.qty })) {
            player.inventory[index] = item;
            showFloatNotice("Inventory is full! Cannot salvage.");
            return;
        }
        playSfx(SFX.salvage);
        logMessage(`[Salvage] Salvaged ${item.name} for ${reward.qty} ${reward.tpl.name}`, 'drop');
        updateQuestProgress('scrap', 1);
        updateUI();
        saveGame();
        if (onDone) onDone();
    }, 'equipment item(s)', onCancel);
}

// Bag equipment that Salvage All / Sell All may touch: not favorites, not pets
function bulkEquipTargets() {
    return player.inventory.map((it, i) => ({ it, i })).filter(({ it }) => it && it.slot && !NO_GEAR_SLOTS.includes(it.slot) && !it.favorite);
}

// In-game confirmation window (replaces the browser confirm box). onConfirm runs only when the player presses the confirm button.
function showGameConfirm(title, message, confirmLabel, onConfirm) {
    const esc = typeof escapeHtml === 'function' ? escapeHtml : (x => x);
    const html = `<div class="flex flex-col gap-3 text-left">
        <p class="text-xs text-slate-200 whitespace-pre-line">${esc(message)}</p>
        <div class="flex gap-2 justify-end">
            <button onclick="closeModal()" class="px-3 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 font-bold text-xs cursor-pointer">Cancel</button>
            <button id="game-confirm-yes" class="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-slate-100 font-bold text-xs cursor-pointer">${esc(confirmLabel)}</button>
        </div></div>`;
    showModal(title, '', html, null);
    const yes = document.getElementById('game-confirm-yes');
    if (yes) yes.onclick = () => { closeModal(); onConfirm(); };
}

// Any action that needs more diamonds than the player has: offer the top-up page at its special price
function diamondShortPopup() {
    showGameConfirm('Not enough Diamonds', 'Do you want to top up now for special price?', 'Top up', () => {
        vipCat = 'stone';
        switchView('vip'); // opens the VIP shop on its Diamond tab
    });
}

// Salvage All / Sell All confirm: a plain pop-up box (no dim background, no blur), item icons, bold text
function showBulkConfirm(title, gainText, targets, verb, onConfirm, noun = 'equipment item(s)', onCancel = null) {
    const esc = typeof escapeHtml === 'function' ? escapeHtml : (x => x);
    let box = document.getElementById('bulk-confirm');
    if (!box) { box = document.createElement('div'); box.id = 'bulk-confirm'; document.body.appendChild(box); }
    const rows = targets.slice(0, 8).map(({ it }) =>
        `<div style="display:flex; align-items:center; gap:8px; font-size:12px; color:#e2e8f0;">${itemIconHTML(it, 28)}<span>${esc(it.name)}</span></div>`).join('')
        + (targets.length > 8 ? `<div style="font-size:12px; color:#94a3b8;">…and ${targets.length - 8} more</div>` : '');
    box.style.cssText = 'position:fixed; left:50%; top:50%; transform:translate(-50%,-50%); z-index:310; width:max-content; max-width:min(520px,92vw); background:#0f172a; border:1px solid #334155; border-radius:16px; padding:16px 18px; box-shadow:0 10px 30px rgba(0,0,0,.5); display:flex; flex-direction:column; gap:10px;';
    box.innerHTML = `
        <div style="font-size:15px; font-weight:800; color:#fbbf24; text-align:center;">${esc(title)}</div>
        <div style="font-size:12px; color:#e2e8f0;">${verb} ${targets.length} ${noun}?</div>
        <div style="font-size:13px; font-weight:800; color:#4ade80;">You get: ${esc(gainText)}</div>
        <div style="display:flex; flex-direction:column; gap:6px; max-height:260px; overflow-y:auto;">${rows}</div>
        <div style="font-size:12px; color:#94a3b8;">Locked items are kept.</div>
        <div style="font-size:12px; font-weight:800; color:#ef4444;">This cannot be undone.</div>
        <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:4px;">
            <button type="button" id="bulk-cancel" style="padding:8px 14px; border-radius:12px; background:#334155; color:#f1f5f9; font-weight:700; font-size:12px; cursor:pointer; border:0;">Cancel</button>
            <button type="button" id="bulk-yes" style="padding:8px 14px; border-radius:12px; background:#dc2626; color:#fff; font-weight:700; font-size:12px; cursor:pointer; border:0;">${esc(title)}</button>
        </div>`;
    const close = () => { box.style.display = 'none'; };
    box.querySelector('#bulk-cancel').onclick = () => { close(); if (onCancel) onCancel(); };
    box.querySelector('#bulk-yes').onclick = () => { close(); onConfirm(); };
}

// Select mode: Salvage or Sell picks equipment in the bag, then Yes / No confirms
let bulkMode = null;          // null | 'salvage' | 'sell'
let bulkPick = new Set();     // bag indexes picked in select mode
function bulkEligible(it) {
    if (!it || !it.slot || it.favorite) return false;
    if (bulkMode === 'salvage') return true;                 // gear, pets and costumes
    return !NO_GEAR_SLOTS.includes(it.slot);                  // selling: gear only
}
function startBulkSelect(mode) {
    if (bulkMode === mode) { bulkNo(); return; } // same button again: leave select mode
    bulkMode = mode;
    bulkPick = new Set();
    closeInvDetail();
    renderBulkBar();
    updateUI();
}
function bulkTogglePick(index) {
    const it = player.inventory[index];
    if (!bulkMode) return;
    if (!bulkEligible(it)) { showFloatNotice(it && it.favorite ? "Locked items are kept." : (bulkMode === 'sell' ? "Only gear can be sold." : "Only gear, pets and costumes can be picked.")); return; }
    if (bulkPick.has(index)) bulkPick.delete(index); else bulkPick.add(index);
    renderBulkBar();
    updateUI();
}
function bulkPickedTargets() {
    return [...bulkPick].filter(i => bulkEligible(player.inventory[i])).map(i => ({ it: player.inventory[i], i }));
}
function renderBulkBar() {
    const bar = document.getElementById('bulk-yesno');
    const label = document.getElementById('bulk-label');
    if (!bar) return;
    if (!bulkMode) { bar.style.display = 'none'; return; }
    const targets = bulkPickedTargets();
    const amount = bulkMode === 'salvage' ? salvageTotalsText(targets) : `${targets.reduce((n, { it }) => n + getSellPrice(it), 0)} Gold`;
    const verb = bulkMode === 'salvage' ? 'Salvage' : 'Sell';
    if (label) label.textContent = targets.length ? `${verb} ${targets.length}? +${amount}` : `Pick items to ${verb.toLowerCase()}`;
    bar.style.display = 'flex';
}
function bulkNo() {
    bulkMode = null;
    bulkPick = new Set();
    renderBulkBar();
    updateUI();
}
function bulkYes() {
    const targets = bulkPickedTargets();
    if (!targets.length) { showFloatNotice("Pick items first."); return; }
    if (bulkMode === 'salvage') {
        doSalvageAll(targets);
    } else {
        const total = targets.reduce((n, { it }) => n + getSellPrice(it), 0);
        targets.forEach(({ i }) => { player.inventory[i] = null; });
        player.gold += total;
        playSfx(SFX.coin);
        logMessage(`[Shop] Sold ${targets.length} item(s) for ${total} Gold`, 'drop');
        updateUI();
        saveGame();
    }
    bulkNo();
}
// Totals per reward item, e.g. "6 Iron Scrap, 2 Pet Ticket"
function salvageTotals(targets) {
    const out = {};
    targets.forEach(({ it }) => { const r = salvageRewardOf(it); out[r.tpl.name] = out[r.tpl.name] || { tpl: r.tpl, qty: 0 }; out[r.tpl.name].qty += r.qty; });
    return Object.values(out);
}
function salvageTotalsText(targets) {
    return salvageTotals(targets).map(t => `${t.qty} ${t.tpl.name}`).join(', ') || '0';
}
function doSalvageAll(targets) {
    const rewards = salvageTotals(targets);
    const removed = targets.map(({ it, i }) => ({ it, i }));
    targets.forEach(({ i }) => { player.inventory[i] = null; });
    const placed = [];
    let ok = true;
    for (const r of rewards) {
        if (placeItemInInventory({ ...r.tpl, qty: r.qty })) placed.push(r); else { ok = false; break; }
    }
    if (!ok) {
        // Roll back: take back what was added, restore the salvaged items
        placed.forEach(r => removeItemByName(r.tpl.name, r.qty));
        removed.forEach(({ it, i }) => { player.inventory[i] = it; });
        showFloatNotice("Inventory is full! Cannot salvage.");
        return;
    }
    playSfx(SFX.salvage);
    logMessage(`[Salvage] Salvaged ${targets.length} item(s) for ${salvageTotalsText(targets)}`, 'drop');
    updateUI();
    saveGame();
}

function manualDrinkPotion() {
    if (currentMode === 'daily') {
        showFloatNotice("Health potions are disabled in the Daily Challenge.");
        return;
    }
    let derived = getDerivedStats();
    let potionSlot = player.equipped.potionSlot;
    if (!potionSlot || (potionSlot.qty || 0) <= 0) {
        showFloatNotice("No potions equipped!", "#potion-slot-box");
        return;
    }
    let healAmt = potionHealAmount(potionSlot, derived.maxHp) || 50;
    potionSlot.qty--;
    if (potionSlot.qty <= 0) player.equipped.potionSlot = { name: "", type: "potion", heal: 0, qty: 0, desc: "" };
    healPlayer(healAmt, 'Potion');
    if (towerIsActive()) towerHealAllies(healAmt); // Warded Tower: the potion heals the whole party
    checkStageClearAfterHeal();
    updateUI();
    saveGame();
}

const STAT_FULL_NAMES = { str: 'STR', agi: 'AGI', vit: 'VIT', int: 'WIS', dex: 'DEX', luk: 'LUK' };

// Points are queued with +, then spent together after one confirmation.
let pendingAlloc = { stats: {}, skills: {} };

function pendingStatTotal() { return Object.values(pendingAlloc.stats).reduce((a, b) => a + b, 0); }
function pendingSkillTotal() { return Object.values(pendingAlloc.skills).reduce((a, b) => a + b, 0); }

// Character overview: points spent per branch, and the capstone if one is taken
function renderCharacterSkills() {
    const root = document.getElementById('skill-tree-container');
    if (!root) return;
    const taken = skillTakenList();
    const html = SKILL_BRANCHES.map(br => {
        const mine = taken.filter(id => SKILL_NODES[id] && SKILL_NODES[id].branch === br.key);
        if (!mine.length) return '';
        const cap = mine.find(id => SKILL_NODES[id].cap);
        return `<div class="p-2 rounded-lg border border-slate-700 bg-slate-950/60">
            <div class="flex justify-between text-xs"><span class="font-bold" style="color:${br.color}">${br.name}</span><span class="text-slate-400">${mine.length} pt</span></div>
            ${cap ? `<div class="text-[10px] text-amber-300 mt-1">${SKILL_NODES[cap].name}: ${SKILL_NODES[cap].text}</div>` : ''}
        </div>`;
    }).join('');
    root.innerHTML = html || '<span class="text-[10px] text-slate-500">No skill points invested yet.</span>';
}

// Skills page: the skill tree on the star map. The map art is 2560x1080 shown at x2.053 (map 5257x2218), so the
// tree is the same size as on the earlier 4000-wide map; the new art is wider, so the side branches reach further.
// Hub on the trunk; Berserker up (branches), Skofnung left, Arcane right, Mithril down (roots).
// Tier t sits at a set distance from the hub; a tier's nodes spread across the branch.
const SKILL_MAP = { w: 5257, h: 2218, minS: 0.3, maxS: 1.6 };
const SKILL_HUB = [2525, 1090];
const SKILL_DEFAULT_ZOOM = 1.1;
const SKILL_RADII = { v: [220, 380, 540, 700, 860, 1000], h: [480, 870, 1260, 1650, 2045, 2380] }; // tiers 1..5, then capstone
const SKILL_SPREAD = { v: 200, h: 165 }; // gap between nodes of one tier
const SKILL_NODE_SIZE = { small: [80, 81], cap: [130, 132] };
function skillNodePos(id) {
    const n = SKILL_NODES[id];
    const br = SKILL_BRANCHES.find(b => b.key === n.branch);
    const vert = br.dir === 'up' || br.dir === 'down';
    const r = (vert ? SKILL_RADII.v : SKILL_RADII.h)[n.tier - 1];
    const count = n.cap ? 1 : br.tiers[n.tier - 1].length;
    const off = (n.idx - (count - 1) / 2) * (vert ? SKILL_SPREAD.v : SKILL_SPREAD.h);
    const [hx, hy] = SKILL_HUB;
    if (br.dir === 'up') return [hx + off, hy - r];
    if (br.dir === 'down') return [hx + off, hy + r];
    if (br.dir === 'left') return [hx - r, hy + off];
    return [hx + r, hy + off];
}
// taken: saved; pending: picked on this visit but not confirmed; open: can be picked now; locked: not linked yet
function skillSets() {
    const taken = new Set(skillTakenList());
    const pend = new Set(Object.keys(pendingAlloc.skills || {}).filter(k => pendingAlloc.skills[k] > 0));
    return { taken, pend, all: new Set([...taken, ...pend]) };
}
function skillNodeState(id, sets) {
    if (sets.taken.has(id)) return 'taken';
    if (sets.pend.has(id)) return 'pending';
    return skillCanTake(id, sets.all) ? 'open' : 'locked';
}
let skillView = null;

function skillApplyView() {
    if (!skillView) return;
    const vp = document.getElementById('skill-viewport');
    if (!vp) return;
    const vw = vp.offsetWidth, vh = vp.offsetHeight;
    const sw = SKILL_MAP.w * skillView.s, sh = SKILL_MAP.h * skillView.s;
    skillView.x = sw >= vw ? Math.min(0, Math.max(vw - sw, skillView.x)) : (vw - sw) / 2;
    skillView.y = sh >= vh ? Math.min(0, Math.max(vh - sh, skillView.y)) : (vh - sh) / 2;
    const world = document.getElementById('skill-world');
    if (world) world.style.transform = `translate(${skillView.x}px, ${skillView.y}px) scale(${skillView.s})`;
}

function skillZoomAt(px, py, factor) {
    if (!skillView) return;
    const vp = document.getElementById('skill-viewport');
    // Max zoom out: the background still covers the whole view
    const coverS = vp && vp.offsetWidth ? Math.max(vp.offsetWidth / SKILL_MAP.w, vp.offsetHeight / SKILL_MAP.h) : SKILL_MAP.minS;
    const ns = Math.min(SKILL_MAP.maxS, Math.max(coverS, skillView.s * factor));
    const wx = (px - skillView.x) / skillView.s, wy = (py - skillView.y) / skillView.s;
    skillView.s = ns;
    skillView.x = px - wx * ns;
    skillView.y = py - wy * ns;
    skillApplyView();
}

function skillZoomStep(factor) {
    const vp = document.getElementById('skill-viewport');
    if (!vp || !skillView) return;
    skillZoomAt(vp.offsetWidth / 2, vp.offsetHeight / 2, factor);
}

// Attach pan and zoom once
function skillEnsureView() {
    const vp = document.getElementById('skill-viewport');
    if (!vp || vp.dataset.ready || !vp.offsetWidth) return;
    vp.dataset.ready = '1';
    skillView = { s: 1, x: 0, y: 0, drag: null, suppressClick: false };
    const local = (e) => {
        const r = vp.getBoundingClientRect();
        const k = r.width / vp.offsetWidth || 1;
        return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
    };
    vp.addEventListener('wheel', (e) => {
        e.preventDefault();
        const p = local(e);
        skillZoomAt(p.x, p.y, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });
    vp.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const p = local(e);
        skillView.drag = { ox: p.x - skillView.x, oy: p.y - skillView.y, sx: p.x, sy: p.y, moved: false, id: e.pointerId };
    });
    vp.addEventListener('pointermove', (e) => {
        const d = skillView && skillView.drag;
        if (!d) return;
        const p = local(e);
        if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) > 5) {
            d.moved = true;
            vp.classList.add('dragging');
            try { vp.setPointerCapture(d.id); } catch (err) {}
        }
        if (d.moved) {
            skillView.x = p.x - d.ox;
            skillView.y = p.y - d.oy;
            skillApplyView();
        }
    });
    const endDrag = () => {
        const d = skillView && skillView.drag;
        if (!d) return;
        skillView.suppressClick = d.moved;
        skillView.drag = null;
        vp.classList.remove('dragging');
        setTimeout(() => { if (skillView) skillView.suppressClick = false; }, 0);
    };
    vp.addEventListener('pointerup', endDrag);
    vp.addEventListener('pointercancel', endDrag);

    // Pinch zoom (touch): two fingers zoom at the point between them and stop panning
    const touches = new Map();
    let pinchPrev = 0;
    vp.addEventListener('pointerdown', (e) => {
        touches.set(e.pointerId, local(e));
        if (touches.size === 2) { skillView.drag = null; pinchPrev = 0; }
    });
    const endTouch = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinchPrev = 0; };
    vp.addEventListener('pointerup', endTouch);
    vp.addEventListener('pointercancel', endTouch);
    vp.addEventListener('pointermove', (e) => {
        if (!touches.has(e.pointerId)) return;
        touches.set(e.pointerId, local(e));
        if (touches.size !== 2) return;
        const [a, b] = [...touches.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchPrev > 0 && dist > 0) skillZoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, dist / pinchPrev);
        pinchPrev = dist;
    });
}

// Default camera: fill the view, centered on the middle (hub) node
function skillFocusHub() {
    skillCloseDetail();
    const vp = document.getElementById('skill-viewport');
    if (!vp || !skillView || !vp.offsetWidth) return;
    const vw = vp.offsetWidth, vh = vp.offsetHeight;
    const s0 = SKILL_DEFAULT_ZOOM; // close enough to show the hub and about one node each way
    skillView.s = s0;
    skillView.x = vw / 2 - SKILL_HUB[0] * s0;
    skillView.y = vh / 2 - SKILL_HUB[1] * s0;
    skillApplyView();
}

function skillNodeClick(e, skillKey) {
    if (skillView && skillView.suppressClick) return;
    skillOpenDetail(skillKey);
}

// Skill detail panel: slides out from the right; closes when clicking outside it and outside the nodes
let skillDetailKey = null;
function skillOpenDetail(k) {
    skillDetailKey = k;
    renderSkillDetail();
    document.getElementById('skill-detail')?.classList.add('open');
}
function skillCloseDetail() {
    skillDetailKey = null;
    document.getElementById('skill-detail')?.classList.remove('open');
}
document.addEventListener('pointerdown', (e) => {
    if (!skillDetailKey) return;
    const tgt = e.target && e.target.closest ? e.target : null;
    if (tgt && (tgt.closest('#skill-detail') || tgt.closest('.skill-node'))) return;
    skillCloseDetail();
}, true);

function renderSkillDetail() {
    const el = document.getElementById('skill-detail');
    if (!el || !skillDetailKey) return;
    const n = SKILL_NODES[skillDetailKey];
    if (!n) return;
    const br = SKILL_BRANCHES.find(b => b.key === n.branch);
    const sets = skillSets();
    const state = skillNodeState(n.id, sets);
    const spLeft = player.jobSp - pendingSkillTotal();
    const capTaken = [...sets.all].some(id => SKILL_NODES[id] && SKILL_NODES[id].cap);
    const gate = SKILL_TIER_GATE[n.tier], inBranch = skillBranchCount(sets.all, n.branch);
    const reason = state === 'locked'
        ? (n.cap && capTaken ? 'Only one capstone can be taken.'
            : skillPathBlocked(n, sets.all) ? `You took the ${skillAilmentPath(sets.all)} path. Poison and ignite can't be mixed; reset the tree to switch.`
            : inBranch < gate ? `Needs ${gate} points in ${br.name} (you have ${inBranch}).`
            : 'Take a linked node first.')
        : state === 'open' && spLeft <= 0 ? 'No skill points available' : '';
    const status = { taken: 'Learned', pending: 'Picked (not confirmed yet)', open: 'Available', locked: 'Locked' }[state];
    // Small nodes show their effect only; a capstone shows its name and effect
    el.innerHTML = `
        <div class="flex justify-between items-start gap-3">
            <div>
                <div class="text-sm" style="color:${br.color} !important;">${br.name} · ${n.cap ? 'Capstone' : `Tier ${n.tier}`}</div>
                <h3 class="text-2xl font-bold mt-1">${n.cap ? n.name : skillEffectText(n)}</h3>
            </div>
            <button onclick="skillCloseDetail()" class="px-3 py-1 rounded-lg font-bold cursor-pointer" style="background:#3b2716; color:#fff;">&#10005;</button>
        </div>
        ${n.cap ? `<p class="mt-4 text-lg">${n.text}</p>` : ''}
        <div class="mt-5 text-base flex flex-col gap-2">
            <div class="flex justify-between"><span>Status</span><strong>${status}</strong></div>
            <div class="flex justify-between"><span>Cost</span><strong>1 point</strong></div>
            ${gate ? `<div class="flex justify-between"><span>Needs in ${br.name}</span><strong>${Math.min(inBranch, gate)} / ${gate} points</strong></div>` : ''}
            <div class="flex justify-between"><span>Skill points left</span><strong>${spLeft} / ${skillPointsTotal()}</strong></div>
        </div>
        ${state === 'pending'
            ? `<button onclick="undoSkillNode('${n.id}'); renderSkillDetail();" class="mt-6 w-full py-3 rounded-xl font-bold text-lg cursor-pointer" style="background:#475569; color:#fff;">Undo pick</button>`
            : state === 'taken' ? ''
            : `<button onclick="upgradeSkill('${n.id}'); renderSkillDetail();" ${state === 'open' && spLeft > 0 ? '' : 'disabled'} class="mt-6 w-full py-3 rounded-xl font-bold text-lg cursor-pointer disabled:opacity-40" style="background:#b45309; color:#fff8e7;">Learn (1 point)</button>`}
        ${reason ? `<p class="mt-2 text-sm text-center">${reason}</p>` : ''}`;
}

function renderSkillPage() {
    const nodes = document.getElementById('skill-nodes');
    if (!nodes) return;
    const spEl = document.getElementById('skill-page-sp');
    const spLeft = player.jobSp - pendingSkillTotal();
    if (spEl) spEl.innerText = spLeft;
    const resetBtn = document.getElementById('skill-reset-btn');
    if (resetBtn) resetBtn.disabled = skillTakenList().length === 0;

    const mapSlot = document.getElementById('skill-map-slot');
    if (mapSlot && !mapSlot.firstChild) {
        mapSlot.innerHTML = '<img class="skill-map" src="assets/pages/skill/skillmap2_q85.webp" alt="">';
    }

    const sets = skillSets();
    const on = id => id === 'hub' || sets.all.has(id);
    let nodesHtml = '';
    Object.values(SKILL_NODES).forEach(n => {
        const [x, y] = skillNodePos(n.id);
        const state = skillNodeState(n.id, sets);
        const [w, h] = n.cap ? SKILL_NODE_SIZE.cap : SKILL_NODE_SIZE.small;
        const img = state === 'taken' || state === 'pending' ? 'assets/pages/skill/skillbuttonup.gif'
            : state === 'locked' ? 'assets/pages/skill/skillbuttonlock_q85.webp' : 'assets/pages/skill/skillbutton_q85.webp';
        const cls = `skill-node ${n.cap ? 'is-cap' : 'is-small'} st-${state}${state === 'open' && spLeft > 0 ? ' can-take' : ''}`;
        const label = n.cap ? n.name : skillEffectShort(n);
        nodesHtml += `<div class="${cls}" data-node="${n.id}" title="${(n.cap ? n.name + ': ' : '') + skillEffectText(n)}" style="left:${x - w / 2}px; top:${y - h / 2}px; width:${w}px; height:${h}px;" onclick="skillNodeClick(event,'${n.id}')">
            <img src="${img}" alt="" style="width:${w}px; height:${h}px;">
            <div class="skill-node-label" style="top:${h + 4}px;">${label}</div>
        </div>`;
    });

    // Centre hub: always on, not clickable
    const hubHtml = `<div class="skill-node is-hub" style="left:${SKILL_HUB[0] - 60}px; top:${SKILL_HUB[1] - 61}px; width:120px; height:122px;"><img src="assets/pages/skill/skillbuttonup.gif" alt=""></div>`;

    // The glow filter uses map coordinates (userSpaceOnUse): a box sized from each line would have zero height for a
    // straight horizontal line (or zero width for a vertical one), and the browser would not draw that line at all.
    // Paths between linked nodes: lit (both ends learned or picked), open (from a learned node to one that can be
    // taken now) or plain. Plain paths are drawn first so lit and open paths sit on top.
    const P = id => id === 'hub' ? SKILL_HUB : skillNodePos(id);
    const canNow = id => id !== 'hub' && skillCanTake(id, sets.all);
    const pathClass = (a, b) => on(a) && on(b) ? 'skill-path-lit' : (on(a) && canNow(b)) || (on(b) && canNow(a)) ? 'skill-path-open' : 'skill-path';
    const rank = { 'skill-path': 0, 'skill-path-open': 1, 'skill-path-lit': 2 };
    const lines = SKILL_LINKS.map(([a, b]) => ({ a, b, c: pathClass(a, b) })).sort((x, y) => rank[x.c] - rank[y.c]).map(({ a, b, c }) => {
        const pa = P(a), pb = P(b);
        return `<line x1="${pa[0]}" y1="${pa[1]}" x2="${pb[0]}" y2="${pb[1]}" class="${c}"/>`;
    }).join('');
    const svg = `<svg id="skill-paths" width="5257" height="2218" viewBox="0 0 5257 2218"><defs><filter id="skill-glow" filterUnits="userSpaceOnUse" x="0" y="0" width="5257" height="2218"><feGaussianBlur stdDeviation="7" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${lines}</svg>`;

    nodes.innerHTML = svg + hubHtml + nodesHtml;
    skillEnsureView();
    skillApplyView();
    renderSkillDetail();
}

// Free respec: give back every point (asks first)
function confirmResetSkillTree() {
    const n = skillTakenList().length;
    if (!n) return;
    confirmAction('Reset Skill Tree', `Reset all ${n} learned node${n > 1 ? 's' : ''} and get ${n} point${n > 1 ? 's' : ''} back? Resetting is free.`, () => {
        resetSkillTree();
        pendingAlloc.skills = {};
        skillCloseDetail();
        updateUI();
        saveGame();
    });
}

const STAT_MAX = 99; // each base stat can be raised up to this
function addStat(statKey) {
    if (player.statPoints - pendingStatTotal() <= 0) return;
    if ((player.stats[statKey] || 0) + (pendingAlloc.stats[statKey] || 0) >= STAT_MAX) return;
    pendingAlloc.stats[statKey] = (pendingAlloc.stats[statKey] || 0) + 1;
    updateUI();
}

// Takes back one pending point on a stat (only points added on this window can be taken back)
function removeStat(statKey) {
    if (!pendingAlloc.stats[statKey]) return;
    pendingAlloc.stats[statKey] -= 1;
    if (pendingAlloc.stats[statKey] <= 0) delete pendingAlloc.stats[statKey];
    updateUI();
}

// Hold a stat + or - button to keep adding or taking back points: it starts repeating after a short hold, then speeds up.
// Listens on the document, because the create page redraws its buttons on every point (the pressed one is replaced).
(function statHoldRepeat() {
    let timer = null, run = 0, fired = false;
    const stop = () => { if (timer) clearTimeout(timer); timer = null; };
    document.addEventListener('pointerdown', (e) => {
        const btn = e.target.closest && e.target.closest('button[onclick^="addStat("], button[onclick^="removeStat("]');
        if (!btn || btn.disabled || e.button > 0) return;
        const m = /^(addStat|removeStat)\('(\w+)'\)/.exec(btn.getAttribute('onclick'));
        if (!m) return;
        const fn = m[1] === 'addStat' ? addStat : removeStat, key = m[2];
        stop(); run = 0; fired = false;
        const step = () => {
            const before = pendingStatTotal();
            fn(key);
            fired = true;
            if (pendingStatTotal() === before) { stop(); return; } // nothing left to add or take back
            run++;
            timer = setTimeout(step, run < 8 ? 120 : 50);
        };
        timer = setTimeout(step, 350);
    });
    ['pointerup', 'pointercancel', 'blur'].forEach(ev => (ev === 'blur' ? window : document).addEventListener(ev, stop));
    // After a hold the finger lifts with a click; skip it so the hold does not add one extra point
    document.addEventListener('click', (e) => {
        if (!fired) return;
        fired = false;
        if (e.target.closest && e.target.closest('button[onclick^="addStat("], button[onclick^="removeStat("]')) { e.stopPropagation(); e.preventDefault(); }
    }, true);
})();

function confirmPendingStats() {
    const total = pendingStatTotal();
    if (total <= 0) return;
    const parts = Object.entries(pendingAlloc.stats).filter(([, n]) => n > 0).map(([k, n]) => `${STAT_FULL_NAMES[k]} +${n}`).join(', ');
    confirmAction('Confirm Stat Points', `Spend ${total} stat point${total > 1 ? 's' : ''}: ${parts}?`, () => {
        const t = pendingStatTotal();
        if (t <= 0 || t > player.statPoints) { pendingAlloc.stats = {}; updateUI(); return; }
        for (const k in pendingAlloc.stats) player.stats[k] += pendingAlloc.stats[k];
        player.statPoints -= t;
        markBeginnerFlag('stat');
        pendingAlloc.stats = {};
        updateUI();
        saveGame();
    });
}

// Reset (red X) and Confirm (green check) as picture buttons, for the stat and skill pending bars
function ynButtonsHTML(resetCall, confirmCall, confirmTitle) {
    return `<div class="yn-row">`
        + `<button onclick="${resetCall}" class="yn-btn yn-no" title="Reset" aria-label="Reset"><img src="assets/cha/page/character/no_q85.webp" alt="Reset"></button>`
        + `<button onclick="${confirmCall}" class="yn-btn yn-yes" title="${confirmTitle}" aria-label="${confirmTitle}"><img src="assets/cha/page/character/yes_q85.webp" alt="${confirmTitle}"></button>`
        + `</div>`;
}
function resetPendingStats() { pendingAlloc.stats = {}; updateUI(); }

// Spends the pending stat points without a confirm step (used by Begin Journey on the character select page)
function commitCreateStats() {
    const t = pendingStatTotal();
    if (t <= 0 || t > player.statPoints) { pendingAlloc.stats = {}; return; }
    for (const k in pendingAlloc.stats) player.stats[k] += pendingAlloc.stats[k];
    player.statPoints -= t;
    markBeginnerFlag('stat');
    pendingAlloc.stats = {};
}

// Character select: the stat window on the left (same add / confirm rules as the stat page)
// Create page: the Vanguard model turns 45 degrees per click, in this order (frames are the 8 animations)
const SPIN_ORDER = [180, 135, 90, 45, 0, 315, 270, 225];
let spinIdx = 0;
SPIN_ORDER.forEach(a => { const pre = new Image(); pre.src = `assets/cha/page/spin/spin_${a}_q85.webp`; });
function spinCreateHero() {
    spinIdx = (spinIdx + 1) % SPIN_ORDER.length;
    const img = document.getElementById('create-hero-img');
    if (img) img.src = `assets/cha/page/spin/spin_${SPIN_ORDER[spinIdx]}_q85.webp`;
}

function renderCreateStats() {
    const rows = document.getElementById('create-stat-rows');
    if (!rows || !player.stats) return;
    const left = (player.statPoints || 0) - pendingStatTotal();
    const pts = document.getElementById('create-stat-points');
    if (pts) pts.textContent = left;
    rows.innerHTML = Object.keys(STAT_FULL_NAMES).map(k => {
        const add = pendingAlloc.stats[k] || 0;
        const val = (player.stats[k] || 0) + add;
        const full = left <= 0 || val >= STAT_MAX;
        return `<div class="flex items-center justify-between gap-2 text-sm">`
            + `<span class="font-bold text-slate-200">${STAT_FULL_NAMES[k]}</span>`
            + `<span class="flex items-center gap-2"><span class="font-bold text-slate-100">${val}${add ? ` <span class="text-amber-300">+${add}</span>` : ''}</span>`
            + `<button type="button" onclick="removeStat('${k}')"${add ? '' : ' disabled'} aria-label="Take back one ${STAT_FULL_NAMES[k]} point" class="w-7 h-7 rounded-lg bg-slate-700 text-slate-100 font-black cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed">&minus;</button>`
            + `<button type="button" onclick="addStat('${k}')"${full ? ' disabled' : ''} class="w-7 h-7 rounded-lg bg-amber-600 text-slate-950 font-black cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed">+</button></span></div>`;
    }).join('');
    // Derived combat numbers: the current value, and the preview with the pending stat points added
    const preview = derivedPreviewRows();
    if (preview) rows.innerHTML += preview;
}

// Derived combat numbers as a preview: the current value struck through and the value with the pending stat points (empty if no stats)
function derivedPreviewRows() {
    const now = typeof getDerivedStats === 'function' ? getDerivedStats() : null;
    if (!now) return '';
    const next = previewDerivedStats();
    const cells = [
        ['HP', now.maxHp, next.maxHp], ['ATK', now.atk, next.atk], ['MATK', now.matk, next.matk], ['DEF', now.def, next.def],
        ['HIT', now.hit, next.hit], ['FLEE', now.flee, next.flee], ['CRIT', `${Math.round(now.crit * 10) / 10}%`, `${Math.round(next.crit * 10) / 10}%`], ['ASPD', now.aspd, next.aspd]
    ];
    return `<div class="mt-2 pt-2 border-t border-slate-700 grid grid-cols-1 gap-y-1">`
        + cells.map(([k, a, b]) => {
            const changed = String(a) !== String(b);
            const val = changed
                ? `<span class="text-slate-500 line-through mr-1">${a}</span><span class="text-emerald-300 font-bold">${b}</span>`
                : `<span class="text-slate-100 font-bold">${b}</span>`;
            return `<div class="flex items-center justify-between text-xs"><span class="text-slate-400 font-bold">${k}</span><span>${val}</span></div>`;
        }).join('')
        + `</div>`;
}

// Derived stats as they would be with the pending stat points spent (player data is restored straight after)
function previewDerivedStats() {
    const saved = player.stats;
    try {
        const merged = { ...player.stats };
        for (const k in pendingAlloc.stats) merged[k] = (merged[k] || 0) + (pendingAlloc.stats[k] || 0);
        player.stats = merged;
        return getDerivedStats();
    } finally {
        player.stats = saved;
    }
}

// Top bar: who is logged in, and the Link Gmail button for guests
async function refreshAccountBar() {
    // Shown on the main page top bar and on the character select page (both use the same classes)
    const texts = document.querySelectorAll('.account-text');
    const btns = document.querySelectorAll('.account-link-btn');
    if (!texts.length) return;
    const user = typeof cloudCurrentUser === 'function' ? await cloudCurrentUser() : null;
    let msg, showLink = false;
    if (!user) {
        msg = 'Offline play. Your save is on this device only.';
    } else if (user.is_anonymous) {
        msg = 'You are logged in as anonymous. Your save is on this device only.';
        showLink = true;
    } else {
        msg = `Logged in with Gmail: ${user.email || ''}`;
    }
    texts.forEach(t => { t.textContent = msg; });
    btns.forEach(b => b.classList.toggle('hidden', !showLink));
}

// Picks one node (pending until confirmed). It must link to the hub or to a learned or picked node.
function upgradeSkill(id) {
    const sets = skillSets();
    if (!SKILL_NODES[id] || sets.all.has(id)) return;
    if (player.jobSp - pendingSkillTotal() <= 0) return;
    if (!skillCanTake(id, sets.all)) {
        const n = SKILL_NODES[id];
        const capTaken = [...sets.all].some(t => SKILL_NODES[t] && SKILL_NODES[t].cap);
        const gate = SKILL_TIER_GATE[n.tier], inBranch = skillBranchCount(sets.all, n.branch);
        const brName = SKILL_BRANCHES.find(b => b.key === n.branch).name;
        showFloatNotice(n.cap && capTaken ? 'Only one capstone can be taken!' : inBranch < gate ? `Needs ${gate} points in ${brName}!` : 'Take a linked node first!');
        return;
    }
    pendingAlloc.skills[id] = 1;
    updateUI();
}

// Takes back one picked node; picked nodes that are no longer linked are dropped too
function undoSkillNode(id) {
    if (!pendingAlloc.skills[id]) return;
    delete pendingAlloc.skills[id];
    const keep = new Set(skillTakenList());
    const next = {};
    Object.keys(pendingAlloc.skills).forEach(k => { if (skillCanTake(k, keep)) { keep.add(k); next[k] = 1; } });
    pendingAlloc.skills = next;
    updateUI();
}

function confirmPendingSkills() {
    const total = pendingSkillTotal();
    if (total <= 0) return;
    const parts = Object.keys(pendingAlloc.skills).map(k => skillEffectShort(SKILL_NODES[k])).join(', ');
    confirmAction('Confirm Skill Points', `Spend ${total} point${total > 1 ? 's' : ''}: ${parts}?`, () => {
        const ids = Object.keys(pendingAlloc.skills);
        if (!ids.length || ids.length > player.jobSp) { pendingAlloc.skills = {}; updateUI(); return; }
        const tree = player.skillTree || (player.skillTree = defaultSkillTree());
        const set = new Set(tree.taken);
        ids.forEach(k => { if (skillCanTake(k, set)) { tree.taken.push(k); set.add(k); } });
        syncSkillPoints();
        markBeginnerFlag('skill');
        pendingAlloc.skills = {};
        updateUI();
        saveGame();
    });
}

function resetPendingSkills() { pendingAlloc.skills = {}; updateUI(); }

function renderPendingBars() {
    const sBar = document.getElementById('stat-pending-bar');
    if (sBar) {
        const total = pendingStatTotal();
        if (total > 0) {
            const parts = Object.entries(pendingAlloc.stats).filter(([, n]) => n > 0).map(([k, n]) => `${STAT_FULL_NAMES[k]} +${n}`).join(', ');
            sBar.innerHTML = `<div class="p-2 rounded-lg bg-amber-500/10 border border-amber-500/40 flex flex-col gap-2 text-[10px]">
                <span class="text-amber-200">Pending: ${parts} (${total} pt)</span>
                ${ynButtonsHTML('resetPendingStats()', 'confirmPendingStats()', `Confirm ${total} pt`)}${derivedPreviewRows()}</div>`;
        } else {
            sBar.innerHTML = '';
        }
    }
    const kBar = document.getElementById('skill-pending-bar');
    if (kBar) {
        const total = pendingSkillTotal();
        if (total > 0) {
            kBar.innerHTML = `<div class="p-2 rounded-lg bg-purple-500/10 border border-purple-500/40 flex flex-col gap-2 text-[10px]">
                ${ynButtonsHTML('resetPendingSkills()', 'confirmPendingSkills()', `Confirm ${total} SP`)}</div>`;
        } else {
            kBar.innerHTML = '';
        }
    }
}

function confirmAction(title, message, onConfirm) {
    window.pendingConfirmAction = onConfirm;
    showModal(title, '', `
        <p class="text-xs text-slate-300 mb-4">${message}</p>
        <div class="flex gap-2">
            <button onclick="closeModal()" class="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer transition">Cancel</button>
            <button onclick="runConfirmedAction()" class="flex-1 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-xl text-xs cursor-pointer transition">Confirm</button>
        </div>`);
}

function runConfirmedAction() {
    const fn = window.pendingConfirmAction;
    window.pendingConfirmAction = null;
    closeModal();
    if (fn) fn();
}

// Minimize / expand the player panel in combat (HP bar stays visible)
function toggleCombatPlayerPanel() {
    const body = document.getElementById('combat-player-body');
    const btn = document.getElementById('combat-player-toggle');
    if (!body) return;
    const hidden = body.classList.toggle('hidden');
    if (btn) btn.innerText = hidden ? '▸ Expand' : '▾ Minimize';
}

// Mail & Quests Rendering Functions
// Server mail being claimed right now (not saved: a page reload simply tries again)
const mailClaimBusy = new Set();

async function claimMail(mailId) {
    if (!player.mailBox) return;
    let mail = player.mailBox.find(m => m.id === mailId);
    if (!mail || mail.claimed || mailClaimBusy.has(mailId)) return;
    // Potions need bag room before anything is claimed; the mail stays unclaimed if it does not fit
    const potionRewards = Object.entries(mail.rewards.potions || {}).filter(([, q]) => q > 0);
    for (const [id, q] of potionRewards) {
        const template = GOLD_SHOP_CONSUMABLES.find(i => i.id === id && i.type === 'potion');
        if (template && countFreeCapacity(template) < q) {
            floatFailAt('Inventory is full!');
            return;
        }
    }
    // Server mail (friend gifts): the server marks it claimed and returns the rewards it stored
    if (mail.serverId) {
        mailClaimBusy.add(mailId);
        const res = await claimServerMail(mail.serverId);
        mailClaimBusy.delete(mailId);
        if (res.error) {
            floatFailAt(res.error);
            return;
        }
        mail.rewards = res.rewards;
        if (!res.rewards || Object.keys(res.rewards).length === 0) logMessage(`[Mail] "${mail.title}" was already claimed on another device`, 'drop');
    }
    // A gear reward needs a free bag slot; keep the mail unclaimed if the bag is full
    // Build the gear first: if it cannot be made, the mail stays unclaimed
    const gear = mail.rewards.gear ? makeMailGear(mail.rewards.gear.slot, mail.rewards.gear.lv) : null;
    if (mail.rewards.gear && !gear) {
        floatFailAt('Gear reward cannot be created');
        return;
    }
    const bossHelm = mail.rewards.bossHelm ? makeBossHelmItem(mail.rewards.bossHelm) : null;
    if (mail.rewards.bossHelm && !bossHelm) {
        floatFailAt('Boss helm reward cannot be created');
        return;
    }
    // Auction items (market mail) are full gear objects; each one needs a free bag slot
    const marketItems = Array.isArray(mail.rewards.items) ? mail.rewards.items.filter(it => it && it.name) : [];
    const freeSlots = Array.isArray(player.inventory) ? openInventory().filter(s => s === null).length : 0;
    const slotsNeeded = (gear ? 1 : 0) + (bossHelm ? 1 : 0) + marketItems.length + (mail.rewards.planks ? 1 : 0) + (mail.rewards.refineOre ? 1 : 0);
    if (slotsNeeded > 0 && freeSlots < slotsNeeded) {
        floatFailAt('Inventory is full!');
        return;
    }

    mail.claimed = true;
    if (mail.rewards.gold) player.gold += mail.rewards.gold;
    if (mail.rewards.diamonds) player.diamonds += mail.rewards.diamonds;
    if (mail.rewards.refiningStones) player.refiningStones += mail.rewards.refiningStones;
    if (mail.rewards.resurrection) player.resurrectionPotions = (player.resurrectionPotions || 0) + mail.rewards.resurrection;
    // VIP days are added after any VIP time already left
    if (mail.rewards.vipDays) player.vipUntil = Math.max(Date.now(), player.vipUntil || 0) + mail.rewards.vipDays * 24 * 60 * 60 * 1000;
    // LV rewards: each level is granted through checkLevelUps (stat points and SP as usual), capped at the max levels
    for (let i = 0; i < (mail.rewards.baseLv || 0) && player.baseLv < MAX_BASE_LV; i++) {
        player.baseExp = player.baseMaxExp;
        checkLevelUps();
    }
    for (let i = 0; i < (mail.rewards.classLv || 0) && player.jobLv < MAX_CLASS_LV; i++) {
        player.jobExp = player.jobMaxExp;
        checkLevelUps();
    }
    if (mail.rewards.baseExp || mail.rewards.classExp) {
        player.baseExp += mail.rewards.baseExp || 0;
        player.jobExp += mail.rewards.classExp || 0;
        checkLevelUps();
    }
    if (gear) addItemToInventory(gear);
    if (bossHelm) addItemToInventory(bossHelm);
    marketItems.forEach(it => addItemToInventory(JSON.parse(JSON.stringify(it))));
    // Warded Tower share: planks, refine ore and elemental stones
    if (mail.rewards.planks) addItemToInventory({ ...PLANK_ITEM, qty: mail.rewards.planks });
    if (mail.rewards.refineOre) addItemToInventory({ ...REFINE_MATERIAL_ITEMS[2], qty: mail.rewards.refineOre });
    if (mail.rewards.elementStones) {
        if (!player.elementStones) player.elementStones = { fire: 0, wind: 0, earth: 0, water: 0 };
        Object.entries(mail.rewards.elementStones).forEach(([el, n]) => { player.elementStones[el] = (player.elementStones[el] || 0) + n; });
    }
    if (mail.rewards.chest) openChest(mail.rewards.chest);
    // Potions (friend gifts, rewards): they stack in the bag like shop potions
    for (const [id, q] of Object.entries(mail.rewards.potions || {})) {
        const template = GOLD_SHOP_CONSUMABLES.find(i => i.id === id && i.type === 'potion');
        if (template && q > 0) addItemToInventory({ ...template, qty: q });
    }

    logMessage(`[Mail] Claimed rewards from "${mail.title}"`, 'drop');
    renderMailBox();
    updateUI();
    saveGame();
}

// The boss helm of a level (the same item a campaign boss drops), rolled at R5 like mail gear. Returns null if the level has none.
function makeBossHelmItem(lv) {
    const template = (HELMET_DROP_POOL[lv] || [])[0];
    return template ? generatePoEItem(template, 5, 1) : null;
}

// Random R5 gear for a mail reward: a drop template of that slot at exactly that level. Returns null if none exists.
function makeMailGear(slot, lv) {
    const cands = [];
    Object.values(GEAR_POOL).forEach(list => list.forEach(i => { if (i.slot === slot && (i.levelReq || 1) === lv) cands.push(i); }));
    if (cands.length === 0) return null;
    const template = cands[Math.floor(Math.random() * cands.length)];
    return generatePoEItem(template, 5);
}

// Short reward summary shown under a mail's message
function mailRewardText(r) {
    const parts = [];
    if (r.gold) parts.push(`${r.gold} ${tr('mail.gold')}`);
    if (r.diamonds) parts.push(`${r.diamonds} ${tr('mail.diamonds')}`);
    if (r.refiningStones) parts.push(`${r.refiningStones} ${tr('mail.refining')}`);
    if (r.resurrection) parts.push(`${r.resurrection} ${tr('mail.resurrection')}`);
    if (r.vipDays) parts.push(`${r.vipDays} ${tr('mail.vipday')}`);
    for (const [id, q] of Object.entries(r.potions || {})) {
        if (q > 0) parts.push(`${q} ${(GOLD_SHOP_CONSUMABLES.find(i => i.id === id) || { name: id }).name}`);
    }
    if (r.baseLv) parts.push(`${r.baseLv} ${tr('mail.baselv')}`);
    if (r.classLv) parts.push(`${r.classLv} ${tr('mail.classlv')}`);
    if (r.baseExp) parts.push(`${r.baseExp} ${tr('mail.baseexp')}`); // mails sent before the LV rewards
    if (r.classExp) parts.push(`${r.classExp} ${tr('mail.classexp')}`);
    for (const it of Array.isArray(r.items) ? r.items : []) if (it && it.name) parts.push(it.name); // auction items
    if (r.chest) parts.push(`${r.chest[0].toUpperCase() + r.chest.slice(1)} Chest`);
    if (r.gear) parts.push(`${(MAIL_GEAR_SLOTS.find(s => s[0] === r.gear.slot) || [0, r.gear.slot])[1]} Lv ${r.gear.lv} (R5)`);
    if (r.bossHelm) parts.push(`${(HELMET_DROP_POOL[r.bossHelm] || [{ name: 'Boss Helm' }])[0].name} (R5)`);
    return parts.join(', ');
}

// Gear slots that have drop templates (GEAR_POOL), with the levels each slot has
const MAIL_GEAR_SLOTS = [['weapon', 'Weapon'], ['shield', 'Shield'], ['armor', 'Armor'], ['garment', 'Garment'], ['footgear', 'Boots'], ['ring', 'Ring']];
function mailGearLevels(slot) {
    const lv = new Set();
    Object.values(GEAR_POOL).forEach(list => list.forEach(i => { if (i.slot === slot) lv.add(i.levelReq || 1); }));
    return [...lv].sort((a, b) => a - b);
}
// Fills the level dropdown with the levels that exist for the chosen slot
function refreshMailGearLevels() {
    const slot = document.getElementById('mail-gear-slot')?.value;
    const sel = document.getElementById('mail-gear-lv');
    if (!sel) return;
    const levels = slot ? mailGearLevels(slot) : [];
    sel.innerHTML = levels.length ? levels.map(l => `<option value="${l}">Lv ${l}</option>`).join('') : '<option value="">-</option>';
}

// In-game mail sender (for testing): writes a mail into the player's own mailbox
// Settings > Send Feedback: writes to the feedback table (signed-in players only)
function openFeedbackForm() {
    showModal('Send Feedback', 'Tell us what you think, or what is broken. Max 1,000 characters.', `
        <textarea id="feedback-text" maxlength="1000" rows="5" style="width:100%; padding:10px; border-radius:8px; color:#e9edf5; background:#0b1322; border:1px solid #26344f; font-size:18px;"></textarea>
        <p id="feedback-status" style="color:#fca5a5; margin:8px 0 0; font-size:16px; min-height:20px;"></p>
        <button onclick="sendFeedback()" style="margin-top:8px; padding:10px 20px; border-radius:10px; background:#7c3aed; color:#fff; font-weight:700; font-size:18px; cursor:pointer;">Send</button>`);
}

async function sendFeedback() {
    const box = document.getElementById('feedback-text');
    const status = document.getElementById('feedback-status');
    const msg = (box?.value || '').trim();
    if (!msg) { if (status) status.textContent = 'Please write a message first.'; return; }
    if (!cloudClient || !cloudUserId) { if (status) status.textContent = 'Sign in to send feedback.'; return; }
    try {
        const { error } = await cloudClient.from('feedback').insert({ player_name: (player && player.name) || '', message: msg.slice(0, 1000) });
        if (error) throw error;
        floatSuccessAt('Feedback sent. Thank you!');
    } catch (e) {
        console.warn('Feedback failed:', e);
        if (status) status.textContent = 'Could not send. Please try again later.';
    }
}

function openSendMailForm() {
    if (window.isOwnerAccount !== true) return; // developer only
    const opt = (v, l) => `<option value="${v}">${l}</option>`;
    const field = 'px-2 py-1 bg-slate-950 border border-slate-700 rounded text-slate-100 w-full';
    showModal('Send Mail', '', `
        <div class="flex flex-col gap-2 text-left text-sm">
            <label>Send to (blank = my mailbox; or a player name / ID) <input id="mail-to" placeholder="Blank = me" class="${field}"></label>
            <label>Title <input id="mail-title" value="Test Mail" class="${field}"></label>
            <label>Sender <input id="mail-sender" value="Game Master" class="${field}"></label>
            <label>Message <textarea id="mail-message" rows="2" class="${field}">A gift for you.</textarea></label>
            <div class="grid grid-cols-3 gap-2">
                <label>Gold <input id="mail-gold" type="number" min="0" value="0" class="${field}"></label>
                <label>Diamonds <input id="mail-diamonds" type="number" min="0" value="0" class="${field}"></label>
                <label>Resurrection <input id="mail-res" type="number" min="0" value="0" class="${field}"></label>
            </div>
            <label>Chest <select id="mail-chest" class="${field}">${opt('', 'None')}${opt('copper', 'Copper')}${opt('silver', 'Silver')}${opt('gold', 'Gold')}</select></label>
            <div class="grid grid-cols-2 gap-2">
                <label>Base LV <input id="mail-base-lv" type="number" min="0" value="0" class="${field}"></label>
                <label>Class LV <input id="mail-class-lv" type="number" min="0" value="0" class="${field}"></label>
            </div>
            <div class="grid grid-cols-2 gap-2">
                <label>Gear (R5) <select id="mail-gear-slot" onchange="refreshMailGearLevels()" class="${field}">${opt('', 'None')}${MAIL_GEAR_SLOTS.map(([v, l]) => opt(v, l)).join('')}</select></label>
                <label>Gear Lv <select id="mail-gear-lv" class="${field}"><option value="">-</option></select></label>
            </div>
            <label>Boss Helm (R5) <select id="mail-boss-helm" class="${field}">${opt('', 'None')}${Object.keys(HELMET_DROP_POOL).map(lv => opt(lv, `Lv ${lv} ${HELMET_DROP_POOL[lv][0].name}`)).join('')}</select></label>
            <button onclick="sendPlayerMail()" class="mt-2 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-lg cursor-pointer">Send to Mailbox</button>
        </div>`);
}

async function sendPlayerMail() {
    const val = id => document.getElementById(id)?.value ?? '';
    const num = id => Math.max(0, Math.floor(Number(val(id)) || 0));
    const rewards = {};
    if (num('mail-gold')) rewards.gold = num('mail-gold');
    if (num('mail-diamonds')) rewards.diamonds = num('mail-diamonds');
    if (num('mail-res')) rewards.resurrection = num('mail-res');
    if (val('mail-chest')) rewards.chest = val('mail-chest');
    if (num('mail-base-lv')) rewards.baseLv = num('mail-base-lv');
    if (num('mail-class-lv')) rewards.classLv = num('mail-class-lv');
    if (val('mail-gear-slot') && val('mail-gear-lv')) rewards.gear = { slot: val('mail-gear-slot'), lv: Number(val('mail-gear-lv')) };
    if (val('mail-boss-helm')) rewards.bossHelm = Number(val('mail-boss-helm'));
    // A name or ID in "Send to" goes to that player's server mailbox
    const to = val('mail-to').trim();
    if (to) {
        if (!cloudClient || !cloudUserId) { showFloatNotice('Sign in to send mail to a player.'); return; }
        const { data, error } = await cloudClient.rpc('admin_send_mail', {
            p_to: to, p_title: val('mail-title').trim() || 'Mail', p_sender: val('mail-sender').trim() || 'System',
            p_message: val('mail-message'), p_rewards: rewards
        });
        if (error) { showFloatNotice(error.message || 'Could not send mail.'); return; }
        closeModal();
        logMessage(`[Mail] Sent a mail to ${data || to}`, 'drop');
        return;
    }
    if (!player.mailBox || player.mailBox.length === 0) player.mailBox = createWelcomeMail();
    player.mailBox.unshift({
        id: Date.now(),
        title: val('mail-title').trim() || 'Mail',
        sender: val('mail-sender').trim() || 'System',
        message: val('mail-message'),
        rewards,
        claimed: false,
        sentAt: Date.now()
    });
    closeModal();
    logMessage('[Mail] Sent a mail to your mailbox', 'drop');
    renderMailBox();
    updateUI();
    saveGame();
}

// Sent time shown on a mail: sentAt if stored, else the id when it is a timestamp (VIP mails), else blank (welcome mail)
function mailTimeText(m) {
    const t = m.sentAt || (m.id > 1e12 ? m.id : 0);
    if (!t) return '';
    return new Date(t).toLocaleString(currentLanguage === 'th' ? 'th-TH' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Deletes a mail. An unclaimed mail with rewards asks first, so the rewards are not lost by accident.
function deleteMail(mailId) {
    const mail = (player.mailBox || []).find(m => m.id === mailId);
    if (!mail) return;
    // Server mail stays on the server until it is claimed, so deleting it first would bring it back on the next sync
    if (mail.serverId && !mail.claimed) {
        floatFailAt(tr('mail.claimfirst'));
        return;
    }
    const remove = () => {
        player.mailBox = player.mailBox.filter(m => m.id !== mailId);
        renderMailBox();
        updateUI();
        saveGame();
    };
    if (!mail.claimed && mailRewardText(mail.rewards || {})) {
        confirmAction('Delete Mail', 'This mail has rewards you have not claimed. Delete it anyway?', remove);
    } else {
        remove();
    }
}
// Mail page: the list on the left (subject, sender, date, read light), the selected mail on the right with its attachments
let mailSelectedId = null;
// Every attachment is an icon cell: { name, icon (html), qty }
function mailAttachmentCells(r) {
    const cells = [];
    const pic = src => `<img src="${src}" alt="" style="width:64px;height:64px;object-fit:contain;">`;
    if (r.gold) cells.push({ name: `${r.gold} Gold`, icon: pic('assets/icons/goldiconsmall_q85.webp'), qty: r.gold });
    if (r.diamonds) cells.push({ name: `${r.diamonds} Diamonds`, icon: pic('assets/icons/diamondiconsmall_q85.webp'), qty: r.diamonds });
    if (r.refiningStones) cells.push({ name: 'Refining Stone', icon: pic('assets/shop/diamond/refiningstone.png'), qty: r.refiningStones });
    if (r.resurrection) cells.push({ name: 'Resurrection Potion', icon: pic('assets/shop/diamond/resurrectionpotion.png'), qty: r.resurrection });
    if (r.chest) cells.push({ name: `${r.chest[0].toUpperCase() + r.chest.slice(1)} Chest`, icon: chestIconHTML(r.chest, 64), qty: 1 });
    for (const [id, q] of Object.entries(r.potions || {})) {
        if (!(q > 0)) continue;
        const item = GOLD_SHOP_CONSUMABLES.find(i => i.id === id) || { name: id };
        cells.push({ name: item.name, icon: itemIconHTML(item, 64), qty: q, item });
    }
    for (const it of Array.isArray(r.items) ? r.items : []) if (it && it.name) cells.push({ name: it.name, icon: itemIconHTML(it, 64), qty: 1, item: it });
    return cells;
}
// Clicking an item attachment opens the inventory-style detail panel (read only: no equip, sell or lock here)
function showMailItemDetail(mailId, idx, refresh = false) {
    const mail = (player.mailBox || []).find(m => m.id === mailId);
    const item = mail && mailAttachmentCells(mail.rewards || {})[idx] ? mailAttachmentCells(mail.rewards || {})[idx].item : null;
    if (!item) return;
    const key = 'mail:' + mailId + ':' + idx;
    if (!refresh && isDetailOpen(key)) { closeInvDetail(); return; }
    window.invDetailIndex = null;
    window.invDetailKey = key;
    const isEquip = !!item.slot;
    const isPotion = item.type === 'potion';
    const rarity = RARITY_INFO[item.rarity];
    const kind = isEquip ? item.slot : (isPotion ? 'Consumable' : 'Item');
    const title = item.name + (item.refineLevel > 0 ? ` +${item.refineLevel}` : '');
    const panel = document.getElementById('inv-detail-panel');
    if (!panel) return;
    ddFill(panel, {
        close: 'closeInvDetail()',
        icon: itemIconHTML(item, 80),
        source: itemSourceHTML(item),
        name: title,
        meta: `${kind} · ${rarity ? rarity.name : ''}${isEquip ? ` · Requires Lv ${item.levelReq || 1}` : ''}`,
        tier: item.rarity, // name and icon frame use the gear tier colour
        stats: isPotion ? `<span>Restores ${potionHealText(item)} · Qty ${item.qty || 1}</span>` : '',
        compare: isEquip && !NO_GEAR_SLOTS.includes(item.slot) ? compareHTML(item, equippedForCompare(item)) : '',
        lore: !isEquip ? (item.lore || item.desc || '') : '',
        price: '',
        primary: '', secondary: []
    });
    panel.style.left = '0px';
    panel.style.width = '756px';
    panel.style.display = 'block';
}
function selectMail(id) {
    mailSelectedId = id;
    renderMailBox();
}
function renderMailBox() {
    const menu = document.getElementById('mail-menu');
    const detail = document.getElementById('mail-detail');
    if (!menu || !detail) return;
    if (!Array.isArray(player.mailBox)) player.mailBox = createWelcomeMail();
    const box = player.mailBox;
    if (box.length === 0) {
        menu.innerHTML = '<p class="ml-empty">No mail.</p>';
        detail.innerHTML = '';
        mailSelectedId = null;
        return;
    }
    if (!box.some(m => m.id === mailSelectedId)) mailSelectedId = box[0].id;
    const sel = box.find(m => m.id === mailSelectedId);
    if (!sel.read) { sel.read = true; updateTownAlerts(); } // opening a mail marks it read (the light turns green); the alert clears once all are read

    const meta = m => `${escapeHtml(m.sender || '')}${mailTimeText(m) ? ' · ' + mailTimeText(m) : ''}`;
    menu.innerHTML = box.map(m => `
        <div class="ml-row${m.id === mailSelectedId ? ' on' : ''}" onclick="selectMail(${m.id})">
            <span class="ml-dot${m.read ? ' read' : ''}"></span>
            <div class="ml-text">
                <div class="ml-subj">${escapeHtml(m.title || '')}</div>
                <div class="ml-meta">${meta(m)}</div>
            </div>
        </div>`).join('');

    const r = sel.rewards || {};
    const cells = mailAttachmentCells(r);
    // Only the level and EXP rewards stay as text; everything else is an icon cell
    const text = mailRewardText({ ...r, gold: 0, diamonds: 0, refiningStones: 0, resurrection: 0, chest: null, potions: {}, items: [] });
    detail.innerHTML = `
        <div class="ml-d-title">${escapeHtml(sel.title || '')}</div>
        <div class="ml-d-meta">${meta(sel)}</div>
        <div class="ml-d-body">${escapeHtml(sel.message || '')}</div>
        ${cells.length || text ? '<div class="ml-att-label">Attached</div>' : ''}
        ${text ? `<div class="ml-att-text">${escapeHtml(text)}</div>` : ''}
        <div class="ml-att">${cells.map((c, i) => `<div title="${escapeHtml(c.name)}"${c.item ? ` onclick="showMailItemDetail(${sel.id}, ${i})"` : ''} class="ml-slot${c.item ? ' cursor-pointer' : ''}" style="${REWARD_SLOT_BG}">${c.icon}${c.qty > 1 ? `<span class="ml-qty">${c.qty}</span>` : ''}</div>`).join('')}</div>
        <div class="ml-foot">
            <button class="ml-del" onclick="deleteMail(${sel.id})">Delete</button>
            ${sel.claimed ? '<span class="ml-claimed">Claimed</span>' : `<button class="ml-claim" onclick="claimMail(${sel.id})">Claim</button>`}
        </div>`;
}

function claimQuestMilestone(count) {
    if (player.questMilestoneClaimed[count]) return;
    player.questMilestoneClaimed[count] = true;
    let chestType = count === 1 ? 'copper' : (count === 2 ? 'silver' : 'gold');
    openChest(chestType);
    renderQuestsView();
}

// Chest rewards: a stack of healing potions (count inclusive), then armory gear with a rarity roll per item
const CHEST_REWARDS = {
    // mats: chance (0-1) per chest to drop one refine material: 1 Ingot, 2 Bar, 3 Alloy (see REFINE_MATERIAL_ITEMS)
    // plank: chance per chest to drop Planks, and the quantity range
    copper: { potion: 'potion_minor', potionMin: 3, potionMax: 5, rarities: [2], items: 1, diamonds: 1, mats: { 1: 0.3 }, plank: { chance: 0.3, min: 1, max: 1 } },
    silver: { potion: 'potion_med',   potionMin: 3, potionMax: 5, rarities: [3, 4], items: 1, diamonds: 5,mats: { 1: 0.3, 2: 0.1 }, plank: { chance: 0.4, min: 1, max: 2 } },
    gold:   { potion: 'potion_large', potionMin: 3, potionMax: 5, rarities: [3, 4, 5], items: 2, diamonds: 25,mats: { 1: 0.3, 2: 0.15, 3: 0.05 }, plank: { chance: 0.5, min: 2, max: 3 } },
    costume: { potion: null, rarities: [], items: 0, costume: true }, // one random costume from COSTUME_BOX_POOL
    pet: { potion: null, rarities: [], items: 0, pet: true } // one random pet from PET_BOX_POOL
};

// Reward popups show item icons (gold shows the coin icon and amount)
const REWARD_SLOT_BG = "background-image:url('assets/pages/character/inventoryslot2.png'); background-size:100% 100%;";
function rewardCellHTML(item) {
    return `<div title="${item.name}" class="flex items-center justify-center" style="width:96px;height:92px;${REWARD_SLOT_BG}">${itemIconHTML(item)}</div>`;
}
function rewardPopupHTML(title, cells, extra = '') {
    return `<div class="flex flex-col items-center gap-3 text-center">
        <div class="text-slate-300 text-sm">${title}</div>
        <div class="flex flex-wrap justify-center items-center gap-3">${cells}</div>
        ${extra}
        <button onclick="closeModal()" class="w-full mt-2 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold rounded-xl">Confirm</button>
    </div>`;
}
function potionCellHTML(item, qty) {
    return `<div title="${item.name}" class="flex items-center justify-center relative" style="width:96px;height:92px;${REWARD_SLOT_BG}">${itemIconHTML(item)}<span class="absolute bottom-1 right-2 text-xs font-bold text-amber-200">x${qty}</span></div>`;
}
function diamondCellHTML(amount) {
    return `<div class="flex flex-col items-center gap-1"><img src="assets/icons/diamondiconsmall_q85.webp" alt="" style="width:64px;height:64px;object-fit:contain;"><span class="text-purple-300 font-bold text-sm">${amount} Diamonds</span></div>`;
}
function goldCellHTML(amount) {
    return `<div class="flex flex-col items-center gap-1"><img src="assets/icons/goldiconsmall_q85.webp" alt="" style="width:64px;height:64px;object-fit:contain;"><span class="text-amber-300 font-bold text-sm">${amount} Gold</span></div>`;
}

// Slots that hold no gear stats (pet and costume): no sell, salvage, refine or stat compare
const NO_GEAR_SLOTS = ['pet', 'costume'];
// Costumes and pets have a fixed rarity, the same every time they come out of a box or chest (or the costume shop)
const BOX_RARITY_BY_NAME = {
    'Wanderer Samurai Costume': 3, // rare
    'Christmas Costume': 1,        // common
    'Orange Stray Cat': 1,         // common
    'Midnight Stray Cat': 2        // uncommon (every other costume and pet is uncommon too)
};
// A costume or pet keeps its own rarity; the 10th open picks the rarest one in its pool (see pickBoxReward)
function boxRarityOf(tpl) { return BOX_RARITY_BY_NAME[tpl.name] ?? 2; }
function takeChestOpenIsTenth() {
    player.chestOpens = (player.chestOpens || 0) + 1;
    return player.chestOpens % 10 === 0;
}
// Costume opens only (costume chests and costume boxes): every 10th of these gives a rare costume
function takeCostumeOpenIsTenth() {
    player.costumeOpens = (player.costumeOpens || 0) + 1;
    return player.costumeOpens % 10 === 0;
}
// Pet chest and pet box opens only: every 10th of these gives a rare pet (own count, apart from costumes)
function takePetOpenIsTenth() {
    player.petOpens = (player.petOpens || 0) + 1;
    return player.petOpens % 10 === 0;
}
function chestGearPool() {
    const all = typeof ALL_ARMORY_ITEMS !== 'undefined' ? ALL_ARMORY_ITEMS : [];
    const lv = (typeof player !== 'undefined' && player && player.baseLv) || 1;
    const inRange = all.filter(t => Math.abs((t.levelReq || 1) - lv) <= 10);
    if (inRange.length) return inRange;
    // No gear within 10 levels: use the 10 nearest
    return all.slice().sort((a, b) => Math.abs((a.levelReq || 1) - lv) - Math.abs((b.levelReq || 1) - lv)).slice(0, 10);
}
function openChest(chestType) {
    const cfg = CHEST_REWARDS[chestType] || CHEST_REWARDS.copper;
    const tenth = takeChestOpenIsTenth();
    const potionTemplate = GOLD_SHOP_CONSUMABLES.find(i => i.id === cfg.potion);
    const potionQty = cfg.potionMin + Math.floor(Math.random() * (cfg.potionMax - cfg.potionMin + 1));
    const rewardCells = [];
    if (potionTemplate) {
        addItemToInventory({ ...potionTemplate, qty: potionQty });
        rewardCells.push(potionCellHTML(potionTemplate, potionQty));
    }

    if (cfg.diamonds) {
        player.diamonds = (player.diamonds || 0) + cfg.diamonds;
        rewardCells.push(diamondCellHTML(cfg.diamonds));
    }

    // Refine materials: each one rolls its own chance
    if (cfg.mats) {
        Object.keys(cfg.mats).forEach(tier => {
            if (Math.random() >= cfg.mats[tier]) return;
            const mat = { ...REFINE_MATERIAL_ITEMS[tier], qty: 1 };
            addItemToInventory(mat);
            rewardCells.push(rewardCellHTML(mat));
        });
    }

    if (cfg.plank && Math.random() < cfg.plank.chance) {
        const qty = cfg.plank.min + Math.floor(Math.random() * (cfg.plank.max - cfg.plank.min + 1));
        addItemToInventory({ ...PLANK_ITEM, qty });
        rewardCells.push(potionCellHTML(PLANK_ITEM, qty));
    }

    // Gear level: within 10 levels of the player's base level (closest levels when none is in range)
    const pool = chestGearPool();
    if (pool.length > 0) {
        for (let i = 0; i < cfg.items; i++) {
            let rarity = cfg.rarities[Math.floor(Math.random() * cfg.rarities.length)];
            if (tenth && i === 0) rarity = Math.max(rarity, 2); // every 10th chest: at least rarity 2
            const template = pool[Math.floor(Math.random() * pool.length)];
            const gear = generatePoEItem(template, rarity, 1);
            addItemToInventory(gear);
            rewardCells.push(rewardCellHTML(gear));
        }
    }

    if (cfg.costume && COSTUME_BOX_POOL.length) {
        const costumeTenth = takeCostumeOpenIsTenth();
        const costumeTpl = pickBoxReward(COSTUME_BOX_POOL, costumeTenth);
        const costume = { ...costumeTpl, qty: 1, rarity: boxRarityOf(costumeTpl, costumeTenth) };
        addItemToInventory(costume);
        rewardCells.push(rewardCellHTML(costume));
    }

    if (cfg.pet && PET_BOX_POOL.length) {
        const petTenth = takePetOpenIsTenth();
        const petTpl = pickBoxReward(PET_BOX_POOL, petTenth);
        const pet = { ...petTpl, qty: 1, rarity: boxRarityOf(petTpl, petTenth) };
        addItemToInventory(pet);
        rewardCells.push(rewardCellHTML(pet));
    }

    const showRewards = () => {
        let extra = '';
        const kind = cfg.costume ? 'costume' : (cfg.pet ? 'pet' : null);
        if (kind) {
            const left = opensToTenth(kind);
            const what = kind === 'costume' ? 'costume' : 'pet';
            const green = 'font-weight:700; color:#4ade80;'; // inline: the prebuilt Tailwind CSS has no green-400 class
            const msg = left === 1
                ? `Next ${what} open <b style="${green}">guarantees</b> a rare ${what}`
                : `<b style="${green}">${left}</b> more ${what} opens to guarantee a rare ${what}`;
            extra = `<div class="text-center text-xs text-slate-300 mt-2">${msg}</div>`;
        }
        showModal("Chest Opened!", '', rewardPopupHTML('You received:', rewardCells.join('')) + extra);
    };
    if (CHEST_OPEN_FRAMES[chestType]) playChestOpen(chestType, showRewards);
    else showRewards();
    updateUI();
    saveGame();
}

// Chest opening animation for copper, silver and gold (total 3.0 s each). Frame 2 holds with a shake; the final frame gets a light burst.
// Chest art version: bump when the chest pictures are re-cut so browsers do not show old frames
const CHEST_ART_VER = '20261121b';
function chestFrames(type) {
    return [
        { src: `assets/chest/${type}/${type}c0_q85.webp?v=${CHEST_ART_VER}`, ms: 500 },
        { src: `assets/chest/${type}/${type}c1_q85.webp?v=${CHEST_ART_VER}`, ms: 1000, shake: true },
        { src: `assets/chest/${type}/${type}c2_q85.webp?v=${CHEST_ART_VER}`, ms: 400 },
        { src: `assets/chest/${type}/${type}c3_q85.webp?v=${CHEST_ART_VER}`, ms: 400 },
        { src: `assets/chest/${type}/${type}c4_q85.webp?v=${CHEST_ART_VER}`, ms: 700, burst: true }
    ];
}
const CHEST_OPEN_FRAMES = {
    copper: chestFrames('copper'), silver: chestFrames('silver'), gold: chestFrames('gold'), costume: chestFrames('costume'),
    // Pet chest: 4 frames (closed with lightning, lid lifting, burst, open with glow)
    pet: [
        { src: `assets/chest/pet/petopen1_q85.webp?v=${CHEST_ART_VER}`, ms: 500 },
        { src: `assets/chest/pet/petopen2_q85.webp?v=${CHEST_ART_VER}`, ms: 1000, shake: true },
        { src: `assets/chest/pet/petopen3_q85.webp?v=${CHEST_ART_VER}`, ms: 400 },
        { src: `assets/chest/pet/petopen4_q85.webp?v=${CHEST_ART_VER}`, ms: 700, burst: true }
    ]
};
function playChestOpen(chestType, onDone) {
    const frames = CHEST_OPEN_FRAMES[chestType] || CHEST_OPEN_FRAMES.copper;
    const overlay = document.createElement('div');
    overlay.id = 'chest-open-overlay';
    const img = document.createElement('img');
    overlay.appendChild(img);
    document.body.appendChild(overlay);
    // The overlay closes only when the animation has finished AND the chest sound has ended
    let framesDone = false, soundDone = false; // the sound starts after a 1 s delay (1.5 s for silver and gold; see below)
    let finished = false;
    const finish = () => {
        if (finished || !framesDone || !soundDone) return;
        finished = true;
        overlay.remove();
        if (onDone) onDone();
    };
    setTimeout(() => {
        const audio = playSfx(SFX.chestOpen);
        if (!audio) { soundDone = true; finish(); return; } // effects off: nothing to wait for
        const markSoundDone = () => { soundDone = true; finish(); };
        audio.addEventListener('ended', markSoundDone);
        audio.addEventListener('error', markSoundDone);
        setTimeout(markSoundDone, 10000); // safety: never leave the overlay stuck
    }, chestType === 'copper' ? 1000 : 1500); // silver, gold, costume and pet start 0.5 s later
    let i = 0;
    const showFrame = () => {
        const f = frames[i];
        img.src = f.src;
        img.classList.toggle('chest-shake', !!f.shake);
        if (f.burst) {
            const burst = document.createElement('div');
            burst.className = 'chest-burst';
            overlay.appendChild(burst);
        }
        setTimeout(() => {
            i++;
            if (i < frames.length) showFrame();
            else { framesDone = true; finish(); } // the last frame holds until the sound ends
        }, f.ms);
    };
    showFrame();
}

function renderQuestsView() {
    let container = document.getElementById('quests-container');
    if (!container) return;
    container.innerHTML = '';

    if (!player.dailyQuests || player.dailyQuests.length === 0) {
        player.dailyQuests = rollDailyQuests();
    }

    let completedCount = player.dailyQuests.filter(q => q.completed).length;

    container.innerHTML = `
        <div class="p-3 bg-slate-950 rounded-xl border border-amber-500/30 mb-3 flex flex-col gap-2">
            <span class="text-xs font-bold text-amber-300">${tr('quest.milestones')} (${completedCount} / 3 ${tr('quest.completed')})</span>
            <div class="grid grid-cols-3 gap-2 mt-1">
                <button onclick="claimQuestMilestone(1)" ${completedCount < 1 || player.questMilestoneClaimed[1] ? 'disabled' : ''} class="p-2 bg-slate-900 border border-amber-500/40 rounded text-center text-[10px] cursor-pointer disabled:opacity-50">
                    <span class="block font-bold text-amber-400">${tr('quest.m1')}</span>
                    <img src="assets/chest/copper/coppercsmall_q85.webp" alt="Copper Chest" class="block mx-auto" style="width:90px; height:72px;">
                    ${player.questMilestoneClaimed[1] ? `<span class="text-emerald-400 block">${tr('quest.claimed')}</span>` : ''}
                </button>
                <button onclick="claimQuestMilestone(2)" ${completedCount < 2 || player.questMilestoneClaimed[2] ? 'disabled' : ''} class="p-2 bg-slate-900 border-slate-500/40 rounded text-center text-[10px] cursor-pointer disabled:opacity-50">
                    <span class="block font-bold text-slate-300">${tr('quest.m2')}</span>
                    <img src="assets/chest/silver/silvercsmall_q85.webp" alt="Silver Chest" class="block mx-auto" style="width:90px; height:72px;">
                    ${player.questMilestoneClaimed[2] ? `<span class="text-emerald-400 block">${tr('quest.claimed')}</span>` : ''}
                </button>
                <button onclick="claimQuestMilestone(3)" ${completedCount < 3 || player.questMilestoneClaimed[3] ? 'disabled' : ''} class="p-2 bg-slate-900 border-purple-500/40 rounded text-center text-[10px] cursor-pointer disabled:opacity-50">
                    <span class="block font-bold text-purple-300">${tr('quest.m3')}</span>
                    <img src="assets/chest/gold/goldcsmall_q85.webp" alt="Gold Chest" class="block mx-auto" style="width:90px; height:72px;">
                    ${player.questMilestoneClaimed[3] ? `<span class="text-emerald-400 block">${tr('quest.claimed')}</span>` : ''}
                </button>
            </div>
        </div>
    `;

    player.dailyQuests.forEach((q, i) => {
        let pct = Math.min(100, Math.floor((q.current / q.target) * 100));
        // Refresh: a watched ad swaps this quest for another one; under every quest, off once it is finished
        // Parchment colours so the text reads on the quest page (the game's dark button style does not)
        const rerollStyle = q.completed
            ? 'background:#cbb68a; color:#5a4628; border:2px solid #9c8254;'
            : 'background:#f3e3bd; color:#3b2a14; border:2px solid #8a6a3a;';
        const refresh = `<button id="quest-reroll-${i}" onclick="rerollDailyQuest(${i})" ${q.completed ? 'disabled' : ''} style="${rerollStyle} font-weight:700; font-size:12px; padding:6px 10px; border-radius:10px; width:100%; cursor:${q.completed ? 'not-allowed' : 'pointer'};">${q.completed ? 'Completed' : '▶ Watch ad to refresh'}</button>`;
        container.innerHTML += `
            <div class="flex flex-col gap-1.5">
            <div class="p-3 bg-slate-950/80 rounded-xl border border-slate-800 flex flex-col gap-1.5 text-xs">
                <div class="flex justify-between items-center">
                    <span class="font-bold text-slate-200">${questTitle(q)}</span>
                    <span class="font-mono text-[10px] ${q.completed ? 'text-emerald-400' : 'text-amber-400'}">${q.current} / ${q.target}</span>
                </div>
                <span class="text-[10px] text-slate-400">${questDesc(q)}</span>
                <div class="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
                    <div class="bg-amber-500 h-full transition-all duration-300" style="width: ${pct}%"></div>
                </div>
            </div>
            ${refresh}
            </div>
        `;
    });
}
// Refresh a daily quest after watching a rewarded ad (js/rewarded-ad.js). The new quest is a different type not already on the list, at a new tier.
const QUEST_AD_SECONDS = 5;
let questAdTimer = null;
function rerollDailyQuest(index) {
    const q = player.dailyQuests && player.dailyQuests[index];
    if (!q || q.completed || questAdTimer) return;
    // Rewarded ad (a real AdMob ad in the Android app, a countdown on the website), then a new quest
    questAdTimer = playRewardedAd('quest-reroll', QUEST_AD_SECONDS, (left) => {
        const btn = document.getElementById('quest-reroll-' + index);
        if (btn) { btn.disabled = true; btn.style.background = '#e9d6a6'; btn.style.color = '#3b2a14'; btn.textContent = `Watching ad… ${left}s`; }
    }, () => {
        questAdTimer = null;
        const cur = player.dailyQuests[index];
        if (cur && !cur.completed) {
            const taken = player.dailyQuests.map(x => x.id);
            const types = Object.keys(DAILY_QUEST_POOL).filter(t => !taken.includes(DAILY_QUEST_POOL[t].id));
            if (types.length) player.dailyQuests[index] = makeDailyQuest(types[Math.floor(Math.random() * types.length)]);
        }
        saveGame();
        renderQuestsView();
    }, () => {
        questAdTimer = null; // no ad (Android app): the button can be tapped again
        renderQuestsView();
    });
}

// ---------- INVENTORY FILTER + ELEMENT STATS ----------
const INVENTORY_FILTERS = [
    { key: 'all', label: 'All' }, { key: 'weapon', label: 'Weapon' }, { key: 'shield', label: 'Shield' },
    { key: 'hat', label: 'Hat' }, { key: 'midHead', label: 'Mid Head' }, { key: 'mouth', label: 'Mouth' },
    { key: 'armor', label: 'Armor' }, { key: 'garment', label: 'Garment' }, { key: 'footgear', label: 'Boots' },
    { key: 'ring', label: 'Ring' }, { key: 'pet', label: 'Pet' }, { key: 'costume', label: 'Costume' }, { key: 'potion', label: 'Potion' }
];
let inventoryFilter = 'all';

function itemMatchesFilter(item) {
    if (inventoryFilter === 'all') return true;
    if (!item) return false;
    if (inventoryFilter === 'potion') return item.type === 'potion';
    return item.slot === inventoryFilter;
}

function setInventoryFilter(key) {
    inventoryFilter = key;
    updateUI();
}

function renderInventoryFilters() {
    const el = document.getElementById('inventory-filter');
    if (!el) return;
    // Built once; later refreshes only update the selected value, so an open dropdown is not reset
    let sel = document.getElementById('inventory-gear-filter');
    if (!sel) {
        sel = document.createElement('select');
        sel.id = 'inventory-gear-filter';
        sel.className = 'px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold rounded cursor-pointer transition border border-slate-700';
        sel.innerHTML = INVENTORY_FILTERS.map(f => `<option value="${f.key}">${f.label}</option>`).join('');
        sel.onchange = () => setInventoryFilter(sel.value);
        el.appendChild(sel);
    }
    if (sel.value !== inventoryFilter) sel.value = inventoryFilter;
}

// Element resistance: positive = takes less damage from that element, negative = weakness
function elementResText(v) {
    const val = Math.round(v || 0);
    const cls = val > 0 ? 'text-emerald-300' : (val < 0 ? 'text-red-300' : 'text-slate-400');
    return { text: `${val > 0 ? '+' : ''}${val}%`, cls };
}

function renderElementStats() {
    const derived = getDerivedStats();
    const res = derived.elemRes || {};
    ELEMENT_KEYS.forEach(k => {
        const r = elementResText(res[k]);
        const combatEl = document.getElementById(`combat-res-${k}`);
        if (combatEl) { combatEl.innerText = r.text; combatEl.className = `font-bold ${r.cls}`; }
    });
    const el = document.getElementById('char-element-stats');
    if (!el) return;
    el.innerHTML = `<h4 class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Element Resistance</h4>` +
        ELEMENT_KEYS.map(k => {
            const e = ELEMENTS[k];
            const r = elementResText(res[k]);
            return `<div class="flex justify-between items-center px-2 py-1.5 bg-slate-950/80 rounded-lg border border-slate-800 text-xs"><span class="${e.color}">${e.icon} ${e.name}</span><strong class="font-mono ${r.cls}">${r.text}</strong></div>`;
        }).join('');
}

// During a battle updateUI runs on every attack. The pages that cannot be seen then (inventory, equipment, skills,
// character select, town and tent heroes) are skipped and redrawn on the first page change after the battle
// (switchView). Redrawing them every attack took ~30 ms on a PC and made the battle lag on tablets.
let uiBattleStale = false;
function battleOnScreen() {
    const v = document.getElementById('view-combat');
    return !!v && !v.classList.contains('hidden');
}
function updateUI() {
    const inBattle = battleOnScreen();
    if (inBattle) uiBattleStale = true;
    if (typeof applyHomeArt === 'function') applyHomeArt(); // tent and pet house levels show on screen
    // Wanderer Samurai: a 2px black outline on every pose (CSS, so it stays 2px at any size)
    document.body.classList.toggle('samurai-worn', !!(player.equipped && player.equipped.costume && player.equipped.costume.costumeId === 'wanderer_samurai'));
    if (typeof towerRenderParty === 'function') towerRenderParty(); // Warded Tower party strip
    if (!inBattle && typeof renderCreateStats === 'function') renderCreateStats(); // character select stat window
    if (!inBattle) syncHeroSprites();
    if (typeof updateQuestTabButton === 'function') updateQuestTabButton();
    if (typeof refreshShopAndAlerts === 'function') refreshShopAndAlerts();
    if (!inBattle) renderInventoryFilters();
    renderElementStats();
    let derived = getDerivedStats();
    player.hp = Math.min(player.hp, derived.maxHp);
    player.armor = Math.min(Math.max(0, player.armor || 0), derived.maxArmor); // armor follows the new max when gear changes

    let el = document.getElementById('header-player-name');
    if (el) el.innerText = (player.name || '').slice(0, MAX_NAME_LENGTH);
    el = document.getElementById('combat-player-name');
    if (el) el.innerText = (player.name || '').slice(0, MAX_NAME_LENGTH);
    const vipBadge = document.getElementById('header-vip-badge');
    if (vipBadge) {
        if (isVipActive()) {
            const daysLeft = Math.ceil((player.vipUntil - Date.now()) / (24 * 60 * 60 * 1000));
            vipBadge.innerText = `VIP · ${daysLeft}d`;
            vipBadge.classList.remove('hidden');
        } else {
            vipBadge.innerText = '';
            vipBadge.classList.add('hidden');
        }
    }
    updateAvatarDisplay();

    el = document.getElementById('header-base-lv');
    if (el) el.innerText = player.baseLv;
    el = document.getElementById('header-job-lv');
    if (el) el.innerText = player.jobLv;
    el = document.getElementById('header-gold');
    if (el) el.innerText = `${player.gold} Gold`;
    el = document.getElementById('header-diamonds');
    if (el) el.innerText = player.diamonds;
    el = document.getElementById('town-gold');
    if (el) el.innerText = `${player.gold} Gold`;
    el = document.getElementById('shop-gold-value');
    if (el) el.innerText = player.gold;
    el = document.getElementById('town-diamonds');
    if (el) el.innerText = player.diamonds;
    el = document.getElementById('vip-diamonds');
    if (el) el.innerText = player.diamonds;

    let baseExpPct = Math.min(100, Math.floor((player.baseExp / player.baseMaxExp) * 100));
    let jobExpPct = Math.min(100, Math.floor((player.jobExp / player.jobMaxExp) * 100));
    
    el = document.getElementById('top-base-exp-text');
    if (el) el.innerText = `${player.baseExp} / ${player.baseMaxExp} (${baseExpPct}%)`;
    el = document.getElementById('top-base-exp-bar');
    if (el) el.style.width = `${baseExpPct}%`;
    el = document.getElementById('top-job-exp-text');
    if (el) el.innerText = `${player.jobExp} / ${player.jobMaxExp} (${jobExpPct}%)`;
    el = document.getElementById('top-job-exp-bar');
    if (el) el.style.width = `${jobExpPct}%`;

    syncCombatInfo();

    let eqContainer = inBattle ? null : document.getElementById('equipment-slots-container');
    if (eqContainer) {
        // One graphic per slot, no text. Equipped gear shows its own picture (item.img) when it has one.
        const EQUIP_SLOTS = [
            { slot: 'hat', img: 'headslot.png', x: 79, y: 245 },
            { slot: 'midHead', img: 'middleheadslot.png', x: 445, y: 245 },
            { slot: 'mouth', img: 'lowerheadslot.png', x: 79, y: 351 },
            { slot: 'armor', img: 'armorslot.png', x: 445, y: 351 },
            { slot: 'weapon', img: 'weaponslot.png', x: 79, y: 458 },  // right hand (mock: left column)
            { slot: 'shield', img: 'shieldslot.png', x: 445, y: 458 }, // left hand (mock: right column)
            { slot: 'garment', img: 'garmentslot.png', x: 79, y: 565 },
            { slot: 'footgear', img: 'footslot.png', x: 445, y: 565 },
            { slot: 'ringLeft', img: 'ring.png', x: 79, y: 672 },
            { slot: 'ringRight', img: 'ring.png', x: 445, y: 672 },
            { slot: 'pet', img: 'petslot.png', x: 156, y: 779 },
            { slot: 'costume', img: 'costumeslot.png', x: 262, y: 779 },
            { slot: 'potionSlot', img: 'potionslot.png', x: 368, y: 779 },
        ];
        // Only these slots show the equipped item's picture: hat, middle head, lower head (mouth), left hand (shield) and right hand (weapon). Other slots keep their default graphic.
        const VISUAL_EQUIP_SLOTS = ['hat', 'midHead', 'mouth', 'shield', 'weapon'];
        const eqSlot = ({ slot, img, x, y }) => {
            const gear = player.equipped[slot];
            const has = !!(gear && gear.name && (slot !== 'potionSlot' || gear.qty > 0));
            const base = `assets/pages/character/slots/${img.replace(/\.png$/, '_q85.webp')}`;
            const useVisual = has && gear.img && VISUAL_EQUIP_SLOTS.includes(slot);
            // Equipped gear sits on the inventory slot frame; empty slots keep their own frame
            const src = useVisual ? gear.img : (has ? 'assets/pages/character/inventoryslot2.png' : base);
            // Equipped gear shows its item icon on top of the slot frame (visual slots keep their own picture)
            const iconLayer = has && !useVisual
                ? `<div style="position:absolute; left:0; top:0; width:100%; height:100%; display:flex; align-items:center; justify-content:center; transform:scale(.8); pointer-events:none;">${itemIconHTML(gear)}</div>`
                : '';
            // Worn gear shows its tier as a coloured inner border, as in the inventory bag (scaled to the 77px slot)
            const tierHex = has && slot !== 'potionSlot' && gear.rarity ? (RARITY_HEX[gear.rarity] || '#94a3b8') : '';
            const tierFrame = tierHex ? `<span class="absolute pointer-events-none" style="left:4px; top:4px; right:4px; bottom:4px; border:2px solid ${tierHex}; border-radius:5px; box-shadow: inset 0 0 5px ${tierHex}66;"></span>` : '';
            return `<div data-eq="${slot}" ${slot === 'potionSlot' ? 'id="potion-slot-box"' : ''} ondragover="eqDragOver(event)" ondrop="eqDrop(event, '${slot}')" ${has ? `onclick="showEquippedDetail('${slot}')"` : ''} class="absolute w-[77px] h-[77px] ${has ? 'cursor-pointer hover:brightness-110' : 'opacity-50'}${window.invDetailKey === 'eq:' + slot ? ' inv-selected' : ''}" style="left:${x}px; top:${y}px;">
                <img src="${src}" alt="" class="w-full h-full" style="object-fit:${has && !useVisual ? 'fill' : 'contain'};" onerror="this.onerror=null;this.src='${base}'">
                ${iconLayer}
                ${tierFrame}
                ${slot === 'potionSlot' && has && gear.qty > 1 ? `<span class="absolute bottom-0 right-0.5 text-[10px] font-black leading-tight pointer-events-none" style="color:#fff !important; text-shadow:0 1px 2px #000, 0 0 3px #000;">x${gear.qty}</span>` : ''}
            </div>`;
        };
        eqContainer.innerHTML = EQUIP_SLOTS.map(eqSlot).join('');
    }

    let invGrid = inBattle ? null : document.getElementById('inventory-grid');
    if (invGrid) {
        let invHtml = ''; // built as one string and written once (adding to innerHTML per cell re-parsed the whole grid each time)
        if (!Array.isArray(player.inventory)) player.inventory = new Array(BAG_MAX_SLOTS).fill(null);
        while (player.inventory.length < BAG_MAX_SLOTS) player.inventory.push(null);
        let filledSlots = 0;
        openInventory().forEach((item, index) => {
            if (item) filledSlots++;
            if (!itemMatchesFilter(item)) return;
            let itemName = item ? item.name : '';
            let refText = item && item.refineLevel > 0 ? ` +${item.refineLevel}` : '';
            let rInfo = item ? RARITY_INFO[item.rarity] : null;
            let rarityColor = rInfo ? `${rInfo.border} ${rInfo.text}` : 'border-slate-700 text-slate-200';
            const bulkCls = bulkMode && bulkPick.has(index) ? ' bulk-pick' : '';
            // Rarity shows as a coloured inner border on gear
            const rarityFrame = item && item.slot && item.rarity ? `<span class="absolute pointer-events-none" style="left:6px; top:6px; right:6px; bottom:6px; border:2px solid ${RARITY_HEX[item.rarity] || '#94a3b8'}; border-radius:6px; box-shadow: inset 0 0 6px ${RARITY_HEX[item.rarity] || '#94a3b8'}66;"></span>` : '';
            invHtml += `
                <div data-idx="${index}" onclick="event.stopPropagation(); ${bulkMode ? `bulkTogglePick(${index})` : `showItemDetail(${index})`}" draggable="${item ? 'true' : 'false'}" ondragstart="invDragStart(event, ${index})" ondragover="invDragOver(event)" ondrop="invDrop(event, ${index})" ondragend="invDragEnd()" class="${bulkCls.trim()} w-[108px] h-[104px] flex flex-col justify-center items-center p-1 text-center cursor-pointer hover:brightness-110 transition relative group ${rInfo ? rInfo.text : 'text-slate-200'}${window.invDetailIndex === index ? ' inv-selected' : ''}" style="background-image:url('assets/pages/character/inventoryslot2.png'); background-size:100% 100%;">
                    ${rarityFrame}
                    <span class="flex items-center justify-center" style="width:70px;height:70px;">${itemIconHTML(item)}</span>
                    ${isGearItem(item) && item.favorite ? `<span title="Locked" class="absolute top-0 right-0.5 text-[11px] leading-none px-0.5 text-yellow-300 pointer-events-none">★</span>` : ''}
                    ${item && item.qty > 1 ? `<span class="absolute bottom-1 right-1.5 text-[9px] font-black leading-tight pointer-events-none" style="color:#fff !important; text-shadow:0 1px 2px #000, 0 0 3px #000;">x${item.qty}</span>` : ''}
                </div>
            `;
        });
        // Closed cells after the open bag slots, shown with the grey slot graphic (not usable)
        const INVENTORY_CELLS = BAG_MAX_SLOTS;
        for (let i = bagSlotCount(); i < INVENTORY_CELLS; i++) {
            invHtml += `<div class="w-[108px] h-[104px]" style="width:108px; height:104px; background-image:url('assets/pages/character/inventoryslotgrey_q85.webp'); background-size:100% 100%;"></div>`;
        }
        invGrid.innerHTML = invHtml;
        let invCountEl = document.getElementById('inventory-count');
        if (invCountEl) invCountEl.innerText = `${filledSlots} / ${bagSlotCount()} slots`;
    }

    el = document.getElementById('stat-points');
    if (el) el.innerText = player.statPoints - pendingStatTotal();
    ['str', 'agi', 'vit', 'int', 'dex', 'luk'].forEach(s => {
        let statEl = document.getElementById(`stat-${s}`);
        const pend = pendingAlloc.stats[s] || 0;
        const fromSkill = skillBonus(s) + costumeAllStat(); // flat stats from skill nodes and the worn costume
        if (statEl) statEl.innerText = `${player.stats[s]}${fromSkill ? ` +${fromSkill}` : ''}${pend ? ` (+${pend})` : ''}`;
    });
    if (!inBattle) renderPendingBars();

    const derivedValues = {
        'armor': derived.maxArmor,
        'atk': derived.atk,
        'def': derived.def,
        'hit': derived.hit,
        'flee': derived.flee,
        'crit': `${Math.round(derived.crit * 10) / 10}%`,
        'aspd': derived.aspd,
        'movement-speed': `${derived.movementSpeed} m/s`
    };
    for (const k in derivedValues) {
        ['derived-', 'combat-derived-'].forEach(prefix => {
            const mapEl = document.getElementById(prefix + k);
            if (mapEl) mapEl.innerText = derivedValues[k];
        });
    }
    const combatMatk = document.getElementById('combat-derived-matk'); // combat panel shows MATK where HIT was
    if (combatMatk) combatMatk.innerText = derived.matk;

    el = document.getElementById('weight-text');
    el = document.getElementById('sp-count');
    if (el) el.innerText = player.jobSp - pendingSkillTotal();

    if (!inBattle) { renderCharacterSkills(); renderSkillPage(); }
    el = document.getElementById('player-hp-text');
    if (el) el.innerText = `${player.hp} / ${derived.maxHp} HP`;
    player._prevHpNum = player.hp;
    const armorNow = Math.max(0, player.armor || 0);
    el = document.getElementById('player-armor-text');
    if (el) el.innerText = `${armorNow} / ${derived.maxArmor}`;
    el = document.getElementById('player-resurrection-state');
    if (el) el.innerText = player.resurrectionOn === false ? 'OFF' : 'ON';
    el = document.getElementById('player-armor-bar');
    if (el) el.style.width = `${derived.maxArmor > 0 ? (armorNow / derived.maxArmor) * 100 : 0}%`;

    // Rune progress: stages left until the next rune pick (combat only)
    const runeWrap = document.getElementById('combat-rune-progress');
    if (runeWrap) {
        const info = (document.getElementById('view-combat') && !document.getElementById('view-combat').classList.contains('hidden') && currentStage >= 1) ? runeProgressInfo() : null;
        runeWrap.style.display = info ? '' : 'none';
        if (info) {
            const t = document.getElementById('combat-rune-progress-text');
            if (t) t.innerText = ''; // countdown text removed (the bar still shows progress)
            const b = document.getElementById('combat-rune-progress-bar');
            if (b) b.style.width = `${info.pct}%`;
        }
    }

    // Character page bars
    el = document.getElementById('char-hp-text');
    if (el) el.innerText = `${player.hp} / ${derived.maxHp} HP`;
    el = document.getElementById('char-hp-bar');
    if (el) el.style.width = `${Math.max(0, Math.min(100, (player.hp / derived.maxHp) * 100))}%`;
    el = document.getElementById('char-armor-text');
    if (el) el.innerText = `${armorNow} / ${derived.maxArmor}`;
    el = document.getElementById('char-armor-bar');
    if (el) el.style.width = `${derived.maxArmor > 0 ? (armorNow / derived.maxArmor) * 100 : 0}%`;
    el = document.getElementById('player-hp-bar');
    if (el) el.style.width = `${(player.hp / derived.maxHp) * 100}%`;

    if (!inBattle) renderSetBonusPanel();

    el = document.getElementById('player-potions');
    const potionSlot = player.equipped.potionSlot;
    const hasPotion = !!(potionSlot && potionSlot.qty > 0);
    if (el) el.innerText = hasPotion ? `${potionSlot.name} x${potionSlot.qty}` : 'None';
    // Combat slot graphics: no potion shows nopotion.png, resurrection ON shows the pressed elixir graphic
    const potionBtn = document.getElementById('combat-potion-btn');
    if (potionBtn) {
        potionBtn.classList.toggle('no-potion', !hasPotion);
        potionBtn.disabled = !hasPotion; // clicking the empty slot does nothing
    }
    const elixirBtn = document.getElementById('combat-elixir-btn');
    if (elixirBtn) {
        elixirBtn.classList.toggle('on', player.resurrectionOn !== false);
        elixirBtn.classList.toggle('off', player.resurrectionOn === false);
    }
    el = document.getElementById('player-resurrection');
    if (el) el.innerText = `${player.resurrectionPotions || 0} left`;

    el = document.getElementById('combat-rune-list');
    if (el) {
        // One window per rune picked this run (blank windows when empty)
        const runes = player.currentRunRunes || [];
        const windowCount = Math.max(8, runes.length);
        el.innerHTML = Array.from({ length: windowCount }, (_, i) => {
            const r = runes[i];
            if (!r) return '<div class="combat-rune-slot"></div>';
            // Window shows the rune's rarity picture (r1 to r5)
            const rarity = Math.min(5, Math.max(1, RUNE_DEFS[r.id] ? RUNE_DEFS[r.id].rarity : 1));
            return `<div class="combat-rune-slot" onclick="showRuneDetail(${i})"><img src="assets/combat/runes/r${rarity}_q85.webp" alt="" style="width:100%; height:100%; object-fit:contain; pointer-events:none;"></div>`;
        }).join('');
    }

    // Render Monsters Lineup during Combat
    let lineupContainer = document.getElementById('monsters-lineup-container');
    if (lineupContainer && typeof monstersList !== 'undefined') {
        const cards = []; // built first, then written once (see renderLineupCards)
        let targetIdx = monstersList.findIndex(m => m.hp > 0);
        monstersList.forEach((m, idx) => {
            if (m._prevHp !== undefined && m.hp < m._prevHp) {
                m._hitAt = Date.now();
                m._flashAt = m._hitAt; // red hit flash (CSS) has its own timestamp
                // Bolt damage is shown by the bolts themselves (js/bolt-fx.js), so the hit number is only the rest
                const dmgNum = Math.max(0, m._prevHp - m.hp - (m._boltDmg || 0)), dmgCrit = !!m.lastHitCrit;
                m._boltDmg = 0;
                const dmgElem = m.lastHitElem && ELEMENTS[m.lastHitElem] ? m.lastHitElem : null;
                m.lastHitCrit = false;
                m.lastHitElem = null;
                if (dmgNum > 0) setTimeout(() => showCombatNumber(`#monsters-lineup-container > div:nth-child(${idx + 1}) img`, dmgNum, dmgCrit, dmgElem), 0);
                if (m.hp <= 0) {
                    m._deathAt = Date.now();
                    playSfx(isSlime(m) ? SFX.slimeDead : (monsterSfxOf(m) && monsterSfxOf(m).dead) || SFX.monsterDeath);
                }
            }
            const goneAt = m._deathAt ? Date.now() - m._deathAt >= monsterDeathTotalMs(m) : false;
            if (m._attackAt && Date.now() - m._attackAt < 200) {
                const ago = Date.now() - m._attackAt;
                setTimeout(() => { const el = monsterCardImg(m); if (el && !el.getAnimations().some(x => !(x instanceof CSSAnimation))) lungeEl(el, COMBAT_MONSTER_LUNGE_PX, ago); }, 0); // a card made new this update resumes the lunge
            }
            if (m._prevHp !== undefined && m.hp > m._prevHp) {
                const healSel = `#monsters-lineup-container > div:nth-child(${idx + 1}) img`;
                const gained = m.hp - m._prevHp; // read now: _prevHp is updated below
                setTimeout(() => {
                    if (!(typeof playMonsterHealCircle === 'function' && playMonsterHealCircle(healSel, gained))) { showHealAura(healSel); showHealNumber(healSel, gained); }
                }, 0);
            }
            m._prevHp = m.hp;
            let isDead = m.hp <= 0;
            let isTarget = !isDead && idx === targetIdx;
            let borderColor = isDead ? 'border-slate-800 bg-slate-950/40 opacity-50' : (isTarget ? 'border-amber-500 bg-slate-900/90 shadow-md' : 'border-slate-800 bg-slate-950/40 opacity-70');
            let hpPct = Math.max(0, (m.hp / m.maxHp) * 100);
            let tag = isDead ? '<span class="text-[10px] text-slate-400">(Defeated)</span>' : (isTarget ? '<span class="text-[10px] text-amber-400">(Target)</span>' : '');

            // Card: sprite on top, then the name and HP box below it (no role or element)
            // Position: a fixed lineup slot (boss stages) or the monster's place in the list
            const hasSlot = typeof m.lineupSlot === 'number';
            const posIdx = hasSlot ? m.lineupSlot : idx;
            // A monster past the 6 lineup slots (tower splits, extra spawns) takes the last slot; never the page's corner
            const p = (combatEarthMonsterPos && combatEarthMonsterPos[posIdx]) || LINEUP_DEFAULT_POS[Math.min(posIdx, LINEUP_DEFAULT_POS.length - 1)];
            let cardStyle = goneAt ? 'display:none' : '';
            if (p) cardStyle += `${cardStyle ? '; ' : ''}left:${p[0]}px; top:${p[1]}px`;
            const infoHtml = `<div class="w-[200px] p-2.5 rounded-lg border ${borderColor} flex flex-col gap-1.5 transition-all">
                        <div class="flex justify-between items-center gap-2 text-xs">
                            <span class="font-bold text-red-400 truncate">${m.name}</span>
                            <span class="inline-flex items-center justify-center min-w-[84px] h-6 px-2 rounded-full bg-slate-950/70 border border-slate-700">
                                <span class="font-mono text-[11px] text-slate-100">${Math.max(0, m.hp)} / ${m.maxHp}</span>
                            </span>
                        </div>
                        <div class="w-full bg-slate-800 h-2 rounded-full overflow-hidden border border-slate-700/50">
                            <div class="bg-red-500 h-full transition-all duration-200" style="width: ${hpPct}%"></div>
                        </div>
                    </div>`;
            cards.push({ m, posIdx, hasSlot, cardStyle, goneAt, p, fxBefore: miniEmbersHTML(m), imgHtml: (() => { const sp = monsterSpriteOf(m); const idle = sp ? sp.idle.join(',') : COMBAT_SLIME_FRAMES; const dead = monsterDeathFrames(m); const init = monsterInitialFrame(m, idle, dead); return `<img class="idle-anim monster-idle ${monsterTintClass(m)}${stunEndClass(m)}${monsterBurnClass(m)}" data-stunned="${m.status && m.status.kind === 'stun' ? '1' : ''}" data-sprite="${m.id}" data-frames="${idle}" data-hit-at="${m._hitAt || 0}" data-flash-at="${m._flashAt || 0}" data-death-at="${m._deathAt || 0}" data-attack-at="${m._attackAt || 0}" data-lunge-at="${m._animAt || 0}" data-attack-frame="${monsterAttackFrame(m)}" data-attack-frames="${monsterAttackFrames(m).join(',')}" data-hurt-frames="${monsterHurtFrames(m).join(',')}" data-death-frames="${dead.join(',')}" data-death-ms="${monsterDeathMs(m)}" data-death-hurt-ms="${monsterDeathHurtMs(m)}" data-death-total="${monsterDeathTotalMs(m)}" data-slow-death="${monsterIsSlowDeath(m) ? 1 : 0}" src="${init.src}" alt="" style="${init.css}image-rendering:pixelated; pointer-events:none; position:relative; max-width:none; height:auto; flex-shrink:0; animation-delay:-${((idx * 0.37) % 1.8).toFixed(2)}s;${m._hitAt && Date.now() - m._hitAt < COMBAT_HIT_FLASH_MS ? ' filter:' + COMBAT_HIT_FLASH_FILTER + ';' : ''}">`; })(), fxAfter: stunFxHTML(m) + ailmentFxHTML(m), infoHtml });
        });
        renderLineupCards(lineupContainer, cards);
    }
}

// Monster cards: built once per wave, then updated in place. Rebuilding them on every update (as before) recreated
// every monster picture several times per tick and restarted its animations, which lagged the battle on tablets.
// An update writes the same data-* values and class a rebuild would, but keeps the picture, its frame and position.
function lineupCardHtml(c) {
    return `<div class="flex flex-col items-center gap-1" data-pos="${c.posIdx}" data-slot="${c.hasSlot ? 'y' : ''}"${c.cardStyle ? ` style="${c.cardStyle}"` : ''}>
                    <div style="height:100px; display:flex; align-items:flex-end; justify-content:center; position:relative;">${c.fxBefore}${c.imgHtml}${c.fxAfter}</div>
                    ${c.infoHtml}
                </div>`;
}
const lineupTpl = document.createElement('template');
function renderLineupCards(box, cards) {
    const kids = box.children;
    const same = kids.length === cards.length && cards.every((c, i) => kids[i]._mon === c.m);
    if (!same) {
        box.innerHTML = cards.map(lineupCardHtml).join('');
        cards.forEach((c, i) => { const k = kids[i]; k._mon = c.m; k._fx = c.fxBefore + '|' + c.fxAfter; k._info = c.infoHtml; });
        return;
    }
    cards.forEach((c, i) => {
        const card = kids[i];
        if (card.dataset.pos !== String(c.posIdx)) card.dataset.pos = String(c.posIdx);
        const slot = c.hasSlot ? 'y' : '';
        if (card.dataset.slot !== slot) card.dataset.slot = slot;
        setStyleIf(card, 'display', c.goneAt ? 'none' : '');
        if (c.p) { setStyleIf(card, 'left', c.p[0] + 'px'); setStyleIf(card, 'top', c.p[1] + 'px'); }
        const img = card.querySelector('img.idle-anim');
        if (img) {
            lineupTpl.innerHTML = c.imgHtml;
            const fresh = lineupTpl.content.firstElementChild;
            if (fresh) for (const at of fresh.attributes) {
                if ((at.name === 'class' || at.name.startsWith('data-')) && img.getAttribute(at.name) !== at.value) img.setAttribute(at.name, at.value);
            }
            const fx = c.fxBefore + '|' + c.fxAfter;
            if (card._fx !== fx) {
                card._fx = fx;
                [...img.parentElement.children].forEach(el => { if (el !== img) el.remove(); });
                if (c.fxBefore) img.insertAdjacentHTML('beforebegin', c.fxBefore);
                if (c.fxAfter) img.insertAdjacentHTML('afterend', c.fxAfter);
            }
        }
        if (card._info !== c.infoHtml) {
            card._info = c.infoHtml;
            const info = card.lastElementChild;
            if (info) info.outerHTML = c.infoHtml;
        }
    });
}

// Battle log: collapse / expand. The button label always shows the action it will do.
function toggleBattleLog(btn) {
    const box = btn.closest('.combat-box');
    if (!box) return;
    const collapsed = box.classList.toggle('minimized');
    btn.textContent = collapsed ? (currentLanguage === 'th' ? '▸ ขยาย' : '▸ Expand') : (currentLanguage === 'th' ? '▾ ย่อ' : '▾ Minimize');
    if (!collapsed) {
        const log = document.getElementById('combat-activity-log');
        if (log) log.scrollTop = log.scrollHeight;
    }
}

function logMessage(msg, type = 'combat') {
    recordStageLog(msg, type);
    ['town-activity-log', 'combat-activity-log'].forEach(id => {
        const box = document.getElementById(id);
        if (box) {
            const div = document.createElement('div');
            div.innerHTML = thLog(msg);
            div.className = type === 'combat' ? "text-red-400" : (type === 'winlose' ? "text-blue-400 font-bold" : (type === 'drop' ? "text-yellow-400 font-bold" : (type === 'levelup' ? "text-purple-400 font-bold" : "text-slate-300")));
            box.appendChild(div);
            box.scrollTop = box.scrollHeight;
        }
    });
}

// ---------- EVENTS VIEW ----------
// Left: event menu (eventleftmenuwindow). Right: banner, details, map choice and the start button.
const EVENT_MENU = [
    { key: 'quests',   label: 'Daily Quests',    banner: 'assets/events/banner_quest_q85.webp' },
    { key: 'daily',    label: 'Daily Challenge', banner: 'assets/events/banner_daily_q85.webp' },
    { key: 'gold',     label: 'Gold Frenzy',     banner: 'assets/events/banner_gold_q85.webp' },
    { key: 'xp',       label: 'Wisdom Trail',    banner: 'assets/events/banner_xp_q85.webp' },
];
const eventMapPick = { gold: null, xp: null };

function selectEventMap(kind, mapKey) {
    eventMapPick[kind] = mapKey;
    renderEventsView();
}

function renderEventsView() {
    const menuEl = document.getElementById('events-menu');
    const bannerEl = document.getElementById('events-banner');
    const detailEl = document.getElementById('events-detail');
    if (!menuEl || !bannerEl || !detailEl) return;
    const st = getEventState();
    if (!EVENT_MENU.some(m => m.key === currentEventsTab)) currentEventsTab = 'quests';
    const cur = currentEventsTab;
    const item = EVENT_MENU.find(m => m.key === cur);

    // Alert on the top right of an event that still has a play (or an open daily quest)
    const eventHasAttempt = key => {
        if (key === 'quests') return (player.dailyQuests || []).some(q => !q.completed);
        if (key === 'daily' || key === 'gold' || key === 'xp' || key === 'tower') return eventCanPlay(key);
        return false;
    };
    menuEl.innerHTML = EVENT_MENU.map(m => `
        <button class="ev-menu-item${m.key === cur ? ' ev-menu-on' : ''}" onclick="switchEventsTab('${m.key}')">
            <img src="assets/events/leftmenu_q85.webp" alt="">
            <span>${m.label}</span>
            ${eventHasAttempt(m.key) ? '<img class="ev-alert" src="assets/page01/alert_q85.webp" alt="">' : ''}
        </button>`).join('');

    bannerEl.innerHTML = item.banner
        ? `<img src="${item.banner}" alt="${item.label}">`
        : `<div class="ev-banner-text">${item.label}</div>`;

    if (cur === 'quests') {
        detailEl.innerHTML = `<div class="ev-body ev-body-full"><div id="quests-container" class="flex flex-col gap-2"></div></div>`;
        renderQuestsView();
        return;
    }

    if (cur === 'leaderboard') {
        detailEl.innerHTML = `<div class="ev-body ev-body-full"><div id="tower-leaderboard"><p class="ev-status">Loading...</p></div></div>`;
        loadTowerLeaderboard();
        return;
    }

    let body = '', foot = '', start = null, sweep = '';
    if (cur === 'daily') {
        const left = Math.max(0, EVENT_LIMIT - st.plays.daily);
        const status = isDevAccount() ? 'DEV: unlimited plays' : st.dailyCleared ? 'Cleared today: locked until tomorrow' : `${left} / ${EVENT_LIMIT} plays left today`;
        body = `<p>31 stages with bosses on 11, 21 and 31. Level, skills and gear have no effect. Health potions are disabled and only one resurrection can be used per run.</p><p class="ev-status">${status}</p>`;
        start = { can: eventCanPlay('daily'), js: `startEvent('daily')` };
    } else if (cur === 'gold' || cur === 'xp') {
        const cfg = EVENT_CONFIG[cur];
        const maps = EVENT_MAPS[cur];
        if (!maps.some(m => m.mapKey === eventMapPick[cur])) eventMapPick[cur] = maps[0].mapKey;
        const pick = eventMapPick[cur];
        const left = Math.max(0, EVENT_LIMIT - st.plays[cur]);
        body = `<p>${cfg.desc}</p><p class="ev-status">${isDevAccount() ? 'DEV: unlimited plays' : `${left} / ${EVENT_LIMIT} plays left today`}</p>`;
        foot = `<div class="ev-maps">${maps.map(m => `<button class="ev-map${m.mapKey === pick ? ' ev-map-on' : ''}" onclick="selectEventMap('${cur}','${m.mapKey}')"><b>${m.label}</b><span>${m.sub}</span></button>`).join('')}</div>`;
        start = { can: eventCanPlay(cur), js: `startEvent('${cur}','${pick}')` };
        // Sweep: a map cleared before can be finished at once for one play, paying the best clear's rewards
        const rec = typeof eventSweepRecord === 'function' ? eventSweepRecord(cur, pick) : null;
        if (rec) {
            const amount = cur === 'gold' ? `+${Number(rec.gold || 0).toLocaleString()} Gold` : `+${Number(rec.baseExp || 0).toLocaleString()} EXP`;
            sweep = `<button class="ev-sweep" ${eventCanPlay(cur) ? '' : 'disabled'} onclick="sweepEvent('${cur}','${pick}')" title="Sweep: ${amount}"><img class="sw-normal" src="assets/cha/button/sweepbutton_q85.webp" alt="Sweep"><img class="sw-press" src="assets/cha/button/sweepbuttonpress_q85.webp" alt=""></button>`;
        }
    } else if (cur === 'tower') {
        const left = Math.max(0, 1 - (st.plays.tower || 0));
        body = `<p>${TOWER_FLOORS} floors in the castle. Monsters grow stronger on every floor. Bring two friends. Each friend can join again 3 days after a run. You are paid for each floor you clear.</p>`;
        foot = `<div class="ev-tower-pick"><p class="ev-status">${isDevAccount() ? 'DEV: unlimited entries, no friend cooldown' : left > 0 ? 'One entry per day' : 'Already entered today: back tomorrow'} · ${towerPick.length} / 2 friends</p>${towerFriendsHTML()}</div>`;
        start = { can: eventCanPlay('tower'), js: `towerOpenArrange()` };
        if (towerFriends === null) loadTowerFriends();
    } else if (cur === 'endless') {
        body = `<p>Endless test map. 100x rewards, test only.</p>`;
        start = { can: true, js: `startExpedition('endless')` };
    } else if (cur === 'voidtest') {
        body = `<p>Free test map: 1 stage, 6 monsters.</p>`;
        start = { can: true, js: `startExpedition('voidtest')` };
    } else if (cur === 'bossmap') {
        body = `<p>A boss on every level 1–99. Choose the boss to fight.</p>`;
        foot = `<label class="ev-pick">Boss to fight<select id="boss-gauntlet-pick" onchange="setBossGauntletPick(this.value)" class="ev-select"></select></label>`;
        start = { can: true, js: `startExpedition('bossmap')` };
    }
    detailEl.innerHTML = `
        <div class="ev-body">${body}</div>
        <div class="ev-foot">${foot}${sweep}${start ? `<button class="ev-start" ${start.can ? '' : 'disabled'} onclick="${start.js}"><img src="assets/events/start_q85.webp" alt="Start"></button>` : ''}</div>`;
    if (cur === 'bossmap' && typeof populateBossGauntletPick === 'function') populateBossGauntletPick();
}


// ---------- WARDED TOWER LEADERBOARD ----------
// Top 5 players: furthest floor, then the fastest time to reach it
async function loadTowerLeaderboard() {
    const box = document.getElementById('tower-leaderboard');
    if (!box) return;
    const res = await fetchTowerLeaderboard();
    if (!document.getElementById('tower-leaderboard')) return; // the player changed tab
    if (res.error) {
        const msg = res.error === 'signin' ? 'Sign in to see the leaderboard.' : 'The leaderboard is unavailable right now.';
        box.innerHTML = `<p class="ev-status">${escapeHtml(msg)}</p>`;
        return;
    }
    if (!res.rows.length) {
        box.innerHTML = '<p class="ev-status">No records yet. Clear a floor in the Warded Tower to appear here.</p>';
        return;
    }
    const teamHTML = team => {
        const list = Array.isArray(team) ? team : [];
        if (!list.length) return '<span class="tlb-solo">Solo</span>';
        return list.map(f => `<span class="tlb-mate"><span class="tlb-avatar tlb-avatar-sm">${friendAvatarHTML(f.avatar)}</span><span class="tlb-mate-txt"><b>${escapeHtml(f.name || 'Hero')}</b><small>Lv. ${Number(f.base_lv) || 1}</small></span></span>`).join('');
    };
    box.innerHTML = `<div class="tlb-row tlb-head"><span>#</span><span>Player</span><span>Team</span><span>Floor</span><span>Best time</span></div>`
        + res.rows.map(r => `
        <div class="tlb-row tlb-rank-${Number(r.rank)}">
            <span class="tlb-rank">${Number(r.rank)}</span>
            <span class="tlb-player"><span class="tlb-avatar">${friendAvatarHTML(r.avatar)}</span><span><b>${escapeHtml(r.name)}</b><small>Base Lv. ${Number(r.base_lv)}</small></span></span>
            <span class="tlb-team">${teamHTML(r.team)}</span>
            <span class="tlb-num">${Number(r.floor)}</span>
            <span class="tlb-num">${formatTowerTime(Number(r.time_ms))}</span>
        </div>`).join('');
}

// ---------- CASTLE TOWER FRIEND PICK ----------
let towerFriends = null;       // friend list for the picker (null until loaded)
let towerFriendsLoading = false;
let towerFriendsError = '';
let towerPick = [];            // user ids of the two chosen friends
// Formation: who stands in front first. Ids: 'hero' is you, 'a1' and 'a2' are the chosen friends in pick order.
const TOWER_ORDERS = [
    ['hero', 'a1', 'a2'], ['hero', 'a2', 'a1'], ['a1', 'hero', 'a2'],
    ['a1', 'a2', 'hero'], ['a2', 'hero', 'a1'], ['a2', 'a1', 'hero']
];
let towerOrder = ['hero', 'a1', 'a2'];
function cycleTowerOrder() {
    const i = TOWER_ORDERS.findIndex(p => p.join() === towerOrder.join());
    towerOrder = TOWER_ORDERS[(i + 1) % TOWER_ORDERS.length].slice();
    renderEventsView();
}
// Name of a formation slot for the picker label
function towerSlotName(id) {
    if (id === 'hero') return 'You';
    const friend = (towerFriends || []).find(f => f.user_id === towerPick[id === 'a1' ? 0 : 1]);
    return friend ? friend.name : 'Friend';
}
// After START: arrange who stands in front (the front takes the hits first). Going alone skips this step.
let towerArrange = null; // ids front first, while the arrange window is open
function towerOpenArrange() {
    if (!eventCanPlay('tower')) return;
    if (!towerPick.length) { startTower([], null); return; }
    towerArrange = ['hero', ...towerPick.map((_, i) => 'a' + (i + 1))];
    towerRenderArrange();
}
function towerMoveArrange(i, dir) {
    const j = i + dir;
    if (!towerArrange || j < 0 || j >= towerArrange.length) return;
    [towerArrange[i], towerArrange[j]] = [towerArrange[j], towerArrange[i]];
    towerRenderArrange();
}
function towerCancelArrange() { towerArrange = null; towerRenderArrange(); }
function towerConfirmArrange() {
    const order = towerArrange ? towerArrange.slice() : null;
    towerArrange = null;
    towerRenderArrange();
    startTower(towerPick.slice(), order);
}
function towerRenderArrange() {
    let ov = document.getElementById('tower-arrange');
    if (!towerArrange) { if (ov) ov.remove(); return; }
    if (!ov) { ov = document.createElement('div'); ov.id = 'tower-arrange'; document.body.appendChild(ov); }
    ov.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;';
    const btn = 'padding:12px 24px;border-radius:8px;border:1px solid #c9a227;background:#3a2c1a;color:#f5e8c8;font-size:30px;cursor:pointer;';
    const last = towerArrange.length - 1;
    const rows = towerArrange.map((id, i) => {
        const place = i === 0 ? 'Front' : i === last ? 'Back' : 'Middle';
        return `<div style="display:flex;align-items:center;gap:20px;padding:16px 20px;margin:12px 0;background:#2a2118;border:1px solid #6b5432;border-radius:8px;">
            <span style="width:124px;color:#ffd45a;font-weight:700;">${place}</span>
            <span style="flex:1;color:#fff;">${escapeHtml(towerSlotName(id))}</span>
            <button style="${btn}${i === 0 ? 'opacity:.35;' : ''}" ${i === 0 ? 'disabled' : ''} onclick="towerMoveArrange(${i}, -1)">▲</button>
            <button style="${btn}${i === last ? 'opacity:.35;' : ''}" ${i === last ? 'disabled' : ''} onclick="towerMoveArrange(${i}, 1)">▼</button>
        </div>`;
    }).join('');
    ov.innerHTML = `<div style="width:min(880px,94vw);background:#1a140e;border:2px solid #c9a227;border-radius:12px;padding:36px;color:#f5e8c8;font-size:32px;">
        <div style="font-size:44px;font-weight:700;text-align:center;margin-bottom:8px;">Arrange your party</div>
        <div style="text-align:center;font-size:26px;opacity:.85;margin-bottom:16px;">The front takes the hits first.</div>
        ${rows}
        <div style="display:flex;gap:20px;justify-content:center;margin-top:28px;">
            <button style="${btn}" onclick="towerCancelArrange()">Cancel</button>
            <button style="${btn}background:#7a5a1e;font-weight:700;" onclick="towerConfirmArrange()">Enter the Tower</button>
        </div>
    </div>`;
}
function towerFormationHTML() {
    if (towerPick.length !== 2) return '';
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const label = towerOrder.map(id => esc(towerSlotName(id))).join(' → ');
    return `<div class="ev-maps"><button class="ev-map" onclick="cycleTowerOrder()"><b>Formation (front first)</b><span>${label}</span></button></div>`;
}
async function loadTowerFriends() {
    if (towerFriendsLoading) return;
    towerFriendsLoading = true;
    const res = await friendApi.list();
    towerFriendsLoading = false;
    // list_friends returns { friends: [...] } alongside today and my_code
    towerFriendsError = res.error || '';
    towerFriends = (res.data && res.data.friends) || [];
    if (currentEventsTab === 'tower') renderEventsView();
    if (typeof renderTowerPage === 'function') renderTowerPage();
}
function toggleTowerFriend(id) {
    if (towerPick.includes(id)) towerPick = towerPick.filter(x => x !== id);
    else if (towerPick.length < 2 && towerFriendCooldownLeft(id) <= 0) towerPick = [...towerPick, id];
    renderEventsView();
    if (typeof renderTowerPage === 'function') renderTowerPage();
}
function towerFriendsHTML() {
    if (towerFriends === null) return '<p class="ev-status">Loading friends…</p>';
    if (towerFriendsError) return `<p class="ev-status">${towerFriendsError.replace(/[<>&]/g, '')}</p>`;
    if (!towerFriends.length) return '<p class="ev-status">No friends yet. Go alone, or add friends.</p>';
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    return `<div class="ev-maps">${towerFriends.map(f => {
        const on = towerPick.includes(f.user_id);
        const cd = towerFriendCooldownLeft(f.user_id);
        const sub = cd > 0 ? `Resting ${Math.ceil(cd / 86400000)} day(s)` : `Lv. ${f.base_lv}`;
        return `<button class="ev-map${on ? ' ev-map-on' : ''}" ${cd > 0 ? 'disabled' : ''} onclick="toggleTowerFriend('${esc(f.user_id)}')"><b>${esc(f.name)}</b><span>${sub}</span></button>`;
    }).join('')}</div>`;
}

// ---------- FAVORITES ----------
// Gear tier: score = rarity + buff count (1..9). D 1-2, C 3-4, B 5-6, A 7, S 8-9.
function gearTierScore(item) {
    return (item.rarity || 1) + ((item.buffs || []).length);
}
function gearTier(item) {
    const s = gearTierScore(item);
    if (s <= 2) return 'D';
    if (s <= 4) return 'C';
    if (s <= 6) return 'B';
    if (s === 7) return 'A';
    return 'S';
}
function isGearItem(item) {
    return !!(item && item.slot && item.slot !== 'potion' && item.type !== 'chest' && item.type !== 'material');
}

function toggleFavorite(index) {
    const item = player.inventory[index];
    if (!item || !item.slot) return;
    item.favorite = !item.favorite;
    updateUI();
    saveGame();
    showItemDetail(index, true);
}

function toggleEquippedFavorite(slot) {
    const gear = player.equipped[slot];
    if (!gear || !gear.slot) return;
    gear.favorite = !gear.favorite;
    updateUI();
    saveGame();
    showEquippedDetail(slot, true);
}


// Boxes: a random reward from the box's pool. A costume box with no costumes yet stays unopened.
const PET_BOX_POOL = [
    { name: "Orange Stray Cat", type: 'pet', slot: 'pet', weight: 70, stats: { hp: 100, atkPct: 2 }, icon: 'assets/shop/diamond/ocatpet_q85.webp', desc: "ATK +2%, HP +100" },
    { name: "Midnight Stray Cat", type: 'pet', slot: 'pet', weight: 30, stats: { hp: 120, atkPct: 3 }, icon: 'assets/pet/blackcat/icon_q85.webp?v=2', desc: "ATK +3%, HP +120" },
];
const COSTUME_BOX_POOL = [
    { name: "Christmas Costume", type: 'costume', slot: 'costume', costumeId: 'christmas', weight: 23.75, levelReq: 1, refineLevel: 0, rarity: 1, stats: {}, buffs: [], setName: null, icon: 'assets/costume/christmas/icon_q85.webp', desc: "Festive Santa outfit. Replaces your battle poses while worn." },
    { name: "Blue Samurai Costume", type: 'costume', slot: 'costume', costumeId: 'blue_samurai', weight: 23.75, levelReq: 1, refineLevel: 0, rarity: 2, stats: {}, buffs: [], setName: null, icon: 'assets/costume/blue_samurai/icon_v1_q85.webp', desc: "A blue-armoured samurai outfit. Replaces your battle poses while worn." },
    { name: "Red Samurai Costume", type: 'costume', slot: 'costume', costumeId: 'red_samurai', weight: 23.75, levelReq: 1, refineLevel: 0, rarity: 2, stats: {}, buffs: [], setName: null, icon: 'assets/costume/red_samurai/icon_v1_q85.webp', desc: "A red-armoured samurai outfit. Replaces your battle poses while worn." },
    { name: "Yellow Samurai Costume", type: 'costume', slot: 'costume', costumeId: 'yellow_samurai', weight: 23.75, levelReq: 1, refineLevel: 0, rarity: 2, stats: {}, buffs: [], setName: null, icon: 'assets/costume/yellow_samurai/icon_v1_q85.webp', desc: "A yellow-armoured samurai outfit. Replaces your battle poses while worn." },
    { name: "Wanderer Samurai Costume", type: 'costume', slot: 'costume', costumeId: 'wanderer_samurai', weight: 5, levelReq: 1, refineLevel: 0, rarity: 1, stats: {}, buffs: [], setName: null, icon: 'assets/costume/wanderer_samurai/icon_v2_q85.webp', desc: "A wandering swordsman's outfit under a straw hat. Replaces your battle poses while worn." },
];
// Weighted random pick from a pool (an entry with no weight counts as 1)
function pickWeighted(pool) {
    const total = pool.reduce((a, c) => a + (c.weight || 1), 0);
    let r = Math.random() * total;
    for (const c of pool) { r -= (c.weight || 1); if (r < 0) return c; }
    return pool[pool.length - 1];
}
// The 10th open of a costume or pet counter gives the rarest entry in its pool (costumes: the rare one; pets: the rarest pet)
function pickBoxReward(pool, tenth) {
    if (tenth) {
        const rank = c => BOX_RARITY_BY_NAME[c.name] ?? 2;
        const top = Math.max(...pool.map(rank));
        const best = pool.filter(c => rank(c) === top);
        if (best.length) return pickWeighted(best);
    }
    return pickWeighted(pool);
}
// Opens left until the next 10th open (1 means the next open is the 10th)
// kind: 'costume' or 'pet'
function opensToTenth(kind) {
    const n = kind === 'pet' ? (player.petOpens || 0) : (player.costumeOpens || 0);
    return 10 - (n % 10);
}
// Opens a box at once: a random reward from its pool goes into the bag
function openBoxNow(boxType, title) {
    const pool = boxType === 'costume' ? COSTUME_BOX_POOL : PET_BOX_POOL;
    if (!pool.length) { floatFailAt('Costumes are coming soon'); return false; }
    const isCostume = pool === COSTUME_BOX_POOL;
    const special = isCostume ? takeCostumeOpenIsTenth() : takePetOpenIsTenth();
    const rewardTpl = pickBoxReward(pool, special);
    const reward = { ...rewardTpl, qty: 1, rarity: boxRarityOf(rewardTpl, special) };
    if (countFreeCapacity(reward) < 1) { floatFailAt("Inventory is full!"); return false; }
    placeItemInInventory(reward);
    floatSuccessAt(`You got ${reward.name}!`);
    updateUI();
    saveGame();
    return true;
}
function openBoxFromDetail(index) {
    const item = player.inventory[index];
    if (!item || item.type !== 'box') return;
    const pool = item.boxType === 'costume' ? COSTUME_BOX_POOL : PET_BOX_POOL;
    if (!pool.length) { floatFailAt('Costumes are coming soon'); return; }
    const isCostume = pool === COSTUME_BOX_POOL;
    const special = isCostume ? takeCostumeOpenIsTenth() : takePetOpenIsTenth();
    const rewardTpl = pickBoxReward(pool, special);
    const reward = { ...rewardTpl, qty: 1, rarity: boxRarityOf(rewardTpl, special) };
    // A box that is the last one frees its own slot; a stack needs room for the reward
    if ((item.qty || 1) > 1 && countFreeCapacity(reward) < 1) { floatFailAt("Inventory is full!"); return; }
    closeInvDetail();
    if ((item.qty || 1) > 1) item.qty--;
    else player.inventory[index] = null;
    placeItemInInventory(reward);
    floatSuccessAt(`You got ${reward.name}!`);
    updateUI();
    saveGame();
}
function openChestFromDetail(index) {
    const item = player.inventory[index];
    if (!item || item.type !== 'chest') return;
    closeInvDetail();
    if ((item.qty || 1) > 1) item.qty--;
    else player.inventory[index] = null;
    openChest(item.chestType);
}


// ---------- LIBRARY ----------
function renderLibraryView() {
    renderLibraryRules();
    const verEl = document.getElementById('library-version');
    if (verEl && typeof BUILD !== 'undefined') verEl.textContent = 'Game version: v' + BUILD;
    const runesEl = document.getElementById('library-runes');
    const monstersEl = document.getElementById('library-monsters');
    if (runesEl && typeof RUNE_DEFS !== 'undefined') {
        const runeIds = Object.keys(RUNE_DEFS).sort((a, b) => (RUNE_DEFS[a].rarity - RUNE_DEFS[b].rarity) || RUNE_DEFS[a].name.localeCompare(RUNE_DEFS[b].name));
        runesEl.innerHTML = runeIds.map(id => {
            const r = RUNE_DEFS[id];
            const rar = RARITY_INFO[r.rarity] || RARITY_INFO[1];
            const kind = (r.flag || r.once ? 'One-time per run' : 'Stackable (picks add up)') + (r.disabled ? ' · Not active yet' : '');
            return `<div class="p-3 rounded-xl bg-slate-950 border ${rar.border} flex flex-col gap-1">
                <div class="flex justify-between items-center"><span class="font-bold text-xs ${rar.text}">✨ ${r.name}</span><span class="text-[9px] uppercase ${rar.text}">${rar.name} · R${r.rarity}</span></div>
                <span class="text-[10px] text-slate-300">${r.desc}</span>
                <span class="text-[9px] text-slate-500">${kind}</span></div>`;
        }).join('');
    }
    if (monstersEl && typeof MONSTERS_DATA !== 'undefined' && typeof MONSTER_CURVE !== 'undefined') {
        // Normal monsters (animated pool) and their strength by map level (from the level curve in data/maps.js)
        const roleName = r => r.charAt(0).toUpperCase() + r.slice(1);
        const list = (typeof ANIMATED_POOL !== 'undefined' ? ANIMATED_POOL : []).map(m => {
            const role = curveRoleOf(m);
            const el = m.element && ELEMENTS[m.element] ? `${ELEMENTS[m.element].icon} ${ELEMENTS[m.element].name}` : 'None';
            return `<tr class="border-t border-slate-800 text-slate-200"><td class="py-1.5 pr-2">${m.name}</td><td class="pr-2">${ROLE_ICONS[role] || ''} ${roleName(role)}</td><td>${el}</td></tr>`;
        }).join('');
        const cell = s => `<td class="pr-2 font-mono">${s.maxHp} / ${s.atkMin}-${s.atkMax}</td>`;
        const curveRows = MONSTER_CURVE.map(([L]) => {
            const at = role => levelScaled({ role }, L);
            const boss = typeof makeBoss === 'function' ? makeBoss(curveBoss({}, L)) : curveBoss({}, L);
            return `<tr class="border-t border-slate-800 text-slate-200"><td class="py-1.5 pr-2 font-bold">Lv ${L}</td>${cell(at('melee'))}${cell(at('tank'))}${cell(at('range'))}${cell(at('mage'))}${cell(at('healer'))}<td class="pr-2 font-mono">${at('healer').heal}</td>${cell(boss)}</tr>`;
        }).join('');
        monstersEl.innerHTML = `<div class="overflow-x-auto"><table class="w-full text-[10px] text-left">
            <thead><tr class="text-slate-400 uppercase"><th class="pb-1 pr-2">Name</th><th class="pr-2">Role</th><th>Element</th></tr></thead>
            <tbody>${list}</tbody></table></div>
            <p class="text-[10px] text-slate-400 mt-3 mb-1 font-bold uppercase">Strength by map level (HP / ATK)</p>
            <div class="overflow-x-auto"><table class="w-full text-[10px] text-left">
            <thead><tr class="text-slate-400 uppercase"><th class="pb-1 pr-2">Map</th><th class="pr-2">Melee</th><th class="pr-2">Tank</th><th class="pr-2">Range</th><th class="pr-2">Mage</th><th class="pr-2">Healer</th><th class="pr-2">Heal</th><th>Boss</th></tr></thead>
            <tbody>${curveRows}</tbody></table></div>
            <p class="text-[10px] text-slate-500 mt-2">Every monster on a map has the map's level; its stats come from its role. Tanks have 20% armor. Mini bosses have 3x HP and 1.5x ATK. Campaign monsters take the element of their path. A player within 5 levels of the map can clear it.</p>`;
    }
}

// ---------- LIBRARY: RULES, ELEMENTS, DROPS, CHESTS ----------
// Rune name color follows the rune's rarity
function runeRarityClass(id) {
    const d = RUNE_DEFS[id];
    return d ? (RARITY_INFO[d.rarity] || RARITY_INFO[1]).text : 'text-purple-300';
}

function renderLibraryRules() {
    const el = document.getElementById('library-rules');
    if (!el || typeof ELEMENTS === 'undefined') return;
    const elementRows = ELEMENT_KEYS.map(k => {
        const e = ELEMENTS[k];
        const b = ELEMENTS[e.beats];
        return `<li><span class="${e.color}">${e.icon} ${e.name}</span> beats <span class="${b.color}">${b.icon} ${b.name}</span> (${elPct(getElementMultiplier(k, e.beats))} damage). ${b.name} hitting ${e.name} deals ${elPct(getElementMultiplier(e.beats, k))}. ${e.name} on ${e.name}: ${elPct(getElementMultiplier(k, k))}.</li>`;
    }).join('');
    const rarityRows = [1, 2, 3, 4, 5].map(r => {
        const info = RARITY_INFO[r];
        const w = BUFF_COUNT_WEIGHTS[r];
        const total = w.reduce((a, b) => a + b, 0);
        const chances = w.map((x, n) => `${n}: ${Math.round(x / total * 100)}%`).join(' · ');
        return `<li><span class="${info.text} font-bold">${info.name}</span> (Rarity ${r}): ${chances}</li>`;
    }).join('');
    el.innerHTML = `
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <h3 class="font-bold text-xs text-amber-400 mb-2">Gear Rarity</h3>
            <ul class="list-disc pl-4 text-[10px] text-slate-300 flex flex-col gap-1">${rarityRows}</ul>
            <p class="text-[10px] text-slate-500 mt-2">Chance of each number of bonus stats (0 to 4) an item rolls. Debuffs (element resistance penalties, 0 to 2) are rolled separately and are not counted here.</p>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <h3 class="font-bold text-xs text-amber-400 mb-2">Element System</h3>
            <ul class="list-disc pl-4 text-[10px] text-slate-300 flex flex-col gap-1">${elementRows}</ul>
            <p class="text-[10px] text-slate-500 mt-2">Weapons no longer roll an element from drops. Forge one at the Blacksmith's Elemental forge with an elemental stone and Gold (20% success; Gold = item level x 100, stones = item level / 10). Each campaign boss drops the stone of its element (5% chance per kill).</p>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <h3 class="font-bold text-xs text-amber-400 mb-2">Monster Status</h3>
            <ul class="list-disc pl-4 text-[10px] text-slate-300 flex flex-col gap-1">
                <li><span class="text-sky-300">Freeze</span>: cannot attack or dodge for 2 seconds, and takes the ice element.</li>
                <li><span class="text-lime-300">Rock</span>: cannot attack or dodge for 2 seconds, and takes the earth element.</li>
                <li><span class="text-yellow-400">Stun</span>: cannot attack for 2 seconds (from the Stun Touch, Ranged Stun and Stun Burst runes).</li>
                <li><span class="text-lime-400">Poison</span>: each monster turn, 20% of the hit that applied it, for 4 turns. A poisoned monster is healed 50% less. From the Venom Rune and the poison path of Berserker.</li>
                <li><span class="text-orange-400">Ignite</span>: each monster turn, 40% of the hit that applied it, for 2 turns. When a burning monster dies the fire spreads to the next one. From the Ember Rune and the ignite path of Berserker.</li>
                <li>Poison and ignite damage: +1% per DEX, plus the Toxin DMG nodes.</li>
                <li><span class="text-amber-300">Boss</span>: 1.75x HP and 2.4x ATK on the level curve. Skills: Enrage (below 35% HP, +50% ATK), Heavy Strike (every 4th attack, x2 damage), Regeneration (1.5% HP per turn).</li>
                <li><span class="text-amber-200">Mini Boss</span>: appears on stage 7 of campaign and event maps (after the 3rd rune), has 3x HP.</li>
            </ul>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <h3 class="font-bold text-xs text-amber-400 mb-2">Builds</h3>
            <ul class="list-disc pl-4 text-[10px] text-slate-300 flex flex-col gap-1">
                <li><span class="text-emerald-300">Thorn Guardian</span> (DEF, VIT): Briar Thorn, Spiked Shell, Retaliation and Bramble Heart runes; Thorns and Spiked hide nodes in Mithril.</li>
                <li><span class="text-rose-300">Juggernaut</span> (Max HP, VIT): Titan Strike, Titan's Pulse and Blood Price runes; HP strike nodes in Mithril.</li>
                <li><span class="text-lime-300">Rune Bleeder</span> (DEX): Venom, Ember and Festering runes; in the Berserker branch pick one path: poison (west side) or ignite (east side). Its Blight Vow capstone applies that ailment on every 3rd attack.</li>
                <li><span class="text-yellow-300">Lucky Gambler</span> (LUK): Jackpot, Four-Leaf, Fortune and Dragon's Gamble runes; Jackpot nodes in Berserker.</li>
                <li>Own 2 runes of one build and that build's runes are offered twice as often for the rest of the map.</li>
            </ul>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <h3 class="font-bold text-xs text-amber-400 mb-2">Monster Drop Rates</h3>
            <table class="w-full text-[10px] text-left text-slate-300">
                <tr class="border-b border-slate-800"><td class="py-1">Normal monster</td><td class="font-mono text-right">1%</td></tr>
                <tr class="border-b border-slate-800"><td class="py-1">Mini Boss</td><td class="font-mono text-right">50%</td></tr>
                <tr><td class="py-1">Boss (Champion)</td><td class="font-mono text-right">100%</td></tr>
            </table>
        </div>
        <div class="p-3 rounded-xl bg-slate-950 border border-slate-800">
            <h3 class="font-bold text-xs text-amber-400 mb-2">Chests</h3>
            <table class="w-full text-[10px] text-left text-slate-300">
                <tr class="border-b border-slate-800"><td class="py-1">Copper Chest</td><td>3-5 Minor Healing Potion + 1 armory item (Rarity 2)</td></tr>
                <tr class="border-b border-slate-800"><td class="py-1">Silver Chest</td><td>3-5 Medium Healing Potion + 1 armory item (Rarity 3 or 4, 50/50)</td></tr>
                <tr><td class="py-1">Gold Chest</td><td>3-5 Large Healing Potion + 2 armory items (Rarity 3, 4 or 5, equal chance)</td></tr>
            </table>
                    </div>`;
}

// Character page: stats window slides in from the left edge / minimizes to the left tab
function toggleCharStats(open) {
    const view = document.getElementById('view-character');
    if (!view) return;
    view.classList.toggle('stats-hidden', !open);
}

// Tent lights on the character page: the left lamp and right lantern toggle on and off.
// Four pictures: off (base), left only, right only, both. Only the matching one is visible; they cross-fade.
const charLightState = { left: true, right: false };
function renderCharLights() {
    const L = charLightState.left, R = charLightState.right;
    const set = (id, on) => { const el = document.getElementById(id); if (el) el.style.opacity = on ? '1' : '0'; };
    set('tent-left', L && !R);
    set('tent-right', R && !L);
    set('tent-both', L && R);
    if (typeof refreshSideBg === 'function') refreshSideBg('view-character'); // the blurred sides follow the lit tent
    syncTentLights();
    syncTentSparkEmitters();
}

// Tent light sources in stage pixels (1920x1080 frame).
// Any sprite on the character page (the hero, the pet, future characters) can be lit: attachTentLight(el) adds a
// glow layer for each lamp that is masked to the sprite's own pixels, so it follows the sprite's current picture,
// position and size, whatever animation frame or equipment it shows.
const TENT_LIGHT_POINTS = { left: { x: 595, y: 470 }, right: { x: 1485, y: 620 } };
const tentLightSprites = new Map(); // sprite id -> { sprite, glows: { left, right } }
function attachTentLight(sprite) {
    if (!sprite || !sprite.id || tentLightSprites.has(sprite.id) || !sprite.parentElement) return;
    const glows = {};
    ['left', 'right'].forEach(key => {
        const g = document.createElement('div');
        g.className = 'sprite-light sprite-light-' + key;
        g.dataset.owner = sprite.id;
        sprite.parentElement.insertBefore(g, sprite.nextSibling);
        glows[key] = g;
    });
    // Re-sync whenever the sprite's picture (src) or placement (style) changes
    const mo = new MutationObserver(syncTentLights);
    mo.observe(sprite, { attributes: true, attributeFilter: ['src', 'style'] });
    tentLightSprites.set(sprite.id, { sprite, glows, mo });
    syncTentLights();
}
function detachTentLight(sprite) {
    const e = sprite && tentLightSprites.get(sprite.id);
    if (!e) return;
    e.mo.disconnect();
    Object.values(e.glows).forEach(g => g.remove());
    tentLightSprites.delete(sprite.id);
}
function syncTentLights() {
    tentLightSprites.forEach(({ sprite, glows }) => {
        // Use the sprite's real on-screen box (in design px), so moving sprites (animated by transform) are lit where they are
        const inner = sprite.closest('.ts-inner');
        if (!inner) return;
        const ir = inner.getBoundingClientRect();
        const k = (ir.width / 1920) || 1;
        const sr = sprite.getBoundingClientRect();
        const left = (sr.left - ir.left) / k, top = (sr.top - ir.top) / k;
        const w = sr.width / k, h = sr.height / k;
        const src = sprite.getAttribute('src');
        const mask = src ? `url("${src}")` : 'none';
        ['left', 'right'].forEach(key => {
            const g = glows[key], p = TENT_LIGHT_POINTS[key];
            g.style.left = left + 'px';
            g.style.top = top + 'px';
            g.style.width = w + 'px';
            g.style.height = h + 'px';
            g.style.zIndex = sprite.style.zIndex;
            g.style.setProperty('--lx', (p.x - left) + 'px');
            g.style.setProperty('--ly', (p.y - top) + 'px');
            g.style.maskImage = mask;
            g.style.webkitMaskImage = mask;
            g.classList.toggle('on', key === 'left' ? charLightState.left : charLightState.right);
        });
    });
}
// Keep every lit sprite's glow on the sprite each frame (the cat and any other moving sprite).
function tentLightLoop() {
    // Only while the character page is on screen: the lights are not seen anywhere else, and measuring the sprites every frame cost a lot in battle
    if (tentLightSprites.size && !document.getElementById('view-character')?.classList.contains('hidden')) syncTentLights();
    requestAnimationFrame(tentLightLoop);
}
document.addEventListener('DOMContentLoaded', () => {
    attachTentLight(document.getElementById('char-hero'));
    tentLightLoop();
    syncTentSparkEmitters();
});
// Map on the tent wall: asks before going to the campaign map select
function tentMapClick() {
    if (!isCharClear()) return; // the tent only responds in clear screen
    confirmAction('Expedition Map', 'Go to the campaign map select?', () => switchView('expeditions'));
}

// ---- Tent stash: unlock once (50,000 gold + 20 Planks), then 30 slots kept out of the bag ----
const STASH_SLOTS = 30;
const STASH_UNLOCK_GOLD = 50000;
const STASH_UNLOCK_PLANKS = 20;
function stashState() {
    if (!player.storage || typeof player.storage !== 'object') player.storage = { unlocked: false, slots: [] };
    if (!Array.isArray(player.storage.slots)) player.storage.slots = [];
    while (player.storage.slots.length < STASH_SLOTS) player.storage.slots.push(null);
    return player.storage;
}
function tentStashClick() {
    if (!isCharClear()) return;
    stashOpenOrUnlock();
}
// Opens the stash, or offers the one-time unlock (also used by the stash button on the inventory page)
function stashOpenOrUnlock() {
    const st = stashState();
    if (st.unlocked) { openStash(); return; }
    if (player.gold < STASH_UNLOCK_GOLD) { showFloatNotice('Not enough gold.'); return; }
    if (countPlanks() < STASH_UNLOCK_PLANKS) { showFloatNotice(`Not enough Planks (need ${STASH_UNLOCK_PLANKS}).`); return; }
    showGameConfirm('Unlock Stash', `Unlock the stash for ${STASH_UNLOCK_GOLD.toLocaleString()} gold and ${STASH_UNLOCK_PLANKS} Planks?`, 'Unlock', () => {
        if (player.gold < STASH_UNLOCK_GOLD || countPlanks() < STASH_UNLOCK_PLANKS) { showFloatNotice('Not enough gold or Planks.'); return; }
        player.gold -= STASH_UNLOCK_GOLD;
        removeItemByName(PLANK_ITEM.name, STASH_UNLOCK_PLANKS);
        stashState().unlocked = true;
        updateUI();
        if (typeof saveGame === 'function') saveGame();
        openStash();
    });
}
function stashStyles() {
    if (document.getElementById('stash-style')) return;
    const st = document.createElement('style');
    st.id = 'stash-style';
    st.textContent = '.stash-wrap { display: flex; flex-direction: column; gap: 8px; text-align: left; }'
        + ' .stash-cols { display: grid; grid-template-columns: minmax(0, 1fr) 40px minmax(0, 1fr); align-items: start; }'
        + ' .stash-mid { align-self: center; display: flex; justify-content: center; }'
        + ' .stash-hint { font-size: 18px; color: #94a3b8; margin: 0; }'
        + ' .stash-ret { position: absolute; top: 6px; right: 6px; z-index: 5; width: 66px; height: 67px; cursor: pointer; }'
        + ' .stash-ret img { display: block; width: 100%; height: 100%; }'
        + ' .stash-ret .ret-press { display: none; }'
        + ' .stash-ret:active .ret-press { display: block; }'
        + ' .stash-ret:active .ret-normal { display: none; }'
        + ' .stash-mid svg { width: 40px; height: auto; animation: stashArrowSwing 1.2s ease-in-out infinite; }'
        + ' @keyframes stashArrowSwing { 0%, 100% { transform: translateX(-6px); } 50% { transform: translateX(6px); } }'
        + ' .stash-col { min-width: 0; display: flex; flex-direction: column; gap: 6px; }'
        + ' .stash-title { font-size: 24px; font-weight: 800; color: #fbbf24; margin: 0; }'
        + ' .stash-grid { display: grid; grid-template-columns: repeat(auto-fill, 65px); justify-content: space-between; gap: 5px; max-height: 52vh; overflow-y: auto; padding: 2px; }'
        // Same slot graphic as the bag, 40% smaller (bag cell is 108 x 104)
        + ' .stash-slot { position: relative; width: 65px; height: 62px; padding: 0; border: 0; background-color: transparent; background-image: url("assets/pages/character/inventoryslot2.png"); background-size: 100% 100%; display: flex; align-items: center; justify-content: center; cursor: pointer; }'
        + ' .stash-slot:hover { filter: brightness(1.1); }'
        + ' .stash-slot.sel { box-shadow: inset 0 0 0 3px #e6b422, 0 0 8px #f5c542; }'
        + ' .stash-slot .qty { position: absolute; right: 3px; bottom: 2px; font-size: 15px; font-weight: 900; color: #fff; text-shadow: 0 1px 2px #000, 0 0 3px #000; pointer-events: none; }'
        + ' #stash-detail { position: fixed; z-index: 90; width: min(460px, 94vw); max-height: 80vh; overflow-y: auto; background-color: #111a2c !important; border: 2px solid #26344f !important; border-radius: 16px; padding: 16px; box-shadow: 0 10px 30px rgba(0,0,0,.6); }';
    document.head.appendChild(st);
}
function stashSlotHTML(item, src, idx) {
    const onclick = src === 'stash' ? `stashClick('stash', ${idx})` : `stashClick('bag', ${idx})`;
    const sel = stashDetailKey === src + ':' + idx ? ' sel' : '';
    return `<button class="stash-slot${sel}" data-src="${src}" data-idx="${idx}" onclick="${onclick}" title="${escapeHtml(item ? item.name : '')}">`
        + (item ? `<span class="flex items-center justify-center" style="width:70%;height:70%;">${itemIconHTML(item, 40)}</span>` : '')
        + (item && (item.qty || 1) > 1 ? `<span class="qty">x${item.qty}</span>` : '')
        + `</button>`;
}
function openStash() {
    const st = stashState();
    if (!st.unlocked) return;
    stashStyles();
    closeStashDetail(); // the item it showed may have moved
    const bag = openInventory();
    const stashUsed = st.slots.filter(Boolean).length;
    const bagUsed = bag.filter(Boolean).length;
    const stashCells = st.slots.map((it, i) => stashSlotHTML(it, 'stash', i)).join('');
    const bagCells = bag.map((it, i) => stashSlotHTML(it, 'bag', i)).join('');
    const html = `<div class="stash-wrap">
        <div class="stash-cols">
            <div class="stash-col">
                <p class="stash-title">Stash · ${stashUsed}/${STASH_SLOTS}</p>
                <div class="stash-grid">${stashCells}</div>
            </div>
            <div class="stash-mid" aria-hidden="true"><svg viewBox="0 0 40 24"><path d="M2 12 H38 M2 12 L10 4 M2 12 L10 20 M38 12 L30 4 M38 12 L30 20" stroke="#fbbf24" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
            <div class="stash-col">
                <p class="stash-title">Bag · ${bagUsed}/${bagSlotCount()}</p>
                <div class="stash-grid">${bagCells}</div>
            </div>
        </div>
        <p class="stash-hint">Tap to move an item. Hold or hover for details.</p>
    </div>`;
    showModal('Stash', '', html);
    // Return button: the same image button as the inventory page, at the window's top-right corner
    const panel = document.getElementById('game-modal')?.firstElementChild;
    if (panel) {
        const ret = document.createElement('div');
        ret.id = 'stash-return';
        ret.className = 'stash-ret';
        ret.setAttribute('role', 'button');
        ret.onclick = () => closeModal();
        ret.innerHTML = '<img class="ret-normal" src="assets/cha/button/returnbuttonsmall_q85.webp" alt="">' + '<img class="ret-press" src="assets/cha/button/returnbuttonpresssmall_q85.webp" alt="">';
        panel.appendChild(ret);
    }
}
// Tap: stash -> bag, bag -> stash (suppressed right after a long press, which opens the details)
function stashClick(src, idx) {
    if (stashSuppressClick) return;
    if (src === 'stash') stashTake(idx); else stashPut(idx);
}
// Bag -> stash: stackables top up existing stacks first, then fill empty slots
function stashPut(bagIdx) {
    const st = stashState();
    const s = player.inventory && player.inventory[bagIdx];
    if (!s) return;
    const lim = stackLimit(s);
    let left = s.qty || 1;
    const start = left;
    if (isStackable(s)) {
        for (const c of st.slots) {
            if (left <= 0) break;
            if (c && c.name === s.name) {
                const add = Math.min(lim - (c.qty || 1), left);
                if (add > 0) { c.qty = (c.qty || 1) + add; left -= add; }
            }
        }
    }
    for (let i = 0; i < st.slots.length && left > 0; i++) {
        if (!st.slots[i]) {
            const take = Math.min(lim, left);
            st.slots[i] = { ...s, qty: take };
            left -= take;
        }
    }
    if (left === start) { showFloatNotice('Stash is full.'); return; }
    if (left <= 0) player.inventory[bagIdx] = null; else s.qty = left;
    updateUI();
    if (typeof saveGame === 'function') saveGame();
    openStash();
}
// Stash -> bag: as many as the bag has room for
function stashTake(i) {
    const st = stashState();
    const c = st.slots[i];
    if (!c) return;
    const want = c.qty || 1;
    const fit = Math.min(want, countFreeCapacity({ ...c, qty: want }));
    if (fit <= 0) { showFloatNotice('Bag is full.'); return; }
    if (!placeItemInInventory({ ...c, qty: fit })) { showFloatNotice('Bag is full.'); return; }
    if (want - fit <= 0) st.slots[i] = null; else c.qty = want - fit;
    updateUI();
    if (typeof saveGame === 'function') saveGame();
    openStash();
}

// ---- Guide book (granted once at level 30, kept in the stash): walks the player from the main page to the stash ----
const GUIDE_ITEM = { name: 'Guide', type: 'guide', maxStack: 1, price: 0, desc: 'A step-by-step walkthrough, starting from the main page.', lore: 'Notes for a new adventurer: where to go next, and where your stash is.' };
const GUIDE_WALK = [
    { view: 'town', sel: '#view-town [data-action="character"]', text: 'Start here: tap the Character button to open your tent.' },
    { view: 'character', sel: '#view-character .inv-top-btns button[title="Stash"]', text: 'Tap the Stash icon at the top right of your bag to open your stash.' }
];
let guideWalkStep = -1, guideWalkTarget = null, guideWalkHandler = null;
function guideWalkClear() {
    document.getElementById('guide-walk-overlay')?.remove();
    document.getElementById('guide-walk-tip')?.remove();
    if (guideWalkTarget) {
        guideGlowOff(guideWalkTarget);
        if (guideWalkHandler) guideWalkTarget.removeEventListener('click', guideWalkHandler);
    }
    guideWalkTarget = null; guideWalkHandler = null; guideWalkStep = -1;
}
function openGuideBook() {
    closeStashDetail();
    switchView('town');
    guideWalkShow(0);
}
function guideWalkShow(i) {
    guideWalkClear();
    const s = GUIDE_WALK[i];
    if (!s) return;
    const inner = document.querySelector('#view-' + s.view + ' .ts-inner');
    const el = document.querySelector(s.sel);
    if (!inner || !el) return;
    guideWalkStep = i;
    const overlay = document.createElement('div');
    overlay.id = 'guide-walk-overlay';
    overlay.style.cssText = 'position:absolute; inset:0; z-index:50; background:rgba(2,6,15,.72);';
    inner.appendChild(overlay);
    guideWalkTarget = el;
    guideGlowOn(el);
    // Clicking the glowing target does its normal action, then the walkthrough moves on (or ends)
    guideWalkHandler = () => {
        const next = i + 1;
        guideWalkClear();
        if (next < GUIDE_WALK.length) setTimeout(() => guideWalkShow(next), 0);
    };
    el.addEventListener('click', guideWalkHandler);
    const r = el.getBoundingClientRect(), sr = inner.getBoundingClientRect(), scale = sr.width / 1920;
    const cx = (r.left - sr.left + r.width / 2) / scale;
    const topY = (r.top - sr.top) / scale, bottomY = (r.bottom - sr.top) / scale;
    const tip = document.createElement('div');
    tip.id = 'guide-walk-tip';
    const below = topY < 300; // near the top of the screen: the tip goes under the target instead
    tip.style.cssText = `position:absolute; z-index:52; width:min(420px, 80%); background:#0f172a; border:1px solid #fbbf24; color:#fde68a; padding:10px 14px; border-radius:12px; font-size:20px; line-height:1.3; text-align:center; left:${cx}px; top:${below ? bottomY + 12 : topY - 12}px; transform:translate(-50%, ${below ? '0' : '-100%'});`;
    tip.innerHTML = `<div>${s.text}</div><button onclick="guideWalkClear()" style="margin-top:8px; padding:4px 14px; border-radius:8px; border:1px solid #92400e; background:#1e293b; color:#fde68a; font-size:16px; cursor:pointer;">Close</button>`;
    inner.appendChild(tip);
}

// Stash and bag cells: hover (1 s) or long-press (0.5 s) opens a detail window, like the bag
let stashDetailKey = null, stashHoverOpened = false;
let stashHoverTimer = null, stashPressTimer = null, stashPressStart = null, stashSuppressClick = false;
function stashCellRef(target) {
    const c = target && target.closest ? target.closest('.stash-slot[data-src]') : null;
    return c ? { src: c.dataset.src, idx: Number(c.dataset.idx) } : null;
}
function inStashDetail(target) { return !!(target && target.closest && target.closest('#stash-detail')); }
function closeStashDetail() {
    const p = document.getElementById('stash-detail');
    if (p) { p.style.display = 'none'; p.innerHTML = ''; }
    stashDetailKey = null;
    stashHoverOpened = false;
    document.querySelectorAll('.stash-slot.sel').forEach(el => el.classList.remove('sel'));
}
function stashShowDetail(src, idx, byHover = false) {
    const st = stashState();
    const item = src === 'stash' ? st.slots[idx] : (player.inventory || [])[idx];
    if (!item) { closeStashDetail(); return; }
    const key = src + ':' + idx;
    const p0 = document.getElementById('stash-detail');
    if (p0 && p0.style.display !== 'none' && stashDetailKey === key) { stashHoverOpened = stashHoverOpened && byHover; return; }
    if (!document.getElementById('stash-detail')) stashStyles();
    let p = document.getElementById('stash-detail');
    if (!p) { p = document.createElement('div'); p.id = 'stash-detail'; p.className = 'art-panel dd-skin'; document.body.appendChild(p); }
    const isEquip = !!item.slot;
    const isPotion = item.type === 'potion';
    const rarity = RARITY_INFO[item.rarity];
    const kind = isEquip ? item.slot : (isPotion ? 'Consumable' : 'Item');
    const title = (item.favorite ? '★ ' : '') + item.name + (item.refineLevel > 0 ? ` +${item.refineLevel}` : '');
    const btn = item.type === 'guide' ? `<button onclick="openGuideBook()" class="dd-btn primary">Read</button>` : src === 'stash'
        ? `<button onclick="stashTake(${idx})" class="dd-btn primary">Take out</button>`
        : `<button onclick="stashPut(${idx})" class="dd-btn primary">Store</button>`;
    stashDetailKey = key;
    stashHoverOpened = byHover;
    ddFill(p, {
        close: 'closeStashDetail()',
        icon: itemIconHTML(item, 64),
        source: itemSourceHTML(item),
        name: title,
        meta: `${kind}${rarity ? ' · ' + rarity.name : ''}${isEquip ? ` · Requires Lv ${item.levelReq || 1}` : ''}`,
        tier: item.rarity, // name and icon frame use the gear tier colour
        // Same layout as the shop item detail: item stats only, no compare
        stats: isEquip ? ddStatRows(item.stats) : (isPotion ? `<span>Restores ${potionHealText(item)} · Qty ${item.qty || 1}</span>` : ((item.qty || 1) > 1 ? `<span>Qty ${item.qty}</span>` : '')),
        primary: btn
    });
    p.style.display = 'block';
    // Centered on screen, above the stash window
    const w = Math.min(340, window.innerWidth * 0.92);
    p.style.left = Math.max(8, (window.innerWidth - w) / 2) + 'px';
    p.style.top = Math.max(8, (window.innerHeight - p.offsetHeight) / 2) + 'px';
    document.querySelectorAll('.stash-slot').forEach(el => {
        el.classList.toggle('sel', el.dataset.src === src && Number(el.dataset.idx) === idx);
    });
}
document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = stashCellRef(e.target);
    clearTimeout(stashHoverTimer); stashHoverTimer = null;
    if (!r) return;
    stashHoverTimer = setTimeout(() => stashShowDetail(r.src, r.idx, true), BAG_HOVER_MS);
});
document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = stashCellRef(e.target);
    const to = e.relatedTarget;
    if (r) {
        clearTimeout(stashHoverTimer); stashHoverTimer = null;
        const t = stashCellRef(to);
        if (t && t.src === r.src && t.idx === r.idx) return; // moving inside the same cell
        if (inStashDetail(to)) return; // moving into the window: it stays open
        if (stashHoverOpened) closeStashDetail();
        return;
    }
    if (inStashDetail(e.target) && stashHoverOpened && !inStashDetail(to) && !stashCellRef(to)) closeStashDetail();
});
// Press and hold (0.5 s) opens the detail: touch, pen or the left mouse button
document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const r = stashCellRef(e.target);
    if (!r) return;
    stashPressStart = { x: e.clientX, y: e.clientY };
    clearTimeout(stashPressTimer);
    stashPressTimer = setTimeout(() => {
        stashSuppressClick = true; // the tap that ends this press must not move the item
        setTimeout(() => { stashSuppressClick = false; }, 800);
        stashShowDetail(r.src, r.idx, false);
    }, BAG_LONGPRESS_MS);
});
document.addEventListener('pointermove', (e) => {
    if (!stashPressStart) return;
    if (Math.hypot(e.clientX - stashPressStart.x, e.clientY - stashPressStart.y) > 10) clearTimeout(stashPressTimer);
});
document.addEventListener('pointerup', () => { clearTimeout(stashPressTimer); stashPressStart = null; });
document.addEventListener('pointercancel', () => { clearTimeout(stashPressTimer); stashPressStart = null; });

// Desk: Rune Thread Lore rolls up from the bottom of the screen; tap to close
const RUNE_LORE = [
    'Long before the first campfire, the lands of Asgard were held together by a single thread of runes, spun by the Weavers beneath the roots of the world.',
    'Each rune carries a part of that thread: fire for courage, ice for patience, earth for endurance and wind for speed. Where the threads met, the first camps were raised.',
    'The Weavers vanished when the World-Eater woke. Its hunger unravelled the thread, and the runes scattered across the land like sparks from a broken forge.',
    'Those who gather the scattered runes are called Thread-bearers. Every rune you carry adds a knot to the thread, and every knot holds back the dark a little longer.',
    'The expedition gates open onto the old roads the Weavers once walked. Each path is guarded by creatures that feed on lost runes, and each map runs deeper than the last.',
    'Return to camp between expeditions. Rest, tend your pets and sharpen your steel, for the thread is only as strong as the hands that hold it.',
    'The World-Eater is still asleep. Keep the thread strong, Thread-bearer.'
];
function openRuneLore() {
    if (!isCharClear() || document.getElementById('rune-lore')) return;
    const el = document.createElement('div');
    el.id = 'rune-lore';
    el.innerHTML = `<div class="rl-track"><h2>Rune Thread Lore</h2>${RUNE_LORE.map(p => `<p>${p}</p>`).join('')}</div><div class="rl-hint">Tap to close</div>`;
    document.body.appendChild(el);
    const track = el.querySelector('.rl-track');
    const anim = track.animate(
        [{ transform: 'translate(-50%, 100vh)' }, { transform: 'translate(-50%, -' + track.offsetHeight + 'px)' }],
        { duration: 45000, easing: 'linear', fill: 'forwards' }
    );
    anim.onfinish = () => el.remove();
    el.addEventListener('click', () => el.remove());
}

function toggleCharLight(side) {
    if (!isCharClear()) return; // the tent only responds in clear screen
    charLightState[side] = !charLightState[side];
    renderCharLights();
    // Both lights off: sleep. Any light on: back to stand.
    tentPoseSet(!charLightState.left && !charLightState.right ? 'sleep' : 'stand');
}

// ---- Tent poses: stand (default), sit (red carpet), sleep (both lights off, or back to the leather to stand).
// Each change fades out (0.5s), swaps the picture, and fades back in (0.5s).
let tentPose = 'stand', tentPoseTarget = 'stand', tentPoseSwapTimer = null;
const TENT_POSES = {
    sit: { src: 'assets/pages/character/pose/sit_4.webp', left: 470, top: 694, w: 194, h: 185, anim: 'none' }, // on the left side of the red carpet box,
    sleep: { src: 'assets/pages/character/pose/sleep_q85.webp', left: 536, top: 642, w: 224, h: 124, anim: 'none' } // in the green box (bed)
};
// Costume tent pictures: the worn costume's stand, sit and sleep (same canvas sizes as the gear pictures)
const COSTUME_TENT = {
    christmas: { stand: 'assets/costume/christmas/tent_stand_q90.webp', sit: 'assets/costume/christmas/tent_sit_q90.webp', sleep: 'assets/costume/christmas/tent_sleep_q90.webp' },
    blue_samurai: { stand: 'assets/costume/blue_samurai/tent_stand_v1_q90.webp', sit: 'assets/costume/blue_samurai/tent_sit_v1_q90.webp', sleep: 'assets/costume/blue_samurai/tent_sleep_v1_q90.webp' },
    red_samurai: { stand: 'assets/costume/red_samurai/tent_stand_v1_q90.webp', sit: 'assets/costume/red_samurai/tent_sit_v1_q90.webp', sleep: 'assets/costume/red_samurai/tent_sleep_v1_q90.webp' },
    yellow_samurai: { stand: 'assets/costume/yellow_samurai/tent_stand_v1_q90.webp', sit: 'assets/costume/yellow_samurai/tent_sit_v1_q90.webp', sleep: 'assets/costume/yellow_samurai/tent_sleep_v1_q90.webp' },
    wanderer_samurai: { stand: 'assets/costume/wanderer_samurai/tent_stand_v2_q90.webp', sit: 'assets/costume/wanderer_samurai/tent_sit_v2_q90.webp', sleep: 'assets/costume/wanderer_samurai/tent_sleep_v2_q90.webp' }
};
// Per-costume tent layout: 'aspect' is the picture's width / height (keeps the pose from stretching);
// 'scale' resizes the pose (each pose is 5% smaller than before this change)
const COSTUME_TENT_LAYOUT = {
    // Blue stand keeps its own picture's aspect (475 x 539), sized to the standing height; sit and sleep are 20% smaller than before
    blue_samurai: { stand: { scale: 0.9025, aspect: 475 / 539 }, sit: { scale: 0.8786, aspect: 402 / 416 }, sleep: { scale: 1.15, aspect: 644 / 350 } },
    // Red: same sizes as blue; each picture keeps its own aspect (stand 352 x 703, sit 358 x 391, sleep 568 x 327)
    red_samurai: { stand: { scale: 0.9025, aspect: 352 / 703 }, sit: { scale: 0.8786, aspect: 358 / 391 }, sleep: { scale: 1.035, aspect: 568 / 327 } },
    // Yellow: same sizes as red; each picture keeps its own aspect (stand 451 x 794, sit 388 x 406, sleep 576 x 385)
    yellow_samurai: { stand: { scale: 0.9025, aspect: 451 / 794 }, sit: { scale: 0.9225, aspect: 388 / 406 }, sleep: { scale: 1.035, aspect: 576 / 385 } },
    wanderer_samurai: { stand: { scale: 0.9025 }, sit: { scale: 1.1875, aspect: 274 / 228 }, sleep: { scale: 1.14, aspect: 374 / 223 } }
};
function costumeTentLayout(pose) {
    const c = typeof player !== 'undefined' && player.equipped && player.equipped.costume;
    const set = c && c.costumeId && COSTUME_TENT_LAYOUT[c.costumeId];
    return (set && set[pose]) || null;
}
function wornCostumeTentSrc(pose) {
    const c = typeof player !== 'undefined' && player.equipped && player.equipped.costume;
    const set = c && c.costumeId && COSTUME_TENT[c.costumeId];
    return (set && set[pose]) || null;
}
function tentStandSrc() { return wornCostumeTentSrc('stand') || tentHeroSrc; }
// Tent level 3 moves the sleep pose 20 px left and 20 px up (its bed is drawn a bit lower in that scene)
const TENT_POSE_NUDGE = { 3: { sleep: { dx: -20, dy: -20 } } };
function tentPoseLayout(el) {
    const P = TENT_POSES[tentPose];
    if (!P) return;
    const nudge = (TENT_POSE_NUDGE[homeTentLevel()] || {})[tentPose] || { dx: 0, dy: 0 };
    const cSrc = wornCostumeTentSrc(tentPose);
    let w = P.w, h = P.h, left = P.left, top = P.top;
    const lay = cSrc ? costumeTentLayout(tentPose) : null;
    if (lay && lay.aspect) {
        if (lay.scale) { const nw = w * lay.scale; left += (w - nw) / 2; w = nw; } // grow/shrink around the centre
        const nh = w / lay.aspect; top += h - nh; h = nh;                         // keep the feet on the same line
    }
    setHeroSrc(el, cSrc || P.src);
    el.style.width = w + 'px';
    el.style.height = h + 'px';
    el.style.left = (left + nudge.dx) + 'px';
    el.style.top = (top + nudge.dy) + 'px';
    el.style.maxWidth = 'none';
    el.style.maxHeight = 'none';
    el.style.animation = P.anim;
    const sh = document.getElementById('char-shadow');
    if (sh) sh.style.display = tentPose === 'sleep' ? 'none' : '';
}
function tentPoseSet(name) {
    if (!isCharClear()) return;
    if (name === tentPoseTarget) return;
    tentPoseTarget = name;
    const el = document.getElementById('char-hero');
    if (!el) return;
    clearTimeout(tentPoseSwapTimer);
    el.style.transition = 'opacity .5s ease';
    el.style.opacity = '0';
    tentPoseSwapTimer = setTimeout(() => {
        tentPose = name;
        if (name === 'stand') { el.style.animation = ''; syncHeroSprites(); } // back to the gear-composed standing hero
        else tentPoseLayout(el);
        el.style.opacity = '1';
    }, 500);
}
// Red carpet: sit down. Yellow leather: stand up.
function tentSitClick() { if (isCharClear()) tentPoseSet('sit'); }
function tentStandClick() { if (isCharClear()) tentPoseSet('stand'); }
// Sparks keep flying up from a lit tent light (like fire), for as long as the light is on
const tentSparkTimers = {};
function tentSparkEmit(side) {
    const inner = document.querySelector('#character-stage .ts-inner');
    const p = TENT_LIGHT_POINTS[side];
    if (!inner || !p) return;
    const d = document.createElement('div');
    d.className = 'tent-spark';
    const size = 2 + Math.random() * 3;
    d.style.width = size + 'px';
    d.style.height = size + 'px';
    d.style.left = (p.x + (Math.random() * 2 - 1) * 22) + 'px';
    d.style.top = (p.y + (Math.random() * 2 - 1) * 12) + 'px';
    inner.appendChild(d);
    const rise = 70 + Math.random() * 60, sway = (Math.random() * 2 - 1) * 30;
    const anim = d.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.1)', opacity: 1, offset: 0.2 },
        { transform: `translate(calc(-50% + ${sway * 0.5}px), calc(-50% - ${rise * 0.5}px)) scale(.8)`, opacity: 0.8, offset: 0.6 },
        { transform: `translate(calc(-50% + ${sway}px), calc(-50% - ${rise}px)) scale(.2)`, opacity: 0 }
    ], { duration: 2400 + Math.random() * 900, easing: 'ease-out' });
    anim.onfinish = () => d.remove();
}
// Start a spark emitter while a lamp is on; stop it when the lamp goes off
function syncTentSparkEmitters() {
    // Sparks play only on the tent (clear screen) while the lamp is on
    ['left', 'right'].forEach(side => {
        const on = charLightState[side] && isCharClear();
        if (on && !tentSparkTimers[side]) tentSparkTimers[side] = setInterval(() => tentSparkEmit(side), 320);
        if (!on && tentSparkTimers[side]) { clearInterval(tentSparkTimers[side]); delete tentSparkTimers[side]; }
    });
    if (!isCharClear()) document.querySelectorAll('#character-stage .tent-spark').forEach(n => n.remove());
}

// Clear screen: hide equipment and inventory panels to show only the character background. Press again to restore.
function isCharClear() {
    return !!document.getElementById('view-character')?.classList.contains('screen-clear');
}
// How far the character moves to reach the centre of the tent (design px) while the screen is cleared
const CHAR_CLEAR_OFFSET = { dx: 756, dy: 45 };
function toggleCharClear() {
    const view = document.getElementById('view-character');
    if (!view) return;
    view.classList.toggle('screen-clear');
    closeTentMenu();
    if (!view.classList.contains('screen-clear')) { view.classList.remove('ui-off'); closePetPanel(); }
    updateTentTopLabels();
    syncHeroSprites();
    syncTentSparkEmitters();
}
// Boss Gauntlet picker on the Events page: 'all' cycles through every map's boss; a map key fights that boss on every stage
let bossGauntletPick = 'all';
function populateBossGauntletPick() {
    const sel = document.getElementById('boss-gauntlet-pick');
    if (!sel || typeof GAME_DATA === 'undefined' || !GAME_DATA.maps) return;
    const bosses = Object.entries(GAME_DATA.maps).filter(([, m]) => m && m.boss);
    sel.innerHTML = '<option value="all">All bosses (cycle)</option>' + bosses.map(([k, m]) =>
        `<option value="${k}">${petEsc(m.boss.name || k)}${m.levelReq ? ` (Lv ${m.levelReq}+)` : ''}</option>`).join('');
    sel.value = bosses.some(([k]) => k === bossGauntletPick) ? bossGauntletPick : 'all';
}
function setBossGauntletPick(value) { bossGauntletPick = value; }
// The return button on the character page: back to friends while visiting a friend's tent, otherwise to town
function charReturn() {
    if (friendTentVisiting()) exitFriendTent();
    else switchView('town');
}
// The main page player opens the tent: the character page with the screen cleared
function openTentPage() {
    switchView('character');
    if (!isCharClear()) toggleCharClear();
}

// Pet walk settings (design px and seconds). The pets wander the green floor area (feet points).
const TENT_CAT = { frameMs: 220, frames: 6, speed: 90, w: 193, h: 120, feetDy: 110, shadowW: 150, shadowH: 30 };
const TENT_FLOOR = { x0: 560, x1: 1360, y0: 812, y1: 866 };

// Main page sparkles: small golden glints drift up across the town scene now and then.
// They only spawn while the main page is showing.
function spawnTownSparkle() {
    const host = document.getElementById('town-sparkles');
    const town = document.getElementById('view-town');
    if (!host || !town || town.classList.contains('hidden')) return;
    const s = document.createElement('span');
    s.className = 'town-sparkle';
    s.style.left = (80 + Math.random() * 1760) + 'px';
    s.style.top = (300 + Math.random() * 700) + 'px';
    s.style.setProperty('--dx', (Math.random() * 40 - 20).toFixed(1) + 'px');
    s.style.setProperty('--dy', (-30 - Math.random() * 40).toFixed(1) + 'px');
    s.style.animationDuration = (1.4 + Math.random() * 1.2).toFixed(2) + 's';
    host.appendChild(s);
    setTimeout(() => s.remove(), 2800);
}
setInterval(() => { if (!document.hidden && Math.random() < 0.8) spawnTownSparkle(); }, 250);

// Straw man (training dummy) on the main page. Click it: the hero attacks it, it reacts with one of two hurt sets, and it shows the damage from the player's own stats (defence 0, unlimited HP). A hit can be a critical, with the combat crit sound and slash.
const STRAW_FRAME_MS = 100;
const STRAW_HURT_SETS = [[1, 2, 3], [4, 5, 6, 7, 8]]; // one set is picked at random per hit
const TOWN_HERO_LUNGE_PX = 36, TOWN_HERO_WINDUP_PX = -11; // the combat lunge, at the main page's hero scale
let strawBusy = false;
function setStrawFrame(i) {
    const el = document.getElementById('town-dummy');
    if (el) el.src = `assets/page01/straw/s${i}_q85.webp`;
}
function playStrawHurt() {
    const set = STRAW_HURT_SETS[Math.random() < 0.5 ? 0 : 1];
    set.forEach((f, k) => setTimeout(() => setStrawFrame(f), k * STRAW_FRAME_MS));
    setTimeout(() => setStrawFrame(1), set.length * STRAW_FRAME_MS); // back to rest
}
// Main page hero frame, placed the same way as syncHeroSprites (feet on the same spot, same scale)
function setTownHeroFrame(f) {
    const el = document.getElementById('town-hero');
    if (!el || !f) return;
    const s = HERO_PAGE_SCALE * 0.9;
    const o = HERO_PAGE_ORIGIN['town-hero'];
    if (el.getAttribute('src') !== f.src) el.src = f.src;
    el.style.width = f.w * s + 'px';
    el.style.height = f.h * s + 'px';
    el.style.left = (o.left + HERO_PAGE_FEET.x - f.fx * s) + 'px';
    el.style.top = (o.top + HERO_PAGE_FEET.y - f.fy * s) + 'px';
}
function playTownHeroAttack(hit) {
    const P = combatPose();
    const wrap = document.getElementById('town-hero-wrap');
    if (!P.IDLE || !wrap) return;
    // A critical uses the critical poses, as in combat; otherwise the attack poses
    const first = f => (Array.isArray(f) ? f[0] : f);
    const windup = hit.crit ? first(P.CRI) : P.ATTACK;
    const strike = hit.crit ? (first(P.CRI2) || first(P.CRI)) : (P.ATTACK2 || P.ATTACK);
    setTownHeroFrame(alignTorso(windup, P.IDLE));                         // wind-up
    setTimeout(() => setTownHeroFrame(alignTorso(strike, P.IDLE)), 100);  // strike
    setTimeout(() => syncHeroSprites(), 350);                             // back to idle
    wrap.animate([
        { transform: 'translateX(0px)' },
        { transform: `translateX(${TOWN_HERO_WINDUP_PX}px)`, offset: 100 / 350 },
        { transform: `translateX(${TOWN_HERO_LUNGE_PX}px)`, offset: 190 / 350 },
        { transform: 'translateX(0px)' }
    ], { duration: 350, easing: 'linear' });
    setTimeout(() => {
        strawHit(hit);
        playStrawHurt();
    }, 190);
}

// Damage the straw man takes, from the player's own attack and crit. It has no defence and unlimited HP, so every hit counts in full.
function strawHitDamage() {
    const d = getDerivedStats();
    const crit = Math.random() * 100 < d.crit;
    let dmg = Math.max(1, Math.floor(d.atk));
    if (crit) dmg = Math.max(1, Math.floor(dmg * (1.5 + (skillBonus('critDmgPct') + setStat('critDmgPct')) / 100)));
    return { dmg, crit };
}
// Floating damage number over the straw man on the main page (white normal, orange critical, as in combat)
function showStrawDamage(text, crit) {
    const dummy = document.getElementById('town-dummy');
    const stage = document.getElementById('town-scene');
    if (!dummy || !stage) return;
    const ib = stage.getBoundingClientRect(), b = dummy.getBoundingClientRect();
    const sc = (ib.width / stage.offsetWidth) || 1;
    const el = document.createElement('div');
    el.className = 'combat-dmg' + (crit ? ' crit' : '');
    el.textContent = text;
    el.style.left = ((b.left + b.width / 2 - ib.left) / sc) + 'px';
    el.style.top = ((b.top - ib.top) / sc - 20) + 'px';
    stage.appendChild(el);
    setTimeout(() => el.remove(), crit ? 1400 : 900);
}
// The combat slash over the straw man: the normal slash, or the crit slash for a critical hit
function playStrawSlash(crit) {
    const dummy = document.getElementById('town-dummy');
    const stage = document.getElementById('town-scene');
    if (!dummy || !stage) return;
    const cfg = crit
        ? { frames: CRIT_SLASH_FRAMES, ms: CRIT_SLASH_FRAME_MS, scale: 0.35 }
        : { frames: ATK_SLASH_FRAMES, ms: ATK_SLASH_FRAME_MS, scale: 0.455 };
    const ib = stage.getBoundingClientRect(), b = dummy.getBoundingClientRect();
    const sc = (ib.width / stage.offsetWidth) || 1;
    const cx = (b.left + b.width / 2 - ib.left) / sc, cy = (b.top + b.height / 2 - ib.top) / sc;
    let img = stage.querySelector('.straw-slash');
    if (!img) {
        img = document.createElement('img');
        img.className = 'straw-slash';
        img.alt = '';
        img.setAttribute('aria-hidden', 'true');
        img.style.cssText = 'position:absolute; pointer-events:none; z-index:4;';
        stage.appendChild(img);
    }
    clearTimeout(img._slashTimer);
    let f = 0;
    const step = () => {
        const last = f === cfg.frames.length - 1;
        setSlashFrame(img, cfg.frames[f], cfg.scale, cx, cy, last);
        img._slashTimer = setTimeout(() => {
            f++;
            if (f >= cfg.frames.length) { img.style.display = 'none'; return; }
            step();
        }, last ? SLASH_LAST_FRAME_MS : cfg.ms);
    };
    step();
}
// One straw hit: damage number, slash, and the combat hit or crit sound
function strawHit(hit) {
    const { dmg, crit } = hit;
    player.strawHits = (player.strawHits || 0) + 1; // total straw man hits (avatar unlock)
    if (player.strawHits % 10 === 0 && typeof saveGame === 'function') saveGame();
    showStrawDamage(String(dmg), crit);
    playStrawSlash(crit);
    playSfx(attackSfx(crit));
    strawBolts();
}
// Bolts on the straw man: the same chances as in combat (bolt runes + Arcane bolt nodes + Arcane Strike, each element
// rolled on its own) and the same damage (30% MATK per bolt, Bolt damage nodes). The straw man has no element.
function strawBolts() {
    if (typeof playBoltFx !== 'function') return;
    const BOLTS = [['fireBolt', 'fire', 'boltFire'], ['coldBolt', 'water', 'boltWater'], ['thunderBolt', 'wind', 'boltWind'], ['rockBolt', 'earth', 'boltEarth']];
    const strike = skillBonus('arcaneStrike');
    const d = getDerivedStats();
    const per = Math.max(1, Math.floor(d.matk * BOLT_MATK_RATIO * (1 + skillBonus('boltDmgPct') / 100)));
    let casts = 0;
    BOLTS.forEach(([rune, elem, node]) => {
        const ch = runeN(rune) + skillBonus(node) + strike;
        if (ch > 0 && Math.random() * 100 < ch) {
            playBoltFx(elem, '#town-dummy', 4, casts * BOLT_CAST_GAP_MS, [per, per, per, per], 'town');
            casts++;
        }
    });
}
function strawAttack() {
    if (strawBusy) return;
    strawBusy = true;
    playTownHeroAttack(strawHitDamage()); // the crit roll decides the pose and the damage together
    setTimeout(() => { strawBusy = false; }, 500);
}

// Blacksmith at the smithy on the main page: mostly idle; now and then the hammer swing plays once. Click him to open refinement.
const SMITH_IDLE_FRAME = 1, SMITH_FRAME_MS = 110;
let smithSwinging = false;
function setSmithFrame(i) {
    const el = document.getElementById('town-smith');
    if (el) el.src = `assets/page01/smith/k${i}_q85.webp`;
}
const SMITH_SWING_FRAMES = [1, 2, 3, 4, 5, 6, 7, 8, 9]; // one swing: raise, one hit, raise again
const SMITH_HIT_FRAME = 6; // the hammer lands on the anvil here; the sound plays on this frame
function playSmithSwing() {
    if (smithSwinging) return;
    smithSwinging = true;
    const total = SMITH_SWING_FRAMES.length;
    for (let k = 0; k < total; k++) {
        setTimeout(() => setSmithFrame(SMITH_SWING_FRAMES[k]), k * SMITH_FRAME_MS);
    }
    const hitIndex = SMITH_SWING_FRAMES.indexOf(SMITH_HIT_FRAME);
    setTimeout(() => playSfx(SFX.blacksmith, 0.5), hitIndex * SMITH_FRAME_MS); // one hit, one sound, in sync with the hammer
    setTimeout(() => { smithSwinging = false; setSmithFrame(SMITH_IDLE_FRAME); }, total * SMITH_FRAME_MS);
}
// Shopkeeper at the shop on the main page: idle sway; once a minute she plays her book-and-quill sequence
const SHOP_SEQ = [1, 2, 3, 4, 6, 5, 7, 8, 9, 10, 9, 10, 9, 8, 9, 10, 9, 8, 5, 6, 4, 3, 2, 1];
let shopPlaying = false;
[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].forEach(k => { const pre = new Image(); pre.src = `assets/cha/page/shopkeeper/shop_f${k}_q85.webp`; });
function shopFrame(k) {
    const el = document.getElementById('shop-keeper-img');
    if (el) el.src = k === 'base' ? 'assets/cha/page/shopkeeper/shop_base_q85.webp' : `assets/cha/page/shopkeeper/shop_f${k}_q85.webp`;
}
function playShopKeeper() {
    if (shopPlaying) return;
    shopPlaying = true;
    let i = 0;
    const step = () => {
        if (i >= SHOP_SEQ.length) { shopFrame('base'); shopPlaying = false; return; }
        const f = SHOP_SEQ[i++];
        shopFrame(f);
        // frames 1-6: 200-300 ms, frames 7-10: 600-700 ms
        setTimeout(step, f <= 6 ? 200 + Math.random() * 100 : 600 + Math.random() * 100);
    };
    step();
}
function scheduleShopKeeper() {
    setTimeout(() => {
        const town = document.getElementById('view-town');
        const covered = ['view-name-select', 'view-signin'].some(id => { const v = document.getElementById(id); return v && !v.classList.contains('hidden'); });
        if (town && !town.classList.contains('hidden') && !covered) playShopKeeper();
    }, Math.random() * 60000);
    setTimeout(scheduleShopKeeper, 60000);
}
scheduleShopKeeper();

// Black cat beside the shopkeeper: click plays 6, 4, 6 slowly with an angry sound; 10 second cooldown
let blackCatCooldownUntil = 0, blackCatPlaying = false;
[1, 3, 4, 6].forEach(k => { const pre = new Image(); pre.src = `assets/cha/page/blackcat/cat_${k}_q85.webp`; });
function setBlackCat(k) {
    const el = document.getElementById('shop-cat');
    if (el) el.src = `assets/cha/page/blackcat/cat_${k}_q85.webp`;
}
function blackCatClick() {
    if (blackCatPlaying || Date.now() < blackCatCooldownUntil) return;
    blackCatPlaying = true;
    blackCatCooldownUntil = Date.now() + 10000;
    playSfx(SFX.angryCat);
    const seq = [6, 4, 6];
    let i = 0;
    const step = () => {
        if (i >= seq.length) { setBlackCat(3); blackCatPlaying = false; return; }
        setBlackCat(seq[i++]);
        setTimeout(step, 600); // slow: 600 ms per frame
    };
    step();
}

// Once every minute, at a random moment within that minute, while the main page is showing
function scheduleSmithSwing() {
    setTimeout(() => {
        const town = document.getElementById('view-town');
        // Not while another page sits on top of the main page (create character, sign-in)
        const covered = ['view-name-select', 'view-signin'].some(id => { const v = document.getElementById(id); return v && !v.classList.contains('hidden'); });
        if (town && !town.classList.contains('hidden') && !covered) playSmithSwing();
    }, Math.random() * 60000);
    setTimeout(scheduleSmithSwing, 60000);
}
scheduleSmithSwing();

// Cart man on the main page: walks in from the left edge, across above the characters and behind the foreground, and off the right edge. Once every minute while the main page is showing.
const CART_FRAME_MS = 110, CART_WALK_MS = 14000, CART_FRAMES = 6;
function scheduleCartMan(ms) { setTimeout(walkCartMan, ms); }
// Clicking the cart man shows a tired emoji. Only once per walk (one loop across the screen).
let cartEmoteShown = false;
let cartWalkAnim = null; // the cart's walk animation, so the emote can move with it
const CART_EMOTE_MS = 1800;
function cartEmoteClick() {
    const el = document.getElementById('town-cartman');
    if (!el || cartEmoteShown || townWalker !== 'cart' || !cartWalkAnim) return;
    cartEmoteShown = true;
    // Same speed as the cart (2300px over the walk), so the emote rides along while it rises and fades
    const drift = 2300 / CART_WALK_MS * CART_EMOTE_MS;
    const parent = el.parentElement;
    const pr = parent.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const scale = pr.width / (parseFloat(parent.dataset.w) || 1920); // the stage is scaled to the screen
    const s = document.createElement('div');
    s.className = 'cart-emote';
    s.textContent = '😫';
    s.style.left = ((er.left + er.width / 2 - pr.left) / scale) + 'px';
    s.style.top = ((er.top - pr.top) / scale) + 'px';
    parent.appendChild(s);
    s.animate([
        { transform: 'translate(0px, 0px)', opacity: 0 },
        { transform: `translate(${drift * 0.15}px, -12px)`, opacity: 1, offset: 0.15 },
        { transform: `translate(${drift}px, -90px)`, opacity: 0 }
    ], { duration: CART_EMOTE_MS, easing: 'linear', fill: 'forwards' });
    setTimeout(() => s.remove(), CART_EMOTE_MS);
}
function walkCartMan() {
    const el = document.getElementById('town-cartman');
    const town = document.getElementById('view-town');
    if (!el || !town || town.classList.contains('hidden')) { scheduleCartMan(3000); return; }
    if (townWalker) { scheduleCartMan(2000); return; } // the cat is on screen: wait our turn
    townWalker = 'cart';
    el.style.display = 'block';
    cartEmoteShown = false; // a new loop: one emote again
    el.style.pointerEvents = 'auto';
    el.style.cursor = 'pointer';
    el.onclick = cartEmoteClick;
    let i = 0;
    const timer = setInterval(() => {
        i = (i + 1) % CART_FRAMES;
        el.src = `assets/page01/cart/c${i + 1}_q85.webp`;
    }, CART_FRAME_MS);
    // The shadow runs the same walk as the cart, so it stays under its wheels
    const shadow = document.getElementById('town-cart-shadow');
    if (shadow) { shadow.style.display = 'block'; shadow.animate([{ transform: 'translateX(0px)' }, { transform: 'translateX(2300px)' }], { duration: CART_WALK_MS, easing: 'linear' }); }
    const walk = el.animate([{ transform: 'translateX(0px)' }, { transform: 'translateX(2300px)' }], { duration: CART_WALK_MS, easing: 'linear' });
    cartWalkAnim = walk;
    walk.onfinish = () => {
        cartWalkAnim = null;
        clearInterval(timer);
        el.style.display = 'none';
        el.style.pointerEvents = 'none';
        el.style.cursor = '';
        el.onclick = null;
        if (shadow) shadow.style.display = 'none';
        el.src = 'assets/page01/cart/c1_q85.webp';
        townWalker = null;
        scheduleCartMan(15000 + Math.random() * 10000); // next walk after 15 to 25 seconds (was every 60)
    };
}
scheduleCartMan(5000 + Math.random() * 40000); // first walk at a random time

// Orange cat: same route and layering as the cart, on its own once-a-minute schedule.
// Only one of them walks at a time (townWalker), so the cat and the cart never appear together.
let townWalker = null;
const CAT_FRAME_MS = 220, CAT_WALK_MS = 24000, CAT_FRAMES = 6; // slower frame rate and slower walk than the cart's
function scheduleCatWalk(ms) { setTimeout(walkCat, ms); }
function walkCat() {
    const el = document.getElementById('town-cat');
    const town = document.getElementById('view-town');
    if (!el || !town || town.classList.contains('hidden')) { scheduleCatWalk(3000); return; }
    if (townWalker) { scheduleCatWalk(2000); return; } // the cart is on screen: wait our turn
    townWalker = 'cat';
    el.style.display = 'block';
    catWalkFrame = 0;
    catFrameTimer = setInterval(() => {
        catWalkFrame = (catWalkFrame + 1) % CAT_FRAMES;
        el.src = `assets/page01/cat/c${catWalkFrame + 1}_q85.webp`;
    }, CAT_FRAME_MS);
    // The shadow runs the same walk as the cat, so it stays under its feet
    const shadow = document.getElementById('town-cat-shadow');
    catShadowAnim = null;
    if (shadow) { shadow.style.display = 'block'; catShadowAnim = shadow.animate([{ transform: 'translateX(0px)' }, { transform: 'translateX(2300px)' }], { duration: CAT_WALK_MS, easing: 'linear' }); }
    catWalkAnim = el.animate([{ transform: 'translateX(0px)' }, { transform: 'translateX(2300px)' }], { duration: CAT_WALK_MS, easing: 'linear' });
    catWalkAnim.onfinish = () => {
        clearInterval(catFrameTimer);
        el.style.display = 'none';
        if (shadow) shadow.style.display = 'none';
        el.src = 'assets/page01/cat/c1_q85.webp';
        catWalkAnim = null;
        townWalker = null;
        scheduleCatWalk(15000 + Math.random() * 10000); // next walk after 15 to 25 seconds
    };
}
// Click the cat: it stops and sits for a moment, licks, sits again, then goes on walking.
// The walk is paused (not restarted), so it carries on from the same spot.
const CAT_LICK_IDLE_MS = 500, CAT_LICK_REST_MS = 1000, CAT_LICK_FRAME_MS = 350;
const CAT_LICK_SEQ = [2, 3, 4, 3, 4]; // after the sitting idle frame (1)
const CAT_LICK_W = 134, CAT_LICK_H = 120, CAT_FEET_Y = 915;
let catWalkAnim = null, catShadowAnim = null, catFrameTimer = null, catWalkFrame = 0, catLicking = false;
function catClick() {
    if (catLicking || townWalker !== 'cat' || !catWalkAnim) return;
    catLicking = true;
    playSfx(SFX.meow);
    catWalkAnim.pause();
    if (catShadowAnim) catShadowAnim.pause();
    clearInterval(catFrameTimer);
    const walkEl = document.getElementById('town-cat');
    const lick = document.getElementById('town-cat-lick');
    if (!lick) { catResume(); return; }
    // where the cat is now, in design px: its centre starts at -103.5 and moves 2300 px across the walk
    const cx = -103.5 + 2300 * (catWalkAnim.currentTime / CAT_WALK_MS);
    lick.style.left = (cx - CAT_LICK_W / 2) + 'px';
    lick.style.top = (CAT_FEET_Y - CAT_LICK_H) + 'px';
    walkEl.style.display = 'none';
    lick.style.display = 'block';
    const show = n => { lick.src = `assets/page01/cat/lick${n}_q85.webp`; };
    show(1); // sitting idle
    setTimeout(() => {
        let step = 0;
        show(CAT_LICK_SEQ[step++]);
        const timer = setInterval(() => {
            if (step >= CAT_LICK_SEQ.length) {
                clearInterval(timer);
                show(1); // sits still for a moment after the lick
                setTimeout(catResume, CAT_LICK_REST_MS);
                return;
            }
            show(CAT_LICK_SEQ[step++]);
        }, CAT_LICK_FRAME_MS);
    }, CAT_LICK_IDLE_MS);
}
function catResume() {
    const walkEl = document.getElementById('town-cat');
    const lick = document.getElementById('town-cat-lick');
    if (lick) lick.style.display = 'none';
    if (walkEl) walkEl.style.display = 'block';
    catLicking = false;
    if (catWalkAnim) catWalkAnim.play();
    if (catShadowAnim) catShadowAnim.play();
    catFrameTimer = setInterval(() => {
        catWalkFrame = (catWalkFrame + 1) % CAT_FRAMES;
        if (walkEl) walkEl.src = `assets/page01/cat/c${catWalkFrame + 1}_q85.webp`;
    }, CAT_FRAME_MS);
}
scheduleCatWalk(1500); // first walk right after the main page shows (the cat waits until then)


// ---- Tent pets: the player picks up to 3 owned pets; they walk the tent floor with the same walk and lick as the tent cat ----
const TENT_PETS_MAX = 3;
const tentPetWalkers = new Map(); // token -> walker
const TENT_PET_IDLE = { min: 0.8, max: 3 }; // seconds a pet stands still between walks
let tentPetLoopOn = false, tentPetLastT = null;
// Pet data lives on the pet item itself: petName, petBio (optional), friendship (points). Art and game stats still use item.name.
const PET_DEFAULT_BIO = 'A stray orange cat who wandered into camp one night. Ragged and wary at first, but loyal once fed.';
const PET_FRIEND_STEPS = [0, 5, 15, 30, 50, 80, 120, 170, 230, 300]; // friendship points needed for each level
const PET_FRIEND_TITLES = ['Stranger', 'Acquaintance', 'Friend', 'Good Friend', 'Close Friend', 'Best Friend', 'Companion', 'Loyal Companion', 'Soulbound', 'Legend'];
function petName(it) { return (it && it.petName) || (it && it.name) || 'Pet'; }
function petBio(it) { return (it && it.petBio) || PET_DEFAULT_BIO; }
function petFriendship(it) { return (it && it.friendship) || 0; }
function addPetFriendship(it, n) { if (it) it.friendship = petFriendship(it) + n; }
function petFriendText(it) {
    const pts = petFriendship(it);
    let lv = 0;
    PET_FRIEND_STEPS.forEach((s, i) => { if (pts >= s) lv = i; });
    return { lv, title: PET_FRIEND_TITLES[lv], pts, max: lv === PET_FRIEND_STEPS.length - 1, cur: PET_FRIEND_STEPS[lv], next: PET_FRIEND_STEPS[lv + 1] };
}
// 'eq' = equipped pet, otherwise the inventory index
function tentPetItem(tok) {
    if (tok === 'eq' || tok === undefined) return (player.equipped && player.equipped.pet) || null;
    return (player.inventory || [])[Number(tok)] || null;
}

// Owned pets: the equipped pet (token 'eq') and the pets in the inventory (token = inventory index)
function tentPetChoices() {
    const list = [];
    const eq = player.equipped && player.equipped.pet;
    if (eq) list.push({ token: 'eq', item: eq, name: petName(eq) });
    (player.inventory || []).forEach((it, i) => { if (it && it.slot === 'pet') list.push({ token: i, item: it, name: petName(it) }); });
    return list;
}
function tentPetSelection() {
    const valid = new Set(tentPetChoices().map(c => String(c.token)));
    player.tentPets = (player.tentPets || []).filter(t => valid.has(String(t))).slice(0, TENT_PETS_MAX);
    return player.tentPets;
}
function openTentPetPicker() {
    let box = document.getElementById('tent-pet-picker');
    if (!box) {
        box = document.createElement('div');
        box.id = 'tent-pet-picker';
        box.style.cssText = 'position:fixed; inset:0; z-index:300; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center;';
        document.body.appendChild(box);
    }
    renderTentPetPicker();
}
function renderTentPetPicker() {
    const box = document.getElementById('tent-pet-picker');
    if (!box) return;
    const choices = tentPetChoices();
    const sel = tentPetSelection().map(String);
    const rows = choices.length ? choices.map(c => {
        const on = sel.includes(String(c.token));
        const tok = typeof c.token === 'string' ? `'${c.token}'` : c.token;
        return `<button class="tpp-row${on ? ' on' : ''}" onclick="toggleTentPet(${tok})">`
            + `<img src="${petIconSrc(c.item)}" alt="">`
            + `<span class="tpp-name">${c.name}${c.token === 'eq' ? ' (equipped)' : ''}</span><span class="tpp-state">${on ? 'Walking' : 'Select'}</span></button>`;
    }).join('') : `<p class="tpp-empty">You have no pets yet. Buy one in the shop.</p>`;
    box.innerHTML = `<div class="tpp-box">`
        + `<div class="tpp-head"><h3 class="tpp-title">Pets on the tent floor</h3><span class="tpp-count">${sel.length} / ${TENT_PETS_MAX}</span></div>`
        + `<div class="tpp-rows">${rows}</div>`
        + `<div class="tpp-foot"><button class="tpp-done" onclick="closeTentPetPicker()">Done</button></div></div>`;
}
function toggleTentPet(token) {
    const sel = tentPetSelection().slice();
    const idx = sel.map(String).indexOf(String(token));
    if (idx >= 0) sel.splice(idx, 1);
    else if (sel.length >= TENT_PETS_MAX) { showFloatNotice(`You can choose up to ${TENT_PETS_MAX} pets.`); return; }
    else sel.push(token);
    player.tentPets = sel;
    // Upload right away, so friends who visit see the walk change (cloudFlush skips while visiting a friend's tent)
    saveGame();
    if (typeof cloudFlush === 'function') cloudFlush();
    renderTentPetPicker();
    syncTentPets();
}
function closeTentPetPicker() {
    const box = document.getElementById('tent-pet-picker');
    if (box) box.remove();
    syncTentPets();
    if (typeof saveGame === 'function') saveGame();
}

// Keep one walking pet on the floor for each chosen pet (up to 3). Walkers are keyed by the pet's token.
function syncTentPets() {
    const stage = document.querySelector('#character-stage .ts-inner');
    if (!stage || !player) return;
    const sel = tentPetSelection().map(String);
    [...tentPetWalkers.keys()].forEach(tok => { if (!sel.includes(tok)) removeTentPetWalker(tok); });
    sel.forEach(tok => { if (!tentPetWalkers.has(tok)) createTentPetWalker(tok, stage); });
    tentPetWalkers.forEach((w, tok) => { w.label.textContent = petName(tentPetItem(tok)); });
}
// A random spot on the green floor, at least 160px away from 'from' when possible
function randomTentFloorPoint(from) {
    let p = null;
    for (let t = 0; t < 12; t++) {
        p = { x: TENT_FLOOR.x0 + Math.random() * (TENT_FLOOR.x1 - TENT_FLOOR.x0), y: TENT_FLOOR.y0 + Math.random() * (TENT_FLOOR.y1 - TENT_FLOOR.y0) };
        if (!from || Math.hypot(p.x - from.x, p.y - from.y) >= 160) break;
    }
    return p;
}
function tentPetIdleTime() {
    return TENT_PET_IDLE.min + Math.random() * (TENT_PET_IDLE.max - TENT_PET_IDLE.min);
}
function createTentPetWalker(tok, stage) {
    const shadow = document.createElement('img');
    shadow.className = 'tent-pet-shadow';
    shadow.alt = ''; shadow.setAttribute('aria-hidden', 'true');
    shadow.src = 'assets/cha/shadowclean_q85.webp';
    shadow.style.cssText = `position:absolute; left:0; top:0; width:${TENT_CAT.shadowW}px; height:${TENT_CAT.shadowH}px; z-index:3;`;
    const cat = document.createElement('img');
    cat.className = 'tent-pet';
    cat.alt = ''; cat.setAttribute('aria-hidden', 'true');
    cat.src = 'assets/page01/cat/c1_q85.webp';
    const lick = document.createElement('img');
    lick.className = 'tent-pet-lick';
    lick.alt = ''; lick.setAttribute('aria-hidden', 'true');
    lick.src = 'assets/page01/cat/lick1_q85.webp';
    const label = document.createElement('div');
    label.className = 'tent-pet-name';
    stage.append(shadow, cat, lick, label);
    const start = randomTentFloorPoint(null);
    const w = {
        token: tok, cat, shadow, lick, label,
        art: isMidnightPet(tentPetItem(tok)) ? MIDNIGHT_ART : null,
        x: start.x, y: start.y, flip: 1,        // feet position in design px
        state: 'idle', target: null, idleLeft: tentPetIdleTime(),
        frame: 0, frameT: 0
    };
    cat.addEventListener('click', () => tentPetLick(w));
    tentPetWalkers.set(tok, w);
    attachTentLight(cat);
    attachTentLight(lick);
    placeTentPet(w);
    ensureTentPetLoop();
}
function removeTentPetWalker(tok) {
    const w = tentPetWalkers.get(tok);
    if (!w) return;
    detachTentLight(w.cat); detachTentLight(w.lick);
    w.cat.remove(); w.shadow.remove(); w.lick.remove(); w.label.remove();
    tentPetWalkers.delete(tok);
}
// One step of wandering: stand for a while, pick a random spot on the floor, walk there, repeat
function tentPetStep(w, dt) {
    // Both lights off: the pets stop and stand on the base pose (no walking) until a light comes back on
    if (!charLightState.left && !charLightState.right && isCharClear()) {
        if (w.state !== 'idle') { w.state = 'idle'; w.idleLeft = tentPetIdleTime(); }
        w.frame = 0; w.frameT = 0;
        return;
    }
    if (w.state === 'idle') {
        w.frame = 0; w.frameT = 0;
        w.idleLeft -= dt;
        if (w.idleLeft <= 0) { w.target = randomTentFloorPoint({ x: w.x, y: w.y }); w.state = 'walk'; }
        return;
    }
    const dx = w.target.x - w.x, dy = w.target.y - w.y, d = Math.hypot(dx, dy), step = TENT_CAT.speed * dt;
    if (d <= step) {
        w.x = w.target.x; w.y = w.target.y;
        w.state = 'idle'; w.idleLeft = tentPetIdleTime();
        return;
    }
    w.x += dx / d * step; w.y += dy / d * step;
    if (Math.abs(dx) > 0.5) w.flip = dx < 0 ? -1 : 1;
    w.frameT += dt * 1000;
    const fN = w.art ? w.art.walkFrames : TENT_CAT.frames, fMs = w.art ? w.art.walkFrameMs : TENT_CAT.frameMs;
    if (w.frameT >= fMs) { w.frameT = 0; w.frame = (w.frame + 1) % fN; }
}
// Position the sprites from the walker's feet point (design px)
function placeTentPet(w) {
    if (!(w.art && w.state === 'lick')) { // during a Midnight click the click frames stay on screen
        const src = w.art ? w.art.walk(w.frame + 1) : `assets/page01/cat/c${w.frame + 1}_q85.webp`;
        if (w.cat.dataset.frame !== src) { w.cat.src = src; w.cat.dataset.frame = src; }
    }
    const cw = (w.art && w.state === 'lick') ? 165 : TENT_CAT.w; // the angry click art is narrower
    // Midnight: the base pose and the angry click face the other way (walking keeps its direction)
    const faceFlip = (w.art && (w.state === 'lick' || w.state === 'idle')) ? -w.flip : w.flip;
    w.cat.style.transform = `translate(${w.x - cw / 2}px, ${w.y - TENT_CAT.feetDy}px) scaleX(${faceFlip})`;
    w.shadow.style.transform = `translate(${w.x - TENT_CAT.shadowW / 2}px, ${w.y - TENT_CAT.shadowH / 2}px)`;
    if (w.state === 'lick') w.lick.style.transform = `translate(${w.x - 67}px, ${w.y - 120}px)`;
    w.label.style.left = w.x + 'px';
    w.label.style.top = (w.y - TENT_CAT.feetDy - 6) + 'px';
}
function tentPetLoop(now) {
    if (!tentPetWalkers.size) { tentPetLoopOn = false; tentPetLastT = null; return; }
    const dt = tentPetLastT == null ? 0 : Math.min(0.1, (now - tentPetLastT) / 1000);
    tentPetLastT = now;
    tentPetWalkers.forEach(w => { if (w.state !== 'lick') tentPetStep(w, dt); placeTentPet(w); });
    // Layer order: the pet whose feet are lower on the floor (closer to the viewer) is drawn in front.
    // A pet's cat and lick sprite share a rank; shadows stay under all pets (z 3).
    [...tentPetWalkers.values()].sort((a, b) => a.y - b.y).forEach((w, rank) => {
        w.cat.style.zIndex = String(7 + rank * 2);
        w.lick.style.zIndex = String(8 + rank * 2);
        w.label.style.zIndex = '30';
    });
    requestAnimationFrame(tentPetLoop);
}
function ensureTentPetLoop() {
    if (tentPetLoopOn) return;
    tentPetLoopOn = true;
    tentPetLastT = null;
    requestAnimationFrame(tentPetLoop);
}
// Click a walking pet: it stops, sits, licks, sits again, then wanders on. Each lick adds friendship.
function tentPetLick(w) {
    if (w.state === 'lick') return;
    w.state = 'lick';
    if (w.art) {
        if (petDailyPlay(tentPetItem(w.token))) {
            spawnPetHeart(document.querySelector('#character-stage .ts-inner'), w.x, w.y - TENT_CAT.feetDy - 30);
        }
        const findPet = tentPetItem(w.token);
        if (typeof petDailyFind === 'function') setTimeout(() => petDailyFind(findPet), 1600);
        w.cat.style.width = '165px'; w.cat.style.height = '115px'; // angry click art: 15% smaller than the walk size
        midnightClickPlay(n => { w.cat.src = MIDNIGHT_ART.click(n); w.cat.dataset.frame = ''; }, () => {
            w.cat.style.width = ''; w.cat.style.height = ''; w.cat.dataset.frame = '';
            w.state = 'idle'; w.idleLeft = tentPetIdleTime();
        });
        return;
    }
    playSfx(SFX.meow);
    w.cat.style.display = 'none';
    w.lick.style.display = 'block';
    if (petDailyPlay(tentPetItem(w.token))) {
        spawnPetHeart(document.querySelector('#character-stage .ts-inner'), w.x, w.y - TENT_CAT.feetDy - 30);
    }
    const findPet = tentPetItem(w.token); // first pet of the day: what it found today (js/pet-finds.js)
    if (typeof petDailyFind === 'function') setTimeout(() => petDailyFind(findPet), 1600);
    const show = n => { w.lick.src = `assets/page01/cat/lick${n}_q85.webp`; };
    show(1);
    setTimeout(() => {
        let step = 0;
        show(CAT_LICK_SEQ[step++]);
        const timer = setInterval(() => {
            if (step >= CAT_LICK_SEQ.length) {
                clearInterval(timer);
                show(1);
                setTimeout(() => {
                    w.lick.style.display = 'none';
                    w.cat.style.display = '';
                    w.state = 'idle'; w.idleLeft = tentPetIdleTime();
                }, CAT_LICK_REST_MS);
                return;
            }
            show(CAT_LICK_SEQ[step++]);
        }, CAT_LICK_FRAME_MS);
    }, CAT_LICK_IDLE_MS);
}

// ---- Top bar: show/hide names, show/hide UI ----
function toggleTentPetNames() {
    const view = document.getElementById('view-character');
    if (!view) return;
    view.classList.toggle('pet-names-on');
    updateTentTopLabels();
}
function toggleTentUi() {
    const view = document.getElementById('view-character');
    if (!view) return;
    view.classList.toggle('ui-off');
    if (view.classList.contains('ui-off')) { closePetPanel(); closeTentMenu(); }
    updateTentTopLabels();
}
// Tent menu (bottom right): shows or hides the column of Guest Book, Home, Puzzle and Pets above the menu button
function toggleTentMenu() {
    document.getElementById('tent-menu-list')?.classList.toggle('open');
}
function closeTentMenu() {
    document.getElementById('tent-menu-list')?.classList.remove('open');
}
function updateTentTopLabels() {
    const view = document.getElementById('view-character');
    if (!view) return;
}

// ---- Pet management panel (right side of the cleared tent): pet list, then pet detail ----
let petPanelView = null; // null = list; otherwise the token of the pet shown in detail
function petEsc(s) {
    const f = typeof escapeHtml === 'function' ? escapeHtml : (x => x);
    return f(String(s));
}
function openPetPanel() {
    if (typeof trackFeature === 'function' && !document.getElementById('pet-panel')) trackFeature('pets');
    if (document.getElementById('pet-panel')) { closePetPanel(); return; } // pressing Pets again closes it
    {
        const box = document.createElement('div');
        box.id = 'pet-panel';
        box.setAttribute('data-drag-panel', '');
        document.body.appendChild(box);
    }
    petPanelView = null; petEditField = null;
    fitPetPanel();
    renderPetPanel();
}
function closePetPanel() {
    const box = document.getElementById('pet-panel');
    if (box) box.remove();
    petPanelView = null; petEditField = null;
}
// The panel is laid out at the 1920x1080 design size and scaled with the window, like the rest of the game
function fitPetPanel() {
    const box = document.getElementById('pet-panel');
    if (!box) return;
    const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1;
    box.style.setProperty('--ps', s);
    // Anchor the panel to the top-right of the game stage (the stage is letterboxed when the window is not 16:9),
    // so it stays on the game page instead of the black border around it
    const st = document.querySelector('#view-character .town-stage') || document.querySelector('.town-stage');
    if (st && st.getBoundingClientRect().width > 0) {
        const r = st.getBoundingClientRect();
        box.style.top = (r.top + 96 * s) + 'px';
        box.style.right = (window.innerWidth - r.right + 24 * s) + 'px';
    } else {
        box.style.top = '96px';
        box.style.right = '24px';
    }
}
window.addEventListener('resize', () => { fitPetPanel(); setTimeout(fitPetPanel, 0); }); // again after the stage has been refitted
// Pressing outside the panel closes it (the Pets button and the pets on the floor keep their own clicks)
document.addEventListener('pointerdown', (e) => {
    const box = document.getElementById('pet-panel');
    if (!box || !e.target || !e.target.closest) return;
    if (e.target.closest('#pet-panel, #tent-pets-btn, #tent-pet-picker')) return;
    closePetPanel();
}, true);
// Friendship hearts: one heart per friendship level
function petHearts(f) {
    return '\u2764\uFE0F'.repeat(Math.max(1, f.lv + 1));
}
function openPetDetail(tok) { petPanelView = String(tok); petEditField = null; renderPetPanel(); }
function petPanelBack() { petPanelView = null; petEditField = null; renderPetPanel(); }
// Name and bio are read-only until Edit is pressed; Submit saves them
let petEditField = null; // 'name' | 'bio' while that field is being edited
const PET_NAME_MAX = 16, PET_BIO_MAX = 160;
function renderPetPanel() {
    const box = document.getElementById('pet-panel');
    if (!box) return;
    const choices = tentPetChoices();
    const sel = tentPetSelection().map(String);
    if (petPanelView === null) {
        const rows = choices.length ? choices.map(c => {
            const f = petFriendText(c.item), on = sel.includes(String(c.token));
            return `<button class="pet-row" onclick="openPetDetail('${c.token}')">`
                + `<img src="${petIconSrc(c.item)}" alt="">`
                + `<span class="pet-row-main"><span class="pet-row-name">${petEsc(c.name)}<span class="pet-hearts">${petHearts(f)}</span></span><small>Lv ${f.lv + 1} · ${petEsc(f.title)}</small></span>`
                + (on ? `<span class="pet-tag">Walking</span>` : '') + `</button>`;
        }).join('') : `<p class="pet-empty">You have no pets yet. Buy one in the shop.</p>`;
        const namesOn = !!document.getElementById('view-character')?.classList.contains('pet-names-on');
        box.innerHTML = `<div class="pet-head"><h3>Pets</h3><button class="pet-x" onclick="closePetPanel()">×</button></div>`
            + `<div class="pet-list">${rows}</div>`
            + `<button class="pet-walk" onclick="toggleTentPetNames(); renderPetPanel();">${namesOn ? 'Hide names' : 'Show names'}</button>`;
        return;
    }
    const c = choices.find(x => String(x.token) === petPanelView);
    if (!c) { petPanelView = null; renderPetPanel(); return; }
    const f = petFriendText(c.item);
    const pct = f.max ? 100 : Math.round((f.pts - f.cur) / (f.next - f.cur) * 100);
    const progress = f.max ? 'Max level' : `${f.pts - f.cur} / ${f.next - f.cur} to next level`;
    const walking = sel.includes(String(c.token));
    const tok = c.token === 'eq' ? "'eq'" : c.token;
    const nameVal = petName(c.item), bioVal = petBio(c.item);
    const nameEdit = petEditField === 'name', bioEdit = petEditField === 'bio';
    const fieldHead = (key, label, editing) => `<div class="pet-field-head"><label>${label}</label>`
        + (editing ? '' : `<button class="pet-edit" onclick="petStartEdit('${key}')">Edit</button>`)
        + (editing ? `<button class="pet-submit" onclick="petSubmit(${tok}, '${key}')">Submit</button>` : '')
        + `</div>`;
    box.innerHTML = `<div class="pet-head"><button class="pet-back" onclick="petPanelBack()">‹ Pets</button><button class="pet-x" onclick="closePetPanel()">×</button></div>`
        + `<div class="pet-portrait"><img src="${petIconSrc(tentPetItem(String(tok)))}" alt=""></div>`
        + fieldHead('name', 'Name', nameEdit)
        + `<input id="pet-name-input" maxlength="${PET_NAME_MAX}" value="${petEsc(nameVal)}"${nameEdit ? '' : ' readonly'} oninput="petCount('pet-name-input', 'pet-name-count')">`
        + `<div class="pet-count"><span id="pet-name-count">${nameVal.length}</span> / ${PET_NAME_MAX}</div>`
        + fieldHead('bio', 'Bio', bioEdit)
        + `<textarea id="pet-bio-input" maxlength="${PET_BIO_MAX}" rows="4"${bioEdit ? '' : ' readonly'} oninput="petCount('pet-bio-input', 'pet-bio-count')">${petEsc(bioVal)}</textarea>`
        + `<div class="pet-count"><span id="pet-bio-count">${bioVal.length}</span> / ${PET_BIO_MAX}</div>`
        + `<div class="pet-field-head"><label>Friendship</label><span class="pet-hearts">${petHearts(f)}</span></div>`
        + `<div class="pet-friend"><b>Lv ${f.lv + 1} · ${petEsc(f.title)}</b><span>${progress}</span></div>`
        + `<div class="pet-bar"><i style="width:${pct}%"></i></div>`
        + `<button class="pet-walk" onclick="togglePetWalk(${tok})">${walking ? 'Stop walking on floor' : 'Walk on tent floor'}</button>`;
}
function petStartEdit(key) {
    if (friendTentVisiting()) return; // read-only on a friend's tent
    petEditField = key;
    renderPetPanel();
    const el = document.getElementById(key === 'name' ? 'pet-name-input' : 'pet-bio-input');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
}
function petSubmit(tok, key) {
    const el = document.getElementById(key === 'name' ? 'pet-name-input' : 'pet-bio-input');
    const value = el ? el.value : '';
    petEditField = null;
    if (key === 'name') petSetName(tok, value); else petSetBio(tok, value);
}
function petCount(inputId, countId) {
    const el = document.getElementById(inputId), out = document.getElementById(countId);
    if (el && out) out.textContent = el.value.length;
}
function petSetName(tok, value) {
    if (friendTentVisiting()) return;
    const it = tentPetItem(String(tok));
    if (!it) return;
    const v = String(value || '').trim().slice(0, PET_NAME_MAX);
    if (v && v !== it.name) it.petName = v; else delete it.petName;
    if (typeof saveGame === 'function') saveGame();
    renderPetPanel();
    syncTentPets();
}
function petSetBio(tok, value) {
    if (friendTentVisiting()) return;
    const it = tentPetItem(String(tok));
    if (!it) return;
    const v = String(value || '').trim().slice(0, PET_BIO_MAX);
    if (v) it.petBio = v; else delete it.petBio;
    if (typeof saveGame === 'function') saveGame();
    renderPetPanel();
}
function togglePetWalk(tok) {
    if (friendTentVisiting()) return; // the friend's tent layout is theirs to change
    const key = String(tok === 'eq' ? 'eq' : Number(tok));
    const wasOn = tentPetSelection().map(String).includes(key);
    toggleTentPet(tok === 'eq' ? 'eq' : Number(tok));
    // Deploy sound: only when the pet is newly sent to walk (not when it is stopped, or when the 3-pet limit blocks it)
    if (!wasOn && tentPetSelection().map(String).includes(key)) playSfx(SFX.move);
    renderPetPanel();
}
setInterval(() => { if (!document.hidden) syncTentPets(); }, 1000);

// Detail windows (item, shop, quest, skill, mail, events) can be dragged by their background.
// Buttons and inputs keep their clicks; the stage scale is divided out so the panel follows the pointer exactly.
(function () {
    let drag = null;
    const SKIP = 'button, a, input, select, textarea, label, [contenteditable]';
    document.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.target || !e.target.closest) return;
        const panel = e.target.closest('[data-drag-panel]');
        if (!panel || e.target.closest(SKIP)) return;
        const rect = panel.getBoundingClientRect();
        const scale = (panel.offsetWidth ? rect.width / panel.offsetWidth : 1) || 1;
        drag = { el: panel, sx: e.clientX, sy: e.clientY, left: panel.offsetLeft, top: panel.offsetTop, scale };
        panel.style.userSelect = 'none';
    }, true);
    document.addEventListener('pointermove', (e) => {
        if (!drag) return;
        drag.el.style.left = Math.round(drag.left + (e.clientX - drag.sx) / drag.scale) + 'px';
        drag.el.style.top = Math.round(drag.top + (e.clientY - drag.sy) / drag.scale) + 'px';
    });
    const end = () => { if (drag) drag.el.style.userSelect = ''; drag = null; };
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
})();

// Popups close when a press lands outside every open popup (their own close buttons still work).
// A press on a popup's card, or on another open popup, keeps it open; the Pets button keeps its own toggle.
(function () {
    const visible = (id) => { const el = document.getElementById(id); return !!el && el.style.display !== 'none' && !!el.innerHTML; };
    const POPUPS = [
        // The combat rune pick cannot be closed by an outside press: a rune must be chosen
        { open: () => { const m = document.getElementById('game-modal'); return !!m && !m.classList.contains('hidden') && !document.getElementById('rune-pick-root'); },
          el: () => document.querySelector('#game-modal > div'), close: () => closeModal() },
        { open: () => visible('inv-detail-panel'), el: () => document.getElementById('inv-detail-panel'), close: () => closeInvDetail() },
        { open: () => visible('shop-detail-panel'), el: () => document.getElementById('shop-detail-panel'), close: () => closeShopDetail() },
        { open: () => { const el = document.getElementById('beginner-detail'); return !!el && el.style.display !== 'none'; },
          el: () => document.getElementById('beginner-detail'), close: () => closeBeginnerDetail() },
        { open: () => visible('result-item-detail'), el: () => document.getElementById('result-item-detail'), close: () => closeResultItemDetail() },
        { open: () => !!document.getElementById('avatar-lock-panel')?.classList.contains('open'), el: () => document.getElementById('avatar-lock-panel'), close: () => closeAvatarLockInfo() },
        { open: () => !!document.getElementById('pet-panel'), el: () => document.getElementById('pet-panel'), close: () => closePetPanel() },
        { open: () => !!document.getElementById('tent-pet-picker'), el: () => document.getElementById('tent-pet-picker')?.firstElementChild, close: () => closeTentPetPicker() }
    ];
    document.addEventListener('pointerdown', (e) => {
        const tgt = e.target;
        if (!tgt || !tgt.closest || tgt.closest('#tent-pets-btn')) return;
        const openNow = POPUPS.filter(p => p.open());
        if (!openNow.length) return;
        // Inside any open popup (its card or its contents) keeps everything open
        if (openNow.some(p => { const el = p.el(); return el && el.contains(tgt); })) return;
        openNow.forEach(p => p.close());
    }, true);
})();

// Button sounds removed: buttons play no sound.

// ----- Tent slide puzzle: Puzzle button -> pet list -> that pet's puzzles -> 3x3 board -----
// Puzzles belong to a pet kind (cat = Orange Cat / Support Slime sprites). Add more kinds here.
const PUZZLES = {
    cat: [{ id: 'cat_grass', name: 'Cat on Grass', img: 'assets/tent/puzzle/cat_grass_q85.webp' }],
    midnight: [{ id: 'midnight_grass', name: 'Midnight on Grass', img: 'assets/tent/puzzle/midnight_grass_q85.webp' }]
};
function puzzleKeyOf(petName) {
    if (petName === 'Midnight Stray Cat') return 'midnight';
    const src = (PET_SPRITES[petName] || {}).src || '';
    return src.includes('/ocat/') ? 'cat' : null;
}
let puzzlePetKey = null;   // null = pet list; otherwise the pet kind whose puzzles are listed
let puzzlePetName = '';
let puzzlePetItem = null;  // the pet item that is being played with (friendship is added to it)
const PZ_N = 4;            // board is 4 x 4
function openPuzzlePanel() {
    if (typeof trackFeature === 'function') trackFeature('puzzle');
    if (document.getElementById('puzzle-panel')) { closePuzzlePanel(); return; } // pressing Puzzle again closes it
    const box = document.createElement('div');
    box.id = 'puzzle-panel';
    box.setAttribute('data-drag-panel', '');
    box.style.left = (window.innerWidth / 2) + 'px';
    box.style.top = (window.innerHeight / 2) + 'px';
    document.body.appendChild(box);
    box.style.setProperty('--ps', Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1);
    puzzlePetKey = null;
    renderPuzzlePanel();
}
function closePuzzlePanel() {
    closePuzzleGame();
    const box = document.getElementById('puzzle-panel');
    if (box) box.remove();
    puzzlePetKey = null;
}
function puzzleOpenPet(i) {
    const c = tentPetChoices()[i];
    if (!c) return;
    puzzlePetName = c.name;
    puzzlePetItem = c.item;
    puzzlePetKey = puzzleKeyOf(c.name);
    renderPuzzlePanel();
}
function renderPuzzlePanel() {
    const box = document.getElementById('puzzle-panel');
    if (!box) return;
    let body = '';
    if (puzzlePetKey === null) {
        const choices = tentPetChoices();
        const rows = choices.map((c, i) => {
            const list = PUZZLES[puzzleKeyOf(c.name)] || [];
            // A pet whose puzzle was solved today (its daily friendship reward is used) gets a check mark
            const doneToday = !!(c.item && c.item.lastPuzzleDay === petDayKey());
            const mark = doneToday ? `<b class="pz-done" style="color:#4ade80; font-size:26px; font-weight:900; white-space:nowrap;">&#10004;</b>` : '';
            return `<button class="pz-row" onclick="puzzleOpenPet(${i})"><img src="${petIconSrc(c.item)}" alt=""><span class="pz-name">${petEsc(c.name)}</span>${mark}<small>${list.length ? list.length + ' puzzle' + (list.length > 1 ? 's' : '') : 'No puzzles yet'}</small></button>`;
        }).join('');
        body = `<p class="pz-sub">Choose a pet</p><div class="pz-list">${rows || '<p class="pz-sub">You have no pets yet.</p>'}</div>`;
        box.innerHTML = `<div class="pz-head"><h3>Puzzle</h3><button class="pz-x" onclick="closePuzzlePanel()">✕</button></div>${body}`;
    } else {
        const list = PUZZLES[puzzlePetKey] || [];
        const rows = list.map((p, i) => `<button class="pz-row" onclick="openPuzzleGame(${i})"><img src="${p.img}" alt=""><span class="pz-name">${petEsc(p.name)}</span></button>`).join('');
        body = `<p class="pz-sub">${petEsc(puzzlePetName)}'s puzzles</p><div class="pz-list">${rows || '<p class="pz-sub">No puzzles for this pet yet.</p>'}</div>`;
        box.innerHTML = `<div class="pz-head"><button class="pz-back" onclick="puzzleBackToPets()">‹ Back</button><h3>Puzzle</h3><button class="pz-x" onclick="closePuzzlePanel()">✕</button></div>${body}`;
    }
}
function puzzleBackToPets() {
    puzzlePetKey = null;
    renderPuzzlePanel();
}
// Board: 3x3, tiles 1-8 and the blank (0) at the end when solved. Shuffled by random legal moves, so it is always solvable.
let puzzleGame = null;
function puzzleNeighbors(i) {
    const n = PZ_N, r = Math.floor(i / n), c = i % n, out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
}
function puzzleIsSolved(tiles) {
    return tiles.every((v, i) => v === (i + 1) % (PZ_N * PZ_N));
}
function puzzleShuffle(tiles) {
    let b = tiles.indexOf(0), last = -1;
    for (let k = 0; k < 800; k++) {
        const opts = puzzleNeighbors(b).filter(x => x !== last);
        const pick = opts[Math.floor(Math.random() * opts.length)];
        tiles[b] = tiles[pick];
        tiles[pick] = 0;
        last = b;
        b = pick;
    }
    if (puzzleIsSolved(tiles)) puzzleShuffle(tiles);
}
function openPuzzleGame(i) {
    const p = (PUZZLES[puzzlePetKey] || [])[i];
    if (!p) return;
    closePuzzleGame();
    const tiles = puzzleSolvedTiles();
    puzzleShuffle(tiles);
    puzzleGame = { puzzle: p, tiles, moves: 0, solved: false, reward: '' };
    const g = document.createElement('div');
    g.id = 'puzzle-game';
    g.setAttribute('data-drag-panel', '');
    g.style.left = (window.innerWidth / 2) + 'px';
    g.style.top = (window.innerHeight / 2) + 'px';
    document.body.appendChild(g);
    g.style.setProperty('--ps', Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1);
    renderPuzzleGame();
}
function closePuzzleGame() {
    const g = document.getElementById('puzzle-game');
    if (g) g.remove();
    closeRefZoom();
    puzzleGame = null;
}
function puzzleGameMove(i) {
    if (!puzzleGame || puzzleGame.solved) return;
    const b = puzzleGame.tiles.indexOf(0);
    if (!puzzleNeighbors(b).includes(i)) return;
    puzzleGame.tiles[b] = puzzleGame.tiles[i];
    puzzleGame.tiles[i] = 0;
    puzzleGame.moves++;
    if (puzzleIsSolved(puzzleGame.tiles)) { puzzleGame.solved = true; puzzleGame.reward = puzzleRewardPet(); updateQuestProgress('puzzle', 1); }
    renderPuzzleGame();
}
function renderPuzzleGame() {
    const g = document.getElementById('puzzle-game');
    if (!g || !puzzleGame) return;
    const { puzzle, tiles, moves, solved, reward } = puzzleGame;
    const cells = tiles.map((v, i) => {
        if (v === 0) return `<button class="pz-tile blank" aria-label="empty"></button>`;
        const col = (v - 1) % PZ_N, row = Math.floor((v - 1) / PZ_N);
        const pct = 100 / (PZ_N - 1);
        return `<button class="pz-tile" onclick="puzzleGameMove(${i})" style="background-image:url(${puzzle.img}); background-size:${PZ_N * 100}% ${PZ_N * 100}%; background-position:${col * pct}% ${row * pct}%"></button>`;
    }).join('');
    g.innerHTML = `
        <div class="pz-head"><button class="pz-back" onclick="openPuzzleGameBack()">‹ Back</button><h3>${petEsc(puzzle.name)}</h3><button class="pz-x" onclick="closePuzzleGame()">✕</button></div>
        <div class="pz-ref-row"><img class="pz-ref" src="${puzzle.img}" alt="Complete picture" title="Click to enlarge" onclick="toggleRefZoom('${puzzle.img}')"><span class="pz-stats">Moves: ${moves}</span></div>
        <div class="pz-board">${cells}</div>
        ${solved ? `<p class="pz-win">Solved in ${moves} moves!${reward ? '<br>' + reward : ''}</p>` : ''}
        <div class="pz-foot"><button class="pz-btn" onclick="restartPuzzleGame()">Shuffle again</button></div>`;
}
function restartPuzzleGame() {
    if (!puzzleGame) return;
    const tiles = puzzleSolvedTiles();
    puzzleShuffle(tiles);
    puzzleGame.tiles = tiles;
    puzzleGame.moves = 0;
    puzzleGame.solved = false;
    puzzleGame.reward = '';
    renderPuzzleGame();
}
function openPuzzleGameBack() {
    closePuzzleGame();
}

function puzzleSolvedTiles() {
    const t = [];
    for (let k = 1; k < PZ_N * PZ_N; k++) t.push(k);
    t.push(0);
    return t;
}
// Solving a puzzle gives the pet +1 friendship, once per day per pet
function puzzleRewardPet() {
    const item = puzzlePetItem;
    if (!item) return '';
    const day = petDayKey();
    if (item.lastPuzzleDay === day) return 'Already rewarded today. Come back tomorrow!';
    item.lastPuzzleDay = day;
    addPetFriendship(item, 1);
    if (typeof saveGame === 'function') saveGame();
    return `${petEsc(item.name || puzzlePetName)} +1 friendship!`;
}

// Reference picture: click to enlarge over the game, click the big picture again to minimize
function toggleRefZoom(src) {
    if (document.getElementById('puzzle-ref-zoom')) { closeRefZoom(); return; }
    const z = document.createElement('div');
    z.id = 'puzzle-ref-zoom';
    z.innerHTML = `<img src="${src}" alt="Complete picture">`;
    z.onclick = closeRefZoom;
    document.body.appendChild(z);
}
function closeRefZoom() {
    const z = document.getElementById('puzzle-ref-zoom');
    if (z) z.remove();
}


// ---- Home management (tent button): upgrade the tent and the pet house with gold and Planks ----
const PLANK_ITEM = { name: 'Plank', type: 'material', price: 20, maxStack: 99, desc: 'Lumber for upgrading your Tent and Pet House.', lore: 'Sawn timber from the forest edge. Use it to upgrade your Tent and Pet House.' };
const HOME_PLANK_COST = { tent: { 2: 30, 3: 100 }, pet: { 2: 10, 3: 30 } };
function countPlanks() { return countItemByName(PLANK_ITEM.name); }
const HOME_TENT_ART = {
    1: { off: 'assets/pages/character/tent/tent_off_q85.webp', left: 'assets/pages/character/bg_q85.webp', right: 'assets/pages/character/tent/tent_right_q85.webp', both: 'assets/pages/character/tent/tent_both_q85.webp' },
    2: { off: 'assets/pages/character/tent/v2/off_q85.webp', left: 'assets/pages/character/tent/v2/left_q85.webp', right: 'assets/pages/character/tent/v2/right_q85.webp', both: 'assets/pages/character/tent/v2/both_q85.webp' },
    3: { off: 'assets/pages/character/tent/v3/off_q85.webp', left: 'assets/pages/character/tent/v3/left_q85.webp', right: 'assets/pages/character/tent/v3/right_q85.webp', both: 'assets/pages/character/tent/v3/both_q85.webp' }
};
const HOME_TENT_COST = { 2: 20000, 3: 100000 };     // gold to reach each tent level (plus Planks, see HOME_PLANK_COST)
const HOME_PET_ART = { 1: 'assets/town/pethouse_q85.webp', 2: 'assets/town/pethouse2_q85.webp', 3: 'assets/town/pethouse3_q85.webp' };
const HOME_PET_RATIO = { 1: 271 / 300, 2: 265 / 300, 3: 261 / 300 };
const HOME_PET_COST = { 2: 10000, 3: 30000 };       // gold to reach each pet house level
function homeTentLevel() { return Math.min(3, Math.max(1, (player && player.tentLevel) || 1)); }
function homePetHouseLevel() { return Math.min(3, Math.max(1, (player && player.petHouseLevel) || 1)); }
// The level shown on screen: the player picks any level they own (defaults to the owned level)
function homeTentViewLevel() { return Math.min(homeTentLevel(), Math.max(1, (player && player.tentView) || homeTentLevel())); }
function homePetViewLevel() { return Math.min(homePetHouseLevel(), Math.max(1, (player && player.petView) || homePetHouseLevel())); }
// EXP and gold bonus (percent) from each owned level: Lv 2 = +3%, Lv 3 = +6%, for the tent and for the pet house
const HOME_BONUS_PCT = { 1: 0, 2: 3, 3: 6 };
function homeBonusPct() { return HOME_BONUS_PCT[homeTentLevel()] + HOME_BONUS_PCT[homePetHouseLevel()]; }
function homeSetView(kind, lv) {
    if (typeof player === 'undefined' || !player) return;
    if (kind === 'tent') player.tentView = lv; else player.petView = lv;
    applyHomeArt();
    renderHomePanel();
    if (typeof saveGame === 'function') saveGame();
}
// Puts the current tent and pet house art on screen (only changes an image when its file differs)
function applyHomeArt() {
    if (typeof player === 'undefined' || !player) return;
    const t = HOME_TENT_ART[homeTentViewLevel()];
    const setSrc = (id, src) => { const el = document.getElementById(id); if (el && el.getAttribute('src') !== src) el.setAttribute('src', src); };
    setSrc('tent-left', t.left); setSrc('tent-right', t.right); setSrc('tent-both', t.both);
    const off = document.querySelector('#view-character .ts-bg');
    if (off && off.getAttribute('src') !== t.off) off.setAttribute('src', t.off);
    if (typeof refreshSideBg === 'function') refreshSideBg('view-character');
    setSrc('town-pet-house', HOME_PET_ART[homePetViewLevel()]);
}
function homeStyles() {
    if (document.getElementById('home-panel-style')) return;
    const st = document.createElement('style');
    st.id = 'home-panel-style';
    st.textContent = '#home-panel { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(var(--ps, 1)); z-index: 290; width: 640px; box-sizing: border-box; padding: 18px; background: #0f172a; border: 2px solid #b8945a; border-radius: 14px; color: #e9edf5; font-family: inherit; }'
        + ' #home-panel h3 { margin: 0; color: #fbbf24; font-size: 30px; font-weight: 900; }'
        + ' #home-panel .hm-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }'
        + ' #home-panel .hm-x { background: #1e293b; border: 1px solid #334155; color: #e9edf5; border-radius: 8px; width: 44px; height: 44px; font-size: 20px; cursor: pointer; }'
        + ' #home-panel .hm-gold { color: #fde68a; font-weight: 800; font-size: 18px; margin: 6px 0 10px; }'
        + ' #home-panel .hm-card { border: 2px solid #26344f; background: #0b1322; border-radius: 12px; padding: 12px; margin-bottom: 10px; }'
        + ' #home-panel .hm-card h4 { margin: 0 0 4px; font-size: 22px; font-weight: 800; }'
        + ' #home-panel .hm-card p { margin: 0 0 8px; color: #9aa6bd; font-size: 16px; }'
        + ' #home-panel .hm-btn { width: 100%; padding: 10px; border-radius: 10px; border: 0; background: #b45309; color: #fff8e7; font-weight: 800; font-size: 18px; cursor: pointer; }'
        + ' #home-panel .hm-btn:disabled { opacity: .45; cursor: default; }'
        + ' #home-panel .hm-picks { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }'
        + ' #home-panel .hm-pick { padding: 6px 10px; border-radius: 8px; border: 1px solid #334155; background: #1e293b; color: #e9edf5; font-weight: 700; font-size: 15px; cursor: pointer; }'
        + ' #home-panel .hm-pick.on { border-color: #fbbf24; background: #78350f; color: #fff8e7; }';
    document.head.appendChild(st);
}
function openHomePanel() {
    if (friendTentVisiting()) return;
    homeStyles();
    let box = document.getElementById('home-panel');
    if (!box) {
        box = document.createElement('div');
        box.id = 'home-panel';
        box.setAttribute('data-drag-panel', '');
        box.style.left = (window.innerWidth / 2) + 'px';
        box.style.top = (window.innerHeight / 2) + 'px';
        document.body.appendChild(box);
        box.style.setProperty('--ps', Math.min(window.innerWidth / 1920, window.innerHeight / 1080) || 1);
    }
    renderHomePanel();
}
function closeHomePanel() {
    homePending = null;
    const box = document.getElementById('home-panel');
    if (box) box.remove();
}
// The kind of upgrade waiting for a yes/no inside the panel ('tent' or 'pet'), or null
let homePending = null;
function homeCard(kind, title, level, costs, curName) {
    const next = level + 1;
    const max = level >= 3;
    const cost = max ? 0 : costs[next];
    const planks = max ? 0 : HOME_PLANK_COST[kind][next];
    const haveEnough = player.gold >= cost && countPlanks() >= planks;
    const short = countPlanks() < planks ? 'Not enough Planks' : 'Not enough gold';
    let btn;
    if (max) {
        btn = `<button class="hm-btn" disabled>Max level</button>`;
    } else if (homePending === kind) {
        btn = `<p>Upgrade to Lv. ${next} for ${cost.toLocaleString()} gold and ${planks} Planks?</p>`
            + `<div style="display:flex; gap:8px;"><button class="hm-btn" style="background:#1e293b; color:#e9edf5;" onclick="homeCancel()">Cancel</button>`
            + `<button class="hm-btn" onclick="homeConfirm('${kind}')" ${haveEnough ? '' : 'disabled'}>${haveEnough ? 'Confirm' : short}</button></div>`;
    } else {
        btn = `<button class="hm-btn" onclick="homeAsk('${kind}')" ${haveEnough ? '' : 'disabled'}>Upgrade to Lv. ${next} · ${cost.toLocaleString()} gold + ${planks} Planks</button>`;
    }
    const have = max ? '' : `<p>Planks: ${countPlanks()} / ${planks} needed</p>`;
    const viewLv = kind === 'tent' ? homeTentViewLevel() : homePetViewLevel();
    const picks = [];
    for (let l = 1; l <= level; l++) picks.push(`<button class="hm-pick${l === viewLv ? ' on' : ''}" onclick="homeSetView('${kind}',${l})">Lv. ${l}</button>`);
    const picker = `<p>Show on screen:</p><div class="hm-picks">${picks.join('')}</div>`;
    const bonus = `<p>Bonus: +${HOME_BONUS_PCT[level]}% EXP and gold</p>`;
    return `<div class="hm-card"><h4>${title}</h4><p>Current: Lv. ${level} (${curName})</p>${bonus}${picker}${have}${btn}</div>`;
}
function homeAsk(kind) { homePending = kind; renderHomePanel(); }
function homeCancel() { homePending = null; renderHomePanel(); }
function homeConfirm(kind) {
    homeUpgrade(kind);
    homePending = null;
    renderHomePanel();
}
function renderHomePanel() {
    const box = document.getElementById('home-panel');
    if (!box || typeof player === 'undefined') return;
    const tentLv = homeTentLevel(), houseLv = homePetHouseLevel();
    box.innerHTML = `<div class="hm-head"><h3>Home</h3><button class="hm-x" onclick="closeHomePanel()">✕</button></div>
        <div class="hm-gold">Gold: ${Number(player.gold || 0).toLocaleString()} · Planks: ${countPlanks()}</div>`
        + homeCard('tent', 'Tent', tentLv, HOME_TENT_COST, ['', 'Basic', 'Improved', 'Grand'][tentLv])
        + homeCard('pet', 'Pet House', houseLv, HOME_PET_COST, ['', 'Basic', 'Cozy', 'Royal'][houseLv])
        + `<p style="color:#9aa6bd; margin:0;">Total bonus: +${homeBonusPct()}% EXP and gold</p>`;
}
function homeUpgrade(kind) {
    if (typeof player === 'undefined' || !player) return;
    const lv = kind === 'tent' ? homeTentLevel() : homePetHouseLevel();
    if (lv >= 3) return;
    const next = lv + 1;
    const cost = kind === 'tent' ? HOME_TENT_COST[next] : HOME_PET_COST[next];
    const planks = HOME_PLANK_COST[kind][next];
    if (player.gold < cost) { showFloatNotice('Not enough gold.'); return; }
    if (countPlanks() < planks) { showFloatNotice(`Not enough Planks (need ${planks}).`); return; }
    player.gold -= cost;
    removeItemByName(PLANK_ITEM.name, planks);
    if (kind === 'tent') { player.tentLevel = next; player.tentView = next; }
    else { player.petHouseLevel = next; player.petView = next; }
    applyHomeArt();
    updateUI();
    if (typeof saveGame === 'function') saveGame();
}

// A normal monster drops a Plank (20%): one bag item, stacks to 99
function addPlank(m, qty = 1) {
    if (!placeItemInInventory({ ...PLANK_ITEM, qty })) {
        logMessage(`[Bag Full] ${m.name} dropped Planks, but the bag is full.`, 'drop');
        return;
    }
    recordStageDrop({ ...PLANK_ITEM, qty });
    updateQuestProgress('plank', qty);
    logMessage(`[Plank Drop] ${m.name} dropped ${qty} Plank${qty > 1 ? 's' : ''}!`, 'drop');
    showMonsterGroundDrop(m, itemIconHTML(PLANK_ITEM, 48));
}

// Rarity colours (the inner border on gear in the bag)
const RARITY_HEX = { 1: '#94a3b8', 2: '#34d399', 3: '#60a5fa', 4: '#c084fc', 5: '#fbbf24' };

// Hold a bag cell for 0.5 seconds (mouse hover) or long-press it (touch) to open its detail window
const BAG_HOVER_MS = 1000, BAG_LONGPRESS_MS = 500;
let bagHoverTimer = null, bagPressTimer = null, bagPressStart = null, bagSuppressClick = false;
let bagHoverOpenedIdx = null; // the window was opened by hovering this cell: it closes when the pointer leaves
function bagCellIndex(target) {
    const cell = target && target.closest ? target.closest('#inventory-grid > [data-idx]') : null;
    return cell ? Number(cell.dataset.idx) : null;
}
function bagCancelTimers() { clearTimeout(bagHoverTimer); clearTimeout(bagPressTimer); bagHoverTimer = null; bagPressTimer = null; }
function bagOpenIfGear(index, byHover = false) {
    // select mode too: hover or long-press still opens the detail window; a tap still picks the cell
    const it = player.inventory[index];
    if (!it) return; // any bag item: gear, materials, potions, tickets
    if (isDetailOpen('inv:' + index)) return; // already open (from a tap): leave it, so its menu stays
    showItemDetail(index);
    bagHoverOpenedIdx = byHover ? index : null;
}
function bagCloseIfHoverOpened() {
    if (bagHoverOpenedIdx === null) return;
    bagHoverOpenedIdx = null;
    closeInvDetail();
}
function inDetailPanel(target) { return !!(target && target.closest && target.closest('#inv-detail-panel')); }
document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const idx = bagCellIndex(e.target);
    bagCancelTimers();
    if (idx === null) return;
    bagHoverTimer = setTimeout(() => bagOpenIfGear(idx, true), BAG_HOVER_MS);
});
document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const idx = bagCellIndex(e.target);
    const to = e.relatedTarget;
    const fromCell = idx !== null;
    const fromPanel = inDetailPanel(e.target);
    if (!fromCell && !fromPanel) return;
    // Moving between the cell and its own window keeps it open
    if (fromCell && (bagCellIndex(to) === idx || inDetailPanel(to))) return;
    if (fromPanel && (inDetailPanel(to) || bagCellIndex(to) !== null)) return;
    if (fromCell) clearTimeout(bagHoverTimer);
    bagCloseIfHoverOpened();
});
document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    const idx = bagCellIndex(e.target);
    if (idx === null) return;
    bagPressStart = { x: e.clientX, y: e.clientY };
    clearTimeout(bagPressTimer);
    bagPressTimer = setTimeout(() => {
        bagSuppressClick = true; // the tap that ends this press must not toggle the window
        setTimeout(() => { bagSuppressClick = false; }, 800);
        bagOpenIfGear(idx);
    }, BAG_LONGPRESS_MS);
}, true);
document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !bagPressStart) return;
    if (Math.hypot(e.clientX - bagPressStart.x, e.clientY - bagPressStart.y) > 10) clearTimeout(bagPressTimer);
});
document.addEventListener('pointerup', () => { clearTimeout(bagPressTimer); bagPressStart = null; });
document.addEventListener('pointercancel', () => { clearTimeout(bagPressTimer); bagPressStart = null; });
document.addEventListener('click', (e) => {
    if (!bagSuppressClick) return;
    bagSuppressClick = false;
    if (bagCellIndex(e.target) !== null) { e.stopPropagation(); e.preventDefault(); }
}, true);
// A tap on a cell opens the window for good: leaving the cell no longer closes it
// A tap on a cell cancels a pending hover. If the window is already open from hover, the tap keeps it open
// (so its Equip / Sell / Salvage menu shows) instead of closing it. Select mode keeps its normal tap.
document.addEventListener('click', (e) => {
    const idx = bagCellIndex(e.target);
    if (idx === null) return;
    clearTimeout(bagHoverTimer); bagHoverTimer = null;
    if (!bulkMode && bagHoverOpenedIdx === idx && isDetailOpen('inv:' + idx)) {
        bagHoverOpenedIdx = null;
        e.stopPropagation(); e.preventDefault();
        return;
    }
    bagHoverOpenedIdx = null;
}, true);

// ---- Shop gear rows: same as the bag. Hover 0.5 s (or long-press on touch) opens the detail window; leaving closes it
// unless the pointer moved into the window; a tap opens it for good ----
let shopHoverTimer = null, shopPressTimer = null, shopPressStart = null, shopSuppressClick = false;
let shopHoverOpenedIdx = null;
function shopRowIndex(target) {
    const row = target && target.closest ? target.closest('#shop-items-container [data-shop-idx]') : null;
    return row ? Number(row.dataset.shopIdx) : null;
}
function shopInDetail(target) { return !!(target && target.closest && target.closest('#shop-detail-panel')); }
function shopOpenFromPointer(idx, byHover) {
    if (window.shopDetailIdx === idx) { shopHoverOpenedIdx = null; return; } // already open: keep it
    showArmoryItemDetail(idx);
    shopHoverOpenedIdx = byHover ? idx : null;
}
function shopCloseIfHoverOpened() {
    if (shopHoverOpenedIdx === null) return;
    shopHoverOpenedIdx = null;
    closeShopDetail();
}
document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const idx = shopRowIndex(e.target);
    clearTimeout(shopHoverTimer); shopHoverTimer = null;
    if (idx === null) return;
    shopHoverTimer = setTimeout(() => shopOpenFromPointer(idx, true), BAG_HOVER_MS);
});
document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const idx = shopRowIndex(e.target);
    const to = e.relatedTarget;
    const fromRow = idx !== null;
    const fromPanel = shopInDetail(e.target);
    if (!fromRow && !fromPanel) return;
    if (fromRow && (shopRowIndex(to) === idx || shopInDetail(to))) return;
    if (fromPanel && (shopInDetail(to) || shopRowIndex(to) !== null)) return;
    if (fromRow) clearTimeout(shopHoverTimer);
    shopCloseIfHoverOpened();
});
document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    const idx = shopRowIndex(e.target);
    if (idx === null) return;
    shopPressStart = { x: e.clientX, y: e.clientY };
    clearTimeout(shopPressTimer);
    shopPressTimer = setTimeout(() => {
        shopSuppressClick = true;
        setTimeout(() => { shopSuppressClick = false; }, 800);
        shopOpenFromPointer(idx, false);
    }, BAG_LONGPRESS_MS);
}, true);
document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !shopPressStart) return;
    if (Math.hypot(e.clientX - shopPressStart.x, e.clientY - shopPressStart.y) > 10) clearTimeout(shopPressTimer);
});
document.addEventListener('pointerup', () => { clearTimeout(shopPressTimer); shopPressStart = null; });
document.addEventListener('pointercancel', () => { clearTimeout(shopPressTimer); shopPressStart = null; });
// A tap on a row that is already open (from hover or long-press) keeps it open instead of toggling it shut;
// a long-press's own tap is swallowed the same way
document.addEventListener('click', (e) => {
    const idx = shopRowIndex(e.target);
    if (idx === null) return;
    if (shopSuppressClick || (shopHoverOpenedIdx === idx && window.shopDetailIdx === idx)) {
        shopSuppressClick = false;
        shopHoverOpenedIdx = null;
        e.stopPropagation(); e.preventDefault();
    } else if (window.shopDetailIdx !== idx) {
        shopHoverOpenedIdx = null;
    }
}, true);


// ---- Level up animation: the 2x2 sheet frames play in the order 4, 1, 2, 3, 3, 2, 1, 4, fading in and out ----
const LEVELUP_FX_FRAMES = [4, 1, 2, 3, 3, 2, 1, 4].map(n => `assets/effects/levelup_f${n}_v2_q85.webp`);
const LEVELUP_FX_STEP_MS = 110;
let levelUpFxTimers = [];
// The visible player sprite (combat or town). Null when neither is on screen.
function levelUpFxAnchor() {
    const combat = document.getElementById('view-combat');
    if (combat && !combat.classList.contains('hidden')) {
        const el = document.getElementById('combat-player-sprite');
        if (el && el.getBoundingClientRect().width > 0) return el;
    }
    const town = document.getElementById('view-town');
    if (town && !town.classList.contains('hidden')) {
        const el = document.getElementById('town-hero');
        if (el && el.getBoundingClientRect().width > 0) return el;
    }
    return null;
}
function playLevelUpFx() {
    if (typeof juiceAllFx === 'function' && !juiceAllFx()) return;
    levelUpFxTimers.forEach(clearTimeout);
    levelUpFxTimers = [];
    const old = document.getElementById('levelup-fx');
    if (old) old.remove();
    const el = document.createElement('img');
    el.id = 'levelup-fx';
    el.alt = '';
    el.setAttribute('aria-hidden', 'true');
    // Sit on the player's feet, at the player's width (70% bigger than the player)
    const anchor = levelUpFxAnchor();
    const r = anchor ? anchor.getBoundingClientRect() : null;
    const w = (r ? r.width : Math.min(window.innerWidth * 0.38, 320)) * 1.7 * 1.3; // 30% bigger than before
    const cx = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const feet = (r ? r.bottom : window.innerHeight / 2 + w * 0.37) + 50; // 50px lower
    let pos;
    if (anchor) {
        // Put it in the player's own layer, just before the sprite, so the player is drawn in front of it
        anchor.parentElement.insertBefore(el, anchor);
        el.style.position = 'absolute';
        const op = el.offsetParent || document.body;
        const orr = op.getBoundingClientRect();
        const sc = (orr.width / (op.offsetWidth || orr.width)) || 1; // the stage may be scaled to fit the screen
        // Same layer as the player (drawn just before it, so the player stays in front); above the stage base layers
        const az = parseInt(getComputedStyle(anchor).zIndex, 10);
        pos = { position: 'absolute', left: (cx - orr.left) / sc, top: (feet - orr.top) / sc, w: w / sc, z: Number.isNaN(az) ? '' : `z-index:${az};` };
    } else {
        document.body.appendChild(el);
        pos = { position: 'fixed', left: cx, top: feet, w, z: 'z-index:9000;' };
    }
    el.style.cssText = `position:${pos.position}; left:${pos.left}px; top:${pos.top}px; width:${pos.w}px; height:auto; transform:translate(-50%, -100%); opacity:0; pointer-events:none; ${pos.z} transition:opacity 180ms ease-in-out;`;
    const LEVELUP_FX_OPACITY = 0.8;
    LEVELUP_FX_FRAMES.forEach((src, i) => {
        levelUpFxTimers.push(setTimeout(() => {
            if (el.getAttribute('src') !== src) el.setAttribute('src', src);
            if (i === 0) el.style.opacity = String(LEVELUP_FX_OPACITY);
        }, i * LEVELUP_FX_STEP_MS));
    });
    const end = LEVELUP_FX_FRAMES.length * LEVELUP_FX_STEP_MS;
    levelUpFxTimers.push(setTimeout(() => { el.style.transition = 'opacity 260ms ease-in-out'; el.style.opacity = '0'; }, end));
    levelUpFxTimers.push(setTimeout(() => { el.remove(); levelUpFxTimers = []; }, end + 300));
}

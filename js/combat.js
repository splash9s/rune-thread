// ==========================================
// RUNE THREAD - COMBAT.JS
// ==========================================

let currentMode = 'campaign';
let activeMap = null;
let currentStage = 1;
let maxStages = 11;
let combatInterval = null;
let combatSessionId = 0; // changes whenever the player leaves combat; stale timers check it and stop
let combatPaused = false;
// Refreshes used on this map: the first is free, the second is a watched ad, then 10, 20, 40... diamonds (doubling each time)
let runeRefreshUsed = 0;
let runeAdTimer = null;
function runeRefreshCost() { return runeRefreshUsed <= 1 ? 0 : 10 * 2 ** (runeRefreshUsed - 2); }
let stageSummary = null;
let lastHitBy = null;
let monstersList = [];
let isFirstHitOfBattle = true;
// Monsters start their first attack of a map this long after the player's first attack
const COMBAT_OPENER_MONSTER_DELAY_MS = 500;
const COMBAT_MONSTER_STAGGER_MS = 150; // each monster further back in the lineup starts its attack animation this much later
let monsterOpenerRound = false; // true from entering a map until the first monster turn ends
let battlePlayerHits = 0;
let battleFirstDamageTaken = false;
let stageRuneUses = { fullHeal: 0, fullArmor: 0 };
let attackCount = 0;
let critStreak = 0;
let dodgeStreak = 0;
let monsterHitStreak = 0;
let stageClearing = false;
let currentEvent = null; // 'gold' | 'xp' while in an event
let currentEventMapKey = null; // the event's map (EVENT_MAPS mapKey) while in an event
let currentPath = null; // campaign path key while in campaign

const DAILY_TOTAL_STAGES = 31;
const DAILY_BOSS_STAGES = [11, 21, 31];
const BOSS_HP_MULT = 1.75; // was 2.5; cut 30% (ends up 0.7x)
const BOSS_ATK_MULT = 2.4; // 2x the old 1.2

// Sound effects play through Web Audio: each file is downloaded and decoded once, then every play reuses it.
// (A new <audio> element per play asked the server for the file again and started a media player each time,
// which made combat stutter when several sounds played close together, e.g. a 4-bolt cast.)
// Until a file has been decoded, or if Web Audio is not available, that play falls back to an <audio> element.
let sfxCtx = null;
const sfxBuffers = new Map(); // path -> AudioBuffer once decoded, or 'loading' / 'failed'
function sfxContext() {
    if (sfxCtx) return sfxCtx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { sfxCtx = new AC(); } catch (e) { sfxCtx = null; }
    return sfxCtx;
}
function sfxLoad(path) {
    if (sfxBuffers.has(path)) return;
    const ctx = sfxContext();
    if (!ctx) return;
    sfxBuffers.set(path, 'loading');
    fetch(path).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(data => new Promise((ok, fail) => { const pr = ctx.decodeAudioData(data, ok, fail); if (pr && pr.catch) pr.catch(fail); }))
        .then(buf => sfxBuffers.set(path, buf))
        .catch(() => sfxBuffers.set(path, 'failed'));
}
// Browsers start audio only after the player touches the page: resume the context on the first touch or key
['pointerdown', 'touchend', 'keydown'].forEach(ev => window.addEventListener(ev, () => {
    const ctx = sfxContext();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}, { capture: true, passive: true }));
// Decode the combat sounds ahead of time so the first hit of a battle is not late
function sfxPreload() {
    if (typeof SFX === 'undefined') return;
    const all = [];
    const walk = v => { if (typeof v === 'string') all.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(SFX);
    if (typeof MONSTER_SFX !== 'undefined') walk(MONSTER_SFX);
    all.forEach(sfxLoad);
}

// Helper to play audio effects safely. Returns a handle with addEventListener('ended'/'error') and pause().
function playSound(path, gain = 1) {
    try {
        const vol = sfxVolumeNow();
        if (vol <= 0) return; // Effects off
        if (!pageIsActive) return; // no sound while the game is not on screen
        const level = Math.min(1, vol * gain);
        const ctx = sfxContext();
        const buf = sfxBuffers.get(path);
        if (ctx && ctx.state === 'running' && buf && typeof buf === 'object') {
            const src = ctx.createBufferSource();
            const g = ctx.createGain();
            src.buffer = buf;
            g.gain.value = level;
            src.connect(g).connect(ctx.destination);
            const handle = new EventTarget();
            handle.pause = () => { try { src.stop(); } catch (e) {} };
            src.onended = () => { sfxPlaying.delete(handle); handle.dispatchEvent(new Event('ended')); };
            sfxPlaying.add(handle);
            src.start();
            return handle;
        }
        sfxLoad(path); // decode it for next time
        const audio = new Audio(path);
        audio.volume = level;
        sfxPlaying.add(audio);
        audio.addEventListener('ended', () => sfxPlaying.delete(audio));
        audio.play().catch(e => { sfxPlaying.delete(audio); console.log("Audio play prevented:", e); });
        return audio;
    } catch (err) {
        console.log("Audio error:", err);
    }
    return null;
}

// Sound effects (files in sound/sfx/). A list means a random pick from its numbered files.
const SFX = {
    swordHit: 'sound/sfx/combat/sword_attack3.mp3',
    armorBreak0: 'sound/sfx/combat/guardbrake0.mp3', // Armor Break: first sound
    armorBreak1: 'sound/sfx/combat/guardbrake1.mp3', // then this one, right after the first ends
    normalAttack: ['sound/sfx/combat/weapon/attack1.mp3', 'sound/sfx/combat/weapon/attack2.mp3'], // normal hits: one of the two, picked at random
    swordCrit: 'sound/sfx/sword_crit.mp3',
    punchHit: 'sound/sfx/punch_hit.mp3',
    punchCrit: 'sound/sfx/punch_crit.mp3',
    monsterDeath: 'sound/sfx/monster_death.mp3',
    slimeHit: 'sound/sfx/slime_damaged.mp3',
    dodge: 'sound/sfx/dodge.mp3',
    miss: 'sound/sfx/miss_01.wav',
    slimeAttack: 'sound/sfx/slime_attack.mp3',
    gunFire: 'sound/sfx/gun_fire.mp3',
    bowFire: 'sound/sfx/bow_fire.mp3',
    mageAttack: 'sound/sfx/mage_attack.mp3',
    slimeDead: 'sound/sfx/slime_dead.wav',
    meow: ['sound/sfx/meow1.mp3', 'sound/sfx/meow2.mp3', 'sound/sfx/meow3.mp3'],
    angryCat: ['sound/sfx/angrycat1.mp3', 'sound/sfx/angrycat2.mp3'],
    blacksmith: 'sound/sfx/blacksmith.mp3',
    levelup: 'sound/sfx/levelup.mp3',
    coin: 'sound/sfx/coin.mp3',
    chestOpen: 'sound/sfx/gear/chest_open.mp3',
    equip: 'sound/sfx/gear/equip.mp3',
    move: 'sound/sfx/gear/move.mp3',
    salvage: 'sound/sfx/gear/salvage.mp3',
    refineSuccess: 'sound/sfx/gear/refine_success.mp3',
    refineFail: 'sound/sfx/gear/refine_fail.mp3',
    buttonOk: 'sound/sfx/button/ok.mp3',
    buttonBack: 'sound/sfx/button/back.mp3',
    buttonStart: 'sound/sfx/button/start_battle.mp3',
    mapWin: 'sound/sfx/map_win.mp3',
    // Bolts: each element's own impact sound, played as each bolt lands (keys match the bolt elements; water = Ice)
    bolt: {
        fire: 'sound/sfx/combat/bolt/firebolt.mp3',
        water: 'sound/sfx/combat/bolt/icebolt.mp3',
        wind: 'sound/sfx/combat/bolt/windbolt.mp3',
        earth: 'sound/sfx/combat/bolt/earthbolt.mp3'
    }
};
// Loudness of each effect file, matched to the music (measured mean level), applied on top of the Effects volume
const SFX_LEVEL = {
    'sound/sfx/angrycat1.mp3': 0.85,
    'sound/sfx/angrycat2.mp3': 0.84,
    'sound/sfx/blacksmith.mp3': 1.84,
    'sound/sfx/coin.mp3': 3.55,
    'sound/sfx/levelup.mp3': 0.92,
    // Bolt impacts, matched to the weapon hit sounds (up to 4 play close together, so a little under that)
    'sound/sfx/combat/bolt/firebolt.mp3': 0.55,
    'sound/sfx/combat/bolt/icebolt.mp3': 0.85,
    'sound/sfx/combat/bolt/windbolt.mp3': 0.5,
    'sound/sfx/combat/bolt/earthbolt.mp3': 0.5,
    'sound/sfx/map_win.mp3': 2.0,
    'sound/sfx/meow1.mp3': 2.82,
    'sound/sfx/meow2.mp3': 1.91,
    'sound/sfx/meow3.mp3': 2.54,
    'sound/sfx/monster_death.mp3': 1.08,
    'sound/sfx/slime_damaged.mp3': 1.02,
    'sound/sfx/slime_dead.wav': 1.25,
    'sound/sfx/dodge.mp3': 1,
    'sound/sfx/miss_01.wav': 1.43,
    'sound/sfx/slime_attack.mp3': 0.74,
    'sound/sfx/gun_fire.mp3': 1.66,
    'sound/sfx/bow_fire.mp3': 11.75,
    'sound/sfx/mage_attack.mp3': 2.24,
    'sound/sfx/punch_crit.mp3': 3.05,
    'sound/sfx/punch_hit.mp3': 2.07,
    'sound/sfx/sword_crit.mp3': 1.91,
    'sound/sfx/sword_hit1.mp3': 1.32,
    'sound/sfx/sword_hit2.mp3': 1.72,
    'sound/sfx/combat/sword_attack3.mp3': 1.17,
    'sound/sfx/combat/guardbrake0.mp3': 1.66,
    'sound/sfx/combat/guardbrake1.mp3': 0.92,
    'sound/sfx/combat/weapon/attack1.mp3': 2.26,
    'sound/sfx/combat/weapon/attack2.mp3': 1.88,
    'sound/sfx/monster/boss_golem_dead.mp3': 1.04,
    'sound/sfx/monster/golem_attack.mp3': 0.72,
    'sound/sfx/monster/golem_damaged.mp3': 0.6,
    'sound/sfx/monster/golem_dead.mp3': 1.3,
    'sound/sfx/monster/healer_heal2.mp3': 1.27,
    'sound/sfx/monster/human_damaged1.mp3': 0.98,
    'sound/sfx/monster/human_damaged2.mp3': 0.97,
    'sound/sfx/monster/human_damaged3.mp3': 0.75,
    'sound/sfx/monster/human_damaged4.mp3': 0.86,
    'sound/sfx/monster/human_dead1.mp3': 1.76,
    'sound/sfx/monster/human_dead2.mp3': 0.99,
    'sound/sfx/monster/human_dead3.mp3': 1.27,
    'sound/sfx/monster/human_dead4.mp3': 0.79,
    'sound/sfx/monster/mage_attack.mp3': 2.21,
    'sound/sfx/monster/skeleton_damaged.mp3': 2.88,
    'sound/sfx/monster/skeleton_dead.mp3': 3.02,
    'sound/sfx/gear/chest_open.mp3': 3.59,
    'sound/sfx/gear/equip.mp3': 6.24,
    'sound/sfx/gear/move.mp3': 17.38,
    'sound/sfx/gear/salvage.mp3': 2.99,
    'sound/sfx/button/ok.mp3': 1.26,
    'sound/sfx/gear/refine_success.mp3': 2.26,
    'sound/sfx/gear/refine_fail.mp3': 0.98,
    'sound/sfx/button/back.mp3': 1.43,
    'sound/sfx/button/start_battle.mp3': 3.2,
    'sound/sfx/monster/beast_attack1.mp3': 0.88,
    'sound/sfx/monster/beast_attack2.mp3': 0.81,
    'sound/sfx/monster/beast_damaged1.mp3': 0.68,
    'sound/sfx/monster/beast_damaged2.mp3': 0.73,
    'sound/sfx/monster/beast_dead1.mp3': 0.68,
    'sound/sfx/monster/beast_dead2.mp3': 0.47,
    'sound/sfx/monster/fallen_angel_attack.mp3': 1.16,
    'sound/sfx/monster/fallen_angel_damaged.mp3': 1.0,
    'sound/sfx/monster/fallen_angel_dead.mp3': 1.12,
    'sound/sfx/monster/queen_hel_attack.mp3': 0.93,
    'sound/sfx/monster/queen_hel_damaged.mp3': 0.85,
    'sound/sfx/monster/queen_hel_dead.mp3': 1.41,
    'sound/sfx/monster/human_attack1.mp3': 0.94,
    'sound/sfx/monster/human_attack2.mp3': 0.93,
    'sound/sfx/monster/human_attack3.mp3': 1.51,
    'sound/sfx/monster/human_attack4.mp3': 1.41,
    'sound/sfx/monster/mossy_golem_attack.mp3': 1.11,
    'sound/sfx/monster/mossy_golem_damaged.mp3': 0.79,
    'sound/sfx/monster/mossy_golem_dead.mp3': 1.19,
    'sound/sfx/monster/gun/bow_fire.mp3': 6.46,
    'sound/sfx/monster/gun/gun_fire.mp3': 1.66
};
// Per-monster sounds (sound/sfx/monster/), keyed by monster id: attack, damaged (when hit), dead.
// A monster without an entry, or without a field, falls back to the old sounds.
const MSFX = 'sound/sfx/monster/';
const MONSTER_SFX = {
    // Golems
    M006: { attack: MSFX+'golem_attack.mp3', damaged: MSFX+'golem_damaged.mp3', dead: MSFX+'golem_dead.mp3' },          // Rock Golem
    M040: { attack: MSFX+'golem_attack.mp3', damaged: MSFX+'golem_damaged.mp3', dead: MSFX+'golem_dead.mp3' },          // Ice Golem
    M025: { attack: MSFX+'mossy_golem_attack.mp3', damaged: MSFX+'mossy_golem_damaged.mp3', dead: MSFX+'mossy_golem_dead.mp3' }, // Mossy Boulder
    M104: { attack: MSFX+'golem_attack.mp3', damaged: MSFX+'golem_damaged.mp3', dead: MSFX+'boss_golem_dead.mp3' },      // Void Colossus (boss)
    // Archers and snipers
    M003: { attack: MSFX+'gun/bow_fire.mp3', damaged: MSFX+'human_damaged1.mp3', dead: MSFX+'human_dead1.mp3' },        // Goblin Archer
    M041: { attack: MSFX+'gun/bow_fire.mp3', damaged: MSFX+'human_damaged2.mp3', dead: MSFX+'human_dead2.mp3' },        // Frost Archer
    M067: { attack: MSFX+'gun/bow_fire.mp3', damaged: MSFX+'human_damaged3.mp3', dead: MSFX+'human_dead3.mp3' },        // Flame Archer
    M007: { attack: MSFX+'gun/gun_fire.mp3', damaged: MSFX+'human_damaged4.mp3', dead: MSFX+'human_dead4.mp3' },        // Kobold Sniper
    // Mages
    M046: { attack: MSFX+'mage_attack.mp3', damaged: MSFX+'human_damaged1.mp3', dead: MSFX+'human_dead2.mp3' },         // Jotun Frost Mage
    M060: { attack: MSFX+'mage_attack.mp3', damaged: MSFX+'human_damaged2.mp3', dead: MSFX+'human_dead3.mp3' },         // Battle Storm Mage
    M070: { attack: MSFX+'mage_attack.mp3', damaged: MSFX+'human_damaged3.mp3', dead: MSFX+'human_dead4.mp3' },         // Muspel Flame Mage
    M084: { attack: MSFX+'mage_attack.mp3', damaged: MSFX+'skeleton_damaged.mp3', dead: MSFX+'skeleton_dead.mp3' },       // Hel Stone Mage (skeleton sounds)
    // Healers (no attack sound of their own yet: the heal sound is used)
    M043: { attack: MSFX+'healer_heal2.mp3', damaged: MSFX+'human_damaged1.mp3', dead: MSFX+'human_dead2.mp3' },         // Frost Shaman
    M056: { attack: MSFX+'healer_heal2.mp3', damaged: MSFX+'human_damaged2.mp3', dead: MSFX+'human_dead3.mp3' },         // Valkyrie Healer
    M069: { attack: MSFX+'healer_heal2.mp3', damaged: MSFX+'human_damaged3.mp3', dead: MSFX+'human_dead4.mp3' },         // Ember Priest
    M102: { attack: MSFX+'healer_heal2.mp3', damaged: MSFX+'human_damaged4.mp3', dead: MSFX+'human_dead1.mp3' },         // Halo Priest
    M008: { attack: MSFX+'beast_attack1.mp3', damaged: MSFX+'beast_damaged1.mp3', dead: MSFX+'beast_dead1.mp3' },  // Cave Beast (boss)
    M024: { attack: MSFX+'beast_attack2.mp3', damaged: MSFX+'beast_damaged2.mp3', dead: MSFX+'beast_dead2.mp3' },  // Dusk World-Eater (boss)
    // Melee humans and humanoid bosses: hit and death sounds only, no attack sound yet
    M033: { attack: MSFX+'human_attack1.mp3', damaged: MSFX+'human_damaged1.mp3', dead: MSFX+'human_dead1.mp3' },  // Halo Warden
    M012: { attack: MSFX+'human_attack2.mp3', damaged: MSFX+'human_damaged2.mp3', dead: MSFX+'human_dead2.mp3' },  // Sand King (boss)
    M016: { attack: MSFX+'human_attack3.mp3', damaged: MSFX+'human_damaged3.mp3', dead: MSFX+'human_dead3.mp3' },  // Abyss Lord (boss)
    M020: { attack: MSFX+'fallen_angel_attack.mp3', damaged: MSFX+'fallen_angel_damaged.mp3', dead: MSFX+'fallen_angel_dead.mp3' },  // Fallen Angel (boss)
    M049: { attack: MSFX+'human_attack4.mp3', damaged: MSFX+'human_damaged1.mp3', dead: MSFX+'human_dead2.mp3' },  // Hrym, Frost King (boss)
    M062: { attack: MSFX+'human_attack1.mp3', damaged: MSFX+'human_damaged2.mp3', dead: MSFX+'human_dead3.mp3' },  // Brynhild (boss)
    M075: { attack: MSFX+'human_attack2.mp3', damaged: MSFX+'human_damaged3.mp3', dead: MSFX+'human_dead4.mp3' },  // Surtr (boss)
    M088: { attack: MSFX+'queen_hel_attack.mp3', damaged: MSFX+'queen_hel_damaged.mp3', dead: MSFX+'queen_hel_dead.mp3' },  // Queen Hel (boss)
};
function monsterSfxOf(m) { return (m && MONSTER_SFX[m.id]) || null; }
setTimeout(sfxPreload, 1500); // after the page's first paint
function playSfx(v, gain = 1) {
    const path = Array.isArray(v) ? v[Math.floor(Math.random() * v.length)] : v;
    return playSound(path, gain * (SFX_LEVEL[path] || 1));
}
// A hit on a slime: the weapon swing plays in full, and the slime's voice starts 0.2 s later on top of it
const SLIME_VOICE_DELAY_MS = 200;
function playSlimeHitSfx(attackV) {
    playSfx(attackV);
    setTimeout(() => playSfx(SFX.slimeHit), SLIME_VOICE_DELAY_MS);
}
// Slimes (any monster named Slime, including the boss) have their own hit and death sounds
function isSlime(m) { return !!m && /slime/i.test(m.name || ''); }
// A hit on a monster with its own sounds: the weapon swing plays in full, and its voice starts 0.2 s later on top
function playMonsterHitSfx(attackV, damagedPath) {
    playSfx(attackV);
    setTimeout(() => playSfx(damagedPath), SLIME_VOICE_DELAY_MS);
}
// Sword equipped: sword sounds. No weapon or knuckles: punch sounds.
// Ranged monsters: mages cast, gunners and snipers fire a gun, archers and crossbows fire a bow
function rangedFireSfx(m) {
    const n = (m && m.name) || '';
    if (roleOf(m) === 'mage' || /mage/i.test(n)) return SFX.mageAttack;
    if (/gunner|sniper|shooter/i.test(n)) return SFX.gunFire;
    if (/archer|crossbow|ballista/i.test(n)) return SFX.bowFire;
    return null;
}
function attackSfx(crit) {
    const w = player.equipped && player.equipped.weapon;
    const punch = !w || /knuckle/i.test(w.name || '');
    if (!crit) return SFX.normalAttack;
    if (punch) return SFX.punchCrit;
    return SFX.swordCrit;
}

function runeN(key) {
    return (player.runes && player.runes[key]) || 0;
}

// ---------- MAP PROGRESSION ----------
// Maps are ordered by level. Each map unlocks only after the previous one is cleared.
function getMapOrder() {
    if (typeof GAME_DATA === 'undefined') return [];
    return typeof CAMPAIGN_MAP_KEYS !== 'undefined' ? [...CAMPAIGN_MAP_KEYS] : [];
}

function getPrereqMapKey(key) {
    const order = getMapOrder();
    const idx = order.indexOf(key);
    return idx > 0 ? order[idx - 1] : null;
}

// key = "path:map". Map 1 of every path is open. Other maps unlock after the previous map of that path is cleared.
function isMapUnlocked(key) {
    const [pk, mk] = String(key).split(':');
    if (!GAME_DATA.paths || !GAME_DATA.paths[pk]) return false;
    const order = getMapOrder();
    const idx = order.indexOf(mk);
    if (idx === -1) return false;
    if (idx === 0) return true;
    return !!(player.clearedMaps && player.clearedMaps[`${pk}:${order[idx - 1]}`]);
}

// ---------- RUNES ----------
// rarity 1..5 changes how often a rune is offered. flag = one-time rune.
const RUNE_RARITY_WEIGHT = { 1: 33, 2: 27, 3: 20, 4: 13, 5: 7 };

const RUNE_DEFS = {
    critBonus: { name: "Berserk Rune", rarity: 1, add: 10, desc: "+10% Crit chance", text: () => "+10% Crit chance" },
    dodge: { name: "Phantom Step Rune", rarity: 1, add: 10, desc: "+10 Flee", text: () => "+10 Flee" },
    zeroArmor: { name: "Bare Steel Rune", rarity: 2, flag: true, desc: "No armor: +10 Flee. Armor above 0: take 10% less damage", text: () => "No armor: +10 Flee. Armor above 0: take 10% less damage" },
    swiftRun: { name: "Swift Feet Rune", rarity: 1, flag: true, desc: "Move to the next stage automatically when a stage ends", text: () => "Move to the next stage automatically when a stage ends" },
    focus: { name: "Inner Calm Rune", rarity: 1, add: 10, desc: "Missing restores 10% HP", text: v => `Missing restores ${v}% HP` },
    maxHpBonus: { name: "Vitality Rune", rarity: 5, add: 50, desc: "+50% of your current HP added to Max HP when picked", text: () => "+50% of your current HP added to Max HP when picked", onApply: () => { player.runes.vitalityFlat = (player.runes.vitalityFlat || 0) + Math.floor(player.hp * 0.5); } },
    firstHitBonus: { name: "Stunning Strike Rune", rarity: 2, add: 50, desc: "First hit on each enemy: +50% damage", text: v => `First hit on each enemy: +${v}% damage` },
    randomHitCount: { name: "Chaos Rune", rarity: 4, add: 1, once: true, desc: "50% of attacks hit a random enemy. Each hit also deals 50% of ATK to the enemy directly behind", text: () => "50% of attacks hit a random enemy. Each hit also deals 50% of ATK to the enemy directly behind" },
    backstab: { name: "Backstab Rune", rarity: 2, add: 20, once: true, desc: "Each hit also deals 20% ATK damage to the enemy behind", text: v => `Each hit also deals ${v}% ATK damage to the enemy behind` },
    thorn: { name: "Briar Thorn Rune", rarity: 1, add: 10, build: 'thorn', desc: "Reflect 10% of melee damage", text: v => `Reflect ${v}% of melee damage` },
    critHeal: { name: "Critical Heal Rune", rarity: 2, add: 5, desc: "Crit restores 5% HP", text: v => `Crit restores ${v}% HP` },
    lifeline: { name: "Lifeline Rune", rarity: 4, add: 20, once: true, desc: "First hit each battle restores 20% Max HP", text: v => `First hit each battle restores ${v}% Max HP` },
    armorFirstHit: { name: "Ironclad Opening Rune", rarity: 2, add: 20, once: true, desc: "First hit each battle restores 20% armor", text: v => `First hit each battle restores ${v}% armor` },
    fortify: { name: "Iron Vow Rune", rarity: 2, add: 5, once: true, desc: "Every 3rd attack restores 5% armor", text: v => `Every 3rd attack restores ${v}% armor` },
    evasion: { name: "Ghostly Reflex Rune", rarity: 2, add: 5, desc: "Dodge restores 5% HP", text: v => `Dodge restores ${v}% HP` },
    alwaysCritFirst: { name: "Assassination Rune", rarity: 3, flag: true, desc: "First hit each battle is a crit", text: () => "First hit each battle is a crit" },
    vampire: { name: "Vampire Rune", rarity: 5, add: 15, desc: "Heal 15% of normal and critical attack damage", text: v => `Heal ${v}% of normal and critical attack damage` },
    babyVampire: { name: "Baby Vampire Rune", rarity: 4, add: 5, desc: "Heal 5% of normal and critical attack damage", text: v => `Heal ${v}% of normal and critical attack damage` },
    tenfold: { name: "Dragon's Gamble Rune", rarity: 3, flag: true, build: 'luck', desc: "5% chance to deal 10x damage", text: () => "5% chance to deal 10x damage" },
    instantKill: { name: "Death Whisper Rune", rarity: 2, flag: true, desc: "1% chance to instantly kill a normal monster", text: () => "1% chance to instantly kill a normal monster" },
    divineLight: { name: "Divine Light Rune", rarity: 3, add: 100, once: true, desc: "Every 3rd attack: +100% damage", text: v => `Every 3rd attack: +${v}% damage` },
    momentum: { name: "Crit Storm Rune", rarity: 2, add: 20, once: true, desc: "3 crits in a row restore 20% HP", text: v => `3 crits in a row restore ${v}% HP` },
    killBlast: { name: "Shockwave Rune", rarity: 4, add: 20, once: true, desc: "Kill: 20% ATK damage to all other enemies", text: v => `Kill: ${v}% ATK damage to all other enemies` },
    elementIgnore: { name: "Void Rune", rarity: 5, flag: true, desc: "Ignore enemy elements", text: () => "Ignore enemy elements" },
    armorStance: { name: "Iron Stance Rune", rarity: 2, flag: true, desc: "While armor is above 0: +20% damage", text: () => "While armor is above 0: +20% damage" },
    armorBreath: { name: "Guardian Breath Rune", rarity: 2, flag: true, desc: "Each attack restores 20% armor", text: () => "Each attack restores 20% armor" },
    bulwark: { name: "Bulwark Rune", rarity: 3, add: 1, desc: "Refill armor when picked", text: () => "Refill armor when picked", onApply: () => { player.armor = getDerivedStats().maxArmor; } },
    lastStand: { name: "Last Stand Rune", rarity: 3, add: 1, desc: "Refill HP when picked", text: () => "Refill HP when picked", onApply: () => { player.hp = getDerivedStats().maxHp; } },
    angelOfDeath: { name: "Angel of Death Rune", rarity: 5, flag: true, desc: "Once per run: revive at full HP", text: () => "Once per run: revive at full HP" },
    hawkEye: { name: "Hawk Eye Rune", rarity: 2, add: 1, once: true, desc: "Attacks never miss", text: () => "Attacks never miss" },
    ironGuard: { name: "Iron Guard Rune", rarity: 2, add: 5, once: true, desc: "Crit restores 5% armor", text: v => `Crit restores ${v}% armor` },
    overflow: { name: "Overflow Rune", rarity: 2, add: 100, once: true, desc: "Overheal damages a random enemy", text: () => "Overheal damages a random enemy" },
    relentless: { name: "Relentless Rune", rarity: 5, flag: true, desc: "Every attack is a crit", text: () => "Every attack is a crit" },
    bloodlust: { name: "Bloodlust Rune", rarity: 3, add: 2, once: true, desc: "Kill: +2% Max HP (from Max HP at stage start)", text: v => `Kill: +${v}% Max HP (from Max HP at stage start)` },
    turnStun: { name: "Stasis Rune", rarity: 2, flag: true, desc: "At the start of every stage: stunned for 5s, +15% ATK for the rest of the map. Stacks every stage", text: () => "At the start of every stage: stunned for 5s, +15% ATK for the rest of the map. Stacks every stage" },
    sameTarget: { name: "Hunter's Mark Rune", rarity: 3, flag: true, desc: "Each hit on the same target: +10% damage, stacking. Restarts when the target dies", text: () => "Each hit on the same target: +10% damage, stacking. Restarts when the target dies" },
    shadowStep: { name: "Shadow Step Rune", rarity: 2, add: 0.5, once: true, desc: "Kill: +0.5 Flee", text: v => `Kill: +${v} Flee` },
    reaper: { name: "Reaper Rune", rarity: 2, add: 10, once: true, desc: "Kill restores 10% HP", text: v => `Kill restores ${v}% HP` },
    fortitude: { name: "Fortitude Rune", rarity: 2, add: 2, once: true, desc: "Crit: 50% chance to add +2% Max HP (from Max HP at stage start)", text: v => `Crit: 50% chance to add +${v}% Max HP (from Max HP at stage start)` },
    glassCannon: { name: "Glass Cannon Rune", rarity: 2, add: 10, once: true, desc: "Max armor 0, +10% crit chance", text: v => `Max armor 0, +${v}% crit chance` },
    runeScholar: { name: "Scholar Rune", rarity: 1, flag: true, desc: "+5% Max HP per rune picked (from Max HP at stage start)", text: () => "+5% Max HP per rune picked (from Max HP at stage start)" },
    runeMastery: { name: "Mastery Rune", rarity: 3, flag: true, desc: "+20% damage for each rune you own", text: () => "+20% damage for each rune you own" },
    giantSlayer: { name: "Giant Slayer Rune", rarity: 3, add: 25, once: true, desc: "+25% damage vs bosses and mini-bosses", text: v => `+${v}% damage vs bosses and mini-bosses` },
    monsterHunter: { name: "Monster Hunter Rune", rarity: 2, add: 50, once: true, desc: "+50% damage vs normal monsters", text: v => `+${v}% damage vs normal monsters` },
    ironFortress: { name: "Iron Fortress Rune", rarity: 5, flag: true, desc: "While armor is above 0: 3x damage", text: () => "While armor is above 0: 3x damage" },
    patientStrike: { name: "Patient Strike Rune", rarity: 1, flag: true, desc: "After a miss: next attack deals 4x damage", text: () => "After a miss: next attack deals 4x damage" },
    twinEvasion: { name: "Twin Shadow Rune", rarity: 1, add: 10, once: true, desc: "2 dodges in a row restore 10% HP", text: v => `2 dodges in a row restore ${v}% HP` },
    tripleDodge: { name: "Triple Vanish Rune", rarity: 5, flag: true, desc: "3 dodges in a row: full heal", text: () => "3 dodges in a row: full heal" },
    lastResort: { name: "Unbroken Streak Rune", rarity: 1, flag: true, desc: "10 hits in a row: full heal", text: () => "10 hits in a row: full heal" },
    counterStrike: { name: "Counter Strike Rune", rarity: 2, add: 125, once: true, desc: "Dodge: hit the attacker for 125% ATK", text: v => `Dodge: hit the attacker for ${v}% ATK` },
    evasiveGuard: { name: "Parry Shield Rune", rarity: 1, add: 10, once: true, desc: "Dodge restores 10% armor", text: v => `Dodge restores ${v}% armor` },
    shieldRecovery: { name: "Shield Mender Rune", rarity: 1, add: 20, once: true, desc: "Miss restores 20% armor", text: v => `Miss restores ${v}% armor` },
    riposte: { name: "Riposte Rune", rarity: 1, flag: true, desc: "Your attack after a dodge is always a crit", text: () => "Your attack after a dodge is always a crit" },
    surgeFocus: { name: "Surge Focus Rune", rarity: 4, add: 40, once: true, desc: "After a crit: next attack +40% crit chance", text: v => `After a crit: next attack +${v}% crit chance` },
    fireBolt: { name: "Fire Bolt Rune", rarity: 1, add: 10, desc: "10% on hit: 4 fire bolts (50% MATK each)", text: v => `${v}% on hit: 4 fire bolts (50% MATK each)` },
    coldBolt: { name: "Ice Bolt Rune", rarity: 1, add: 10, desc: "10% on hit: 4 ice bolts (50% MATK each)", text: v => `${v}% on hit: 4 ice bolts (50% MATK each)` },
    thunderBolt: { name: "Wind Bolt Rune", rarity: 1, add: 10, desc: "10% on hit: 4 wind bolts (50% MATK each)", text: v => `${v}% on hit: 4 wind bolts (50% MATK each)` },
    rockBolt: { name: "Earth Bolt Rune", rarity: 1, add: 10, desc: "10% on hit: 4 earth bolts (50% MATK each)", text: v => `${v}% on hit: 4 earth bolts (50% MATK each)` },
    archerFriendlyFire: { name: "Friendly Fire Rune", rarity: 2, add: 50, once: true, disabled: true, desc: "Archers: 50% chance to hit allies in front", text: () => "Archers: 50% chance to hit allies in front" },
    autoPotion: { name: "Auto Potion Rune", rarity: 1, flag: true, disabled: true, desc: "Drink a potion automatically below 25% HP", text: () => "Drink a potion automatically below 25% HP" },
    potionDamage: { name: "Alchemist's Fury Rune", rarity: 2, add: 50, once: true, disabled: true, desc: "After a potion: +50% damage for 5 sec", text: () => "After a potion: +50% damage for 5 sec" },
    potionStun: { name: "Stun Brew Rune", rarity: 2, flag: true, disabled: true, desc: "After a potion: stun the nearest enemy for 5 sec", text: () => "After a potion: stun the nearest enemy for 5 sec" },
    killStun: { name: "Stun Burst Rune", rarity: 3, flag: true, desc: "Kill: stun all enemies for 2 sec", text: () => "Kill: stun all enemies for 2 sec" },
    freezeTouch: { name: "Freeze Touch Rune", rarity: 1, flag: true, desc: "Hit: 10% chance to freeze the enemy for 2 sec", text: () => "Hit: 10% chance to freeze the enemy for 2 sec" },
    rockCurse: { name: "Rock Curse Rune", rarity: 1, flag: true, desc: "Hit: 10% chance to turn the enemy to rock for 2 sec", text: () => "Hit: 10% chance to turn the enemy to rock for 2 sec" },
    splash: { name: "Splash Rune", rarity: 3, flag: true, desc: "Hit: 20% chance to deal 20% damage to the enemy behind", text: () => "Hit: 20% chance to deal 20% damage to the enemy behind" },
    stunTouch: { name: "Stun Touch Rune", rarity: 1, flag: true, desc: "Hit: 10% chance to stun the enemy for 2 sec", text: () => "Hit: 10% chance to stun the enemy for 2 sec" },
    rangeStun: { name: "Ranged Stun Rune", rarity: 2, flag: true, desc: "Hit: 20% chance to stun a ranged, mage or healer enemy for 2 sec", text: () => "Hit: 20% chance to stun a ranged, mage or healer enemy for 2 sec" },
    critSplash: { name: "Critical Splash Rune", rarity: 2, flag: true, desc: "Crit: 20% of its damage to a random enemy", text: () => "Crit: 20% of its damage to a random enemy" },
    chainStrike: { name: "Chain Strike Rune", rarity: 2, add: 1, disabled: true, desc: "First attack also hits the next enemy", text: () => "First attack also hits the next enemy" },
    sharedDamage: { name: "Shared Pain Rune", rarity: 3, flag: true, desc: "Attacks split damage among all enemies", text: () => "Attacks split damage among all enemies" },
    // ---- Build runes (build: tag). Owning 2 runes of one build doubles how often that build's runes are offered. ----
    // Thorn Guardian: deals damage when hit, scales with DEF
    spikedShell: { name: "Spiked Shell Rune", rarity: 3, add: 40, once: true, build: 'thorn', desc: "Every hit you take reflects 40% of your DEF as damage", text: v => `Every hit you take reflects ${v}% of your DEF as damage` },
    retaliation: { name: "Retaliation Rune", rarity: 4, flag: true, build: 'thorn', desc: "Every 5th hit you take: strike back for 100% ATK + 100% DEF", text: () => "Every 5th hit you take: strike back for 100% ATK + 100% DEF" },
    brambleHeart: { name: "Bramble Heart Rune", rarity: 2, add: 20, once: true, build: 'thorn', desc: "Heal 20% of the damage you reflect", text: v => `Heal ${v}% of the damage you reflect` },
    // Juggernaut: deals damage from Max HP
    titanStrike: { name: "Titan Strike Rune", rarity: 2, add: 3, build: 'jugg', desc: "Each hit deals +3% of your Max HP as bonus damage", text: v => `Each hit deals +${v}% of your Max HP as bonus damage` },
    titanPulse: { name: "Titan's Pulse Rune", rarity: 3, add: 10, once: true, build: 'jugg', desc: "Every 4th attack: 10% of your Max HP as damage to all enemies", text: v => `Every 4th attack: ${v}% of your Max HP as damage to all enemies` },
    bloodPrice: { name: "Blood Price Rune", rarity: 4, flag: true, build: 'jugg', desc: "Each attack costs 2% of your current HP and deals 4x that as bonus damage", text: () => "Each attack costs 2% of your current HP and deals 4x that as bonus damage" },
    // Rune Bleeder: poison and ignite deal a share of the hit that applied them, raised by DEX
    venom: { name: "Venom Rune", rarity: 1, add: 20, build: 'bleed', desc: "20% on hit: poison (20% of the hit each turn for 4 turns; heals 50% less)", text: v => `${v}% on hit: poison (20% of the hit each turn for 4 turns; heals 50% less)` },
    ember: { name: "Ember Rune", rarity: 1, add: 20, build: 'bleed', desc: "20% on hit: ignite (40% of the hit each turn for 2 turns; spreads on death)", text: v => `${v}% on hit: ignite (40% of the hit each turn for 2 turns; spreads on death)` },
    festering: { name: "Festering Rune", rarity: 3, flag: true, build: 'bleed', desc: "+30% damage to poisoned or burning enemies", text: () => "+30% damage to poisoned or burning enemies" },
    // Lucky Gambler: LUK drives big random hits
    jackpot: { name: "Jackpot Rune", rarity: 3, flag: true, build: 'luck', desc: "Each hit: LUK/10 % chance (max 15%) to deal 5x damage", text: () => "Each hit: LUK/10 % chance (max 15%) to deal 5x damage" },
    luckyCrit: { name: "Four-Leaf Rune", rarity: 2, flag: true, build: 'luck', desc: "Crit chance is rolled twice", text: () => "Crit chance is rolled twice" },
    fortune: { name: "Fortune Rune", rarity: 2, flag: true, build: 'luck', desc: "Each crit gives 1 Fortune. At 5 Fortune your next hit deals 4x damage", text: () => "Each crit gives 1 Fortune. At 5 Fortune your next hit deals 4x damage" },
    phantomVeil: { name: "Phantom Veil Rune", rarity: 2, flag: true, disabled: true, desc: "Always dodge the first attack from each enemy", text: () => "Always dodge the first attack from each enemy" }
};

function getRuneOwnedCount(id) {
    return (player.currentRunRunes || []).filter(r => r.id === id).length;
}

function isRuneOffered(id) {
    const def = RUNE_DEFS[id];
    if (!def) return false;
    if (def.disabled) return false;
    if (def.flag || def.once) return getRuneOwnedCount(id) === 0;
    return true;
}

function applyRune(id) {
    const def = RUNE_DEFS[id];
    if (def.flag) player.runes[id] = true;
    else player.runes[id] = (player.runes[id] || 0) + def.add;
    if (stageSummary) {
        stageSummary.runes.push({ rarity: def.rarity, text: `${def.name}: ${typeof def.text === 'function' ? def.text(def.add) : def.desc}` });
    }
    if (def.onApply) def.onApply();
}

// Offer weight: by rarity, doubled for a build the player already owns 2 or more runes of (a run settles into one build)
function runeOfferWeight(id) {
    const def = RUNE_DEFS[id];
    const w = RUNE_RARITY_WEIGHT[def.rarity];
    if (!def.build) return w;
    const owned = (player.currentRunRunes || []).filter(r => RUNE_DEFS[r.id] && RUNE_DEFS[r.id].build === def.build).length;
    return owned >= 2 ? w * 2 : w;
}
// Weighted pick of n runes (no duplicates) from the pool, weighted by rune rarity (and build, see runeOfferWeight)
function pickWeightedRunes(pool, n) {
    const chosen = [];
    const rest = [...pool];
    while (chosen.length < n && rest.length > 0) {
        const total = rest.reduce((s, id) => s + runeOfferWeight(id), 0);
        let r = Math.random() * total;
        let idx = 0;
        for (; idx < rest.length; idx++) {
            r -= runeOfferWeight(rest[idx]);
            if (r < 0) break;
        }
        if (idx >= rest.length) idx = rest.length - 1;
        chosen.push(rest.splice(idx, 1)[0]);
    }
    return chosen;
}

function checkRuneSelectionPrompt(onCompleteCallback) {
    const pool = Object.keys(RUNE_DEFS).filter(isRuneOffered);
    if (pool.length === 0) {
        if (onCompleteCallback) onCompleteCallback();
        return;
    }
    window.runeCallback = onCompleteCallback;
    showRuneChoices(true);
    showRuneGuide();
}

// Shows three random runes. Each map allows 3 refreshes of the offer.
// Each offered rune is one tier higher than the rolled one, when a rune of that tier is available
function upgradeRuneChoice(id, pool, taken) {
    const r = RUNE_DEFS[id].rarity;
    if (r >= 5) return id;
    const cands = pool.filter(x => RUNE_DEFS[x].rarity === r + 1 && !taken.includes(x));
    if (cands.length === 0) return id;
    return cands[Math.floor(Math.random() * cands.length)];
}

// Rune detail text is white. Only the key words are coloured by effect:
// crit yellow, HP/heal green, armor grey, dodge/flee blue, damage orange.
function runeHighlightHtml(text) {
    return escapeHtml(String(text)).replace(
        /\b(crit\w*)\b|\b(armor)\b|\b(dodge\w*|flee\w*)\b|\b(max hp|hp|heal\w*|restore\w*)\b|\b(damage|atk)\b/gi,
        (m, crit, armor, dodge, hp) => {
            const col = crit ? '#facc15' : armor ? '#cbd5e1' : dodge ? '#60a5fa' : hp ? '#4ade80' : '#fb923c';
            return `<span style="color:${col};">${m}</span>`;
        });
}

// The rune pick window is open (set in showRuneChoices, cleared when a rune is picked)
let runePickOpen = false;
// Closing the rune window without picking (backdrop click) ends the pick and the battle carries on
function onRunePickClosed() {
    if (!runePickOpen) return; // closed because a rune was picked
    runePickOpen = false;
    removeRuneGuide();
    const cb = window.runeCallback;
    window.runeCallback = null;
    if (cb) cb();
}
// The rune pick cannot be skipped: clicks outside the window do nothing (a rune must be chosen)

function showRuneChoices(isNew) {
    const pool = Object.keys(RUNE_DEFS).filter(isRuneOffered);
    const choices = pickWeightedRunes(pool, 3).reduce((acc, id) => { acc.push(upgradeRuneChoice(id, pool, acc)); return acc; }, []);
    // Runes acquired this run, shown in the slide-out list on the right edge
    const acquired = player.currentRunRunes || [];
    const acquiredHtml = acquired.map(pr => {
        const def = RUNE_DEFS[pr.id];
        const rarity = def ? def.rarity : 1;
        const detail = def ? thRuneText(pr.id, runeN(pr.id), def.text(runeN(pr.id))) : pr.desc;
        // Acquired runes use the pick card art; the list wraps into rows and scrolls up and down (CSS: .rune-acq-list)
        return `<div class="rune-pick-card rune-acq-card">
                <img class="rune-pick-art" src="assets/combat/runes/bigr${rarity}_q85.webp" alt="">
                <span class="rune-pick-text">
                    <span class="rune-pick-name">${escapeHtml(thRuneName(pr.id, pr.name))}</span>
                    <span class="rune-pick-desc">${runeHighlightHtml(detail)}</span>
                </span>
            </div>`;
    }).join('') || '<div style="color:#cbd5e1; font-size:14px;">No rune acquired yet</div>';
    let html = `<div id="rune-pick-root" class="flex flex-col gap-4">`;
    html += `<div class="rune-pick-row">`; // the three cards stay in one row and scale to the screen (CSS: .rune-pick-row)
    choices.forEach(id => {
        const r = RUNE_DEFS[id];
        const n = getRuneOwnedCount(id);
        const owned = (!r.flag && n > 0) ? ` <span style="color:#fbbf24;">x${n}</span>` : '';
        html += `
            <button onclick="selectRuneChoice('${id}', window.runeCallback)" class="rune-pick-card">
                <img class="rune-pick-art" src="assets/combat/runes/bigr${r.rarity}_q85.webp" alt="">
                <span class="rune-pick-text">
                    <span class="rune-pick-name">${escapeHtml(thRuneName(id, r.name))}${owned}</span>
                    <span class="rune-pick-desc">${runeHighlightHtml(thRuneDesc(id, r.desc))}</span>
                </span>
            </button>`;
    });
    html += `</div>`;
    const refreshCost = runeRefreshCost();
    const adRefresh = runeRefreshUsed === 1; // the second refresh on a map is a watched ad
    const canRefresh = runeRefreshUsed <= 1 || (player.diamonds || 0) >= refreshCost;
    const refreshLabel = runeRefreshUsed === 0 ? '↻ Refresh (free)'
        : adRefresh ? '▶ Watch ad to refresh'
        : `↻ Refresh · <img src="assets/icons/diamondiconsmall_q85.webp" alt="" style="width:14px;height:14px;display:inline-block;vertical-align:-2px"> ${refreshCost}`;
    html += `<button id="rune-refresh-btn" onclick="refreshRuneChoices()" ${canRefresh ? '' : 'disabled'} class="mx-auto w-72 py-2 border border-slate-700 rounded-xl text-xs font-bold ${canRefresh ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer' : 'bg-slate-900 text-slate-600 cursor-not-allowed'} transition">${refreshLabel}</button>`;
    // Edge tab on the right side of the window: opens the list of runes acquired
    html += `<button id="rune-acq-tab" onclick="toggleRuneAcquired(true)">Runes (${acquired.length})</button>`;
    // Slide-out list of acquired runes, overlaying the pick window
    html += `<div id="rune-acq-panel" style="display:flex; flex-direction:column; gap:12px;">
            <div class="rune-acq-head"><span>Runes acquired (${acquired.length})</span><button onclick="toggleRuneAcquired(false)" class="rune-acq-close">×</button></div>
            <div class="rune-acq-list">${acquiredHtml}</div>
        </div></div>`;
    if (isNew) {
        runePickOpen = true;
        showModal("Rune Blessing", "", html, onRunePickClosed);
        scheduleVipAutoRune(choices);
    } else {
        const area = document.getElementById('modal-content-area');
        if (area) area.innerHTML = html;
    }
}

// Opens or closes the slide-out list of acquired runes over the rune pick window
function toggleRuneAcquired(open) {
    const panel = document.getElementById('rune-acq-panel');
    if (panel) panel.classList.toggle('open', !!open);
}

function refreshRuneChoices() {
    if (runeAdTimer) return; // an ad is already playing
    // The first refresh on a map is free
    if (runeRefreshUsed === 0) {
        runeRefreshUsed++;
        updateUI();
        saveGame();
        showRuneChoices(false);
        return;
    }
    // The second refresh: watch an ad (placeholder: a short countdown, no real ad SDK yet)
    if (runeRefreshUsed === 1) { watchRuneRefreshAd(); return; }
    const cost = runeRefreshCost();
    if ((player.diamonds || 0) < cost) { diamondShortPopup(); return; }
    player.diamonds -= cost;
    runeRefreshUsed++;
    updateUI();
    saveGame();
    showRuneChoices(false);
}

// Rewarded ad (js/rewarded-ad.js), then the offer is refreshed for free
const RUNE_AD_SECONDS = 5;
function watchRuneRefreshAd() {
    const setBtn = (text) => {
        const btn = document.getElementById('rune-refresh-btn');
        if (btn) { btn.disabled = true; btn.textContent = text; }
    };
    runeAdTimer = playRewardedAd('rune-refresh', RUNE_AD_SECONDS, (left, stop) => {
        // The pick window was closed during the ad: stop without refreshing
        if (!runePickOpen) { stop(); runeAdTimer = null; return; }
        setBtn(`▶ Watching ad… ${left}s`);
    }, () => {
        runeAdTimer = null;
        runeRefreshUsed++;
        updateUI();
        saveGame();
        showRuneChoices(false);
    }, () => {
        // No ad (Android app): the button can be tapped again
        runeAdTimer = null;
        const btn = document.getElementById('rune-refresh-btn');
        if (btn) { btn.disabled = false; btn.textContent = '▶ Watch ad to refresh'; }
    });
}

function selectRuneChoice(runeId, callback) {
    if (!isRuneOffered(runeId)) return;
    runePickOpen = false; // a picked rune closes the window; the backdrop close does not apply
    removeRuneGuide();
    const def = RUNE_DEFS[runeId];
    applyRune(runeId);
    if (!player.currentRunRunes) player.currentRunRunes = [];
    player.currentRunRunes.push({ id: runeId, name: def.name, desc: def.desc });
    logMessage(`[Rune Blessing] Acquired ${thRuneName(runeId, def.name)}: ${thRuneDesc(runeId, def.desc)}`, 'levelup');

    closeModal();
    updateUI();
    saveGame();
    if (callback) callback();
}

// ---------- EXPEDITION SETUP ----------
function startExpedition(mode, opts = {}) {
    armorBrokenThisMap = false; // a new map gets its first Armor Break again
    towerParty = null; // only the Warded Tower sets a party
    // Which map this run is on (used to show the first-visit cover once per map)
    window.combatMapKey = mode === 'campaign' ? (opts.final ? 'final' : (document.getElementById('campaign-map-select')?.value || 'campaign')) : mode;
    if (mode === 'campaign' && typeof guideIntroDone === 'function') guideIntroDone(); // first campaign run ends the intro guide
    if (mode === 'campaign' && opts.final && !isFinalMapUnlocked()) {
        floatFailAt("Locked");
        return;
    }
    if (mode === 'campaign' && !opts.final) {
        const selectEl = document.getElementById('campaign-map-select');
        const mapKey = selectEl ? selectEl.value : 'fire:map1';
        const [cpk, cmk] = mapKey.split(':');
        const mapObj = (typeof GAME_DATA !== 'undefined' && GAME_DATA.paths && GAME_DATA.paths[cpk]) ? GAME_DATA.paths[cpk].maps[cmk] : null;
        if (!mapObj) {
            floatFailAt("Map data is not loaded");
            return;
        }
        if (!isMapUnlocked(mapKey)) {
            floatFailAt("Clear the previous map first");
            return;
        }
    }
    if ((mode === 'daily' || mode === 'event') && typeof GAME_DATA === 'undefined') {
        floatFailAt("Map data is not loaded");
        return;
    }
    // Campaign runs cost 1 stamina (js/stamina.js); with none left the refill window opens instead
    if (mode === 'campaign' && typeof staminaSpendCampaign === 'function' && !staminaSpendCampaign()) return;

    resetMapRunes();
    player.currentRunRunes = [];
    player.mhpCarry = 1;                 // Max HP bonus carried over from earlier stages of this run
    player.mhpStart = maxHpCounts();     // counters at the start of the current stage
    player.angelUsedThisRun = false;
    currentMode = mode;
    document.getElementById('view-combat')?.classList.toggle('tower-mode', mode === 'tower'); // Tower: HP and armor bars sit lower
    currentEvent = mode === 'event' ? opts.kind : null;
    currentEventMapKey = mode === 'event' ? opts.mapKey : null;
    currentPath = null;
    attackCount = 0;
    stageClearing = false;
    const derived = getDerivedStats();
    player.hp = derived.maxHp;
    player.armor = derived.maxArmor;

    const tagEl = document.getElementById('node-mode-tag');
    const titleEl = document.getElementById('node-title');

    if (mode === 'campaign' && opts.final) {
        currentPath = 'final';
        activeMap = GAME_DATA.maps.finalMap;
        currentStage = 1;
        maxStages = activeMap.campaignStages;
        if (tagEl) tagEl.innerText = "Final Map";
        if (titleEl) titleEl.innerText = `${activeMap.title} — Stage ${currentStage} / ${maxStages}`;
        logMessage(`[Expedition] Entering ${activeMap.title}. The Void Colossus awaits.`, 'winlose');
    } else if (mode === 'campaign') {
        const [cpk2, cmk2] = document.getElementById('campaign-map-select').value.split(':');
        currentPath = cpk2;
        activeMap = GAME_DATA.paths[cpk2].maps[cmk2];
        currentStage = 1;
        maxStages = activeMap.maxStages || 11;
        if (tagEl) tagEl.innerText = "Campaign Mode";
        if (titleEl) titleEl.innerText = `${activeMap.title} — Stage ${currentStage} / ${maxStages}`;
        logMessage(`[Expedition] Entering ${activeMap.title} (Campaign)...`, 'winlose');
    } else if (mode === 'event') {
        const cfg = EVENT_CONFIG[opts.kind];
        activeMap = buildEventMap(opts.kind, opts.mapKey);
        currentStage = 1;
        maxStages = activeMap.maxStages;
        if (tagEl) tagEl.innerText = cfg.name;
        if (titleEl) titleEl.innerText = `${activeMap.title} — Stage ${currentStage} / ${maxStages}`;
        logMessage(`[Event] ${cfg.name}: entering ${activeMap.title}.`, 'winlose');
    } else if (mode === 'tower') {
        activeMap = buildTowerMap();
        const towerTeamIds = (towerPendingIds || []).slice(); // friends who came, shown on the leaderboard
        setupTowerParty();
        towerTimerStart();
        // Only Normal runs go to the leaderboard (the server keeps that clock); Hard and Hell are not reported
        if (towerParty && towerParty.diff && towerParty.diff !== 'normal') { if (typeof towerRunPromise !== 'undefined') towerRunPromise = null; }
        else if (typeof startTowerRun === 'function') startTowerRun(towerTeamIds);
        currentStage = 1;
        maxStages = TOWER_FLOORS;
        if (tagEl) tagEl.innerText = "Warded Tower";
        if (titleEl) titleEl.innerText = `Warded Tower — Floor ${currentStage} / ${maxStages}`;
        logMessage(`[Tower] Entering the Warded Tower. Clear each floor to earn its rewards.`, 'winlose');
    } else if (mode === 'daily') {
        activeMap = { title: "Daily Challenge", dropKey: 'map1', maxStages: DAILY_TOTAL_STAGES, enemies: [], boss: null };
        currentStage = 1;
        maxStages = DAILY_TOTAL_STAGES;
        if (tagEl) tagEl.innerText = "Daily Challenge";
        if (titleEl) titleEl.innerText = `Daily Challenge — Stage ${currentStage} / ${maxStages}`;
        logMessage(`[Daily] Daily Challenge started. Your level, skills and gear have no effect here.`, 'winlose');
    } else if (mode === 'voidtest') {
        // Void Test Map: one stage with 6 monsters, free access (test)
        activeMap = { title: "Void Test Map", dropKey: 'map1', maxStages: 1, levelReq: 99, enemies: (GAME_DATA.maps.map1.enemies || []).map(t => ({ ...t })) };
        currentStage = 1;
        maxStages = 1;
        if (tagEl) tagEl.innerText = "Void Test (Free)";
        if (titleEl) titleEl.innerText = `${activeMap.title} — Stage ${currentStage} / ${maxStages}`;
        logMessage(`[Expedition] Entering the Void Test Map (free test).`, 'winlose');
    } else if (mode === 'bossmap') {
        // Boss Gauntlet: every stage is a boss, one per level from 1 to 99
        activeMap = { title: "Boss Gauntlet", dropKey: 'map99', maxStages: 99, levelReq: 1, enemies: [] };
        currentStage = 1;
        maxStages = 99;
        if (tagEl) tagEl.innerText = "Boss Gauntlet";
        if (titleEl) titleEl.innerText = `${activeMap.title} — Stage ${currentStage} / ${maxStages} (Boss)`;
        logMessage(`[Expedition] Entering the Boss Gauntlet. Every stage is a boss.`, 'winlose');
    } else {
        activeMap = {
            title: "Endless Void Tower (Test)",
            dropKey: 'map50',
            maxStages: 999,
            enemies: (typeof GAME_DATA !== 'undefined' && GAME_DATA.maps?.map1?.enemies) ? [...GAME_DATA.maps.map1.enemies] : [{ name: "Shadow Slime", hp: 80, maxHp: 80, atkMin: 12, atkMax: 18, hit: 110, flee: 100, baseExp: 50, jobExp: 35, gold: 80 }],
            boss: { name: "Void Lord", hp: 1500, maxHp: 1500, atkMin: 50, atkMax: 80, hit: 150, flee: 130, baseExp: 500, jobExp: 400, gold: 1000, isBoss: true }
        };
        currentStage = 1;
        maxStages = 999;
        if (tagEl) tagEl.innerText = "Endless Mode (Test)";
        if (titleEl) titleEl.innerText = `Void Tower — Wave ${currentStage}`;
        logMessage(`[Expedition] Entering Endless Void Tower...`, 'winlose');
    }

    switchView('combat');
    document.getElementById('combat-player-sprite')?.classList.remove('player-fall'); // back up for a new battle
    if (typeof combatPlayerDeadAt !== 'undefined') combatPlayerDeadAt = 0; // alive again
    if (typeof combatPlayerFalling !== 'undefined' && combatPlayerFalling) { // a fall cut short by leaving the battle
        combatPlayerFalling = false;
        const sp = document.getElementById('combat-player-sprite');
        sp?.getAnimations().forEach(a => { if (!(a instanceof CSSAnimation)) a.cancel(); });
        if (sp) { sp.style.transform = ''; sp.style.transformOrigin = ''; }
    }
    player.inCombat = true;
    stageSummary = newStageSummary(currentStage);
    runeRefreshUsed = 0;
    combatPaused = false;
    updatePauseButton();
    monsterOpenerRound = true;
    // Black covers (first visit and boss fades) go first; monsters and timers start after them
    if (isBossStage()) stageFadeIn(); else stageFadeSet(0, 400);
    const startSid = combatSessionId;
    whenCombatCoversClear(() => {
        if (startSid !== combatSessionId) return; // left combat while the cover was up
        const begin = () => {
            if (startSid !== combatSessionId) return;
            spawnStageMonsters();
            stopCombatTimers(); combatRunId++;
            startCombatTimers(getDerivedStats()); // fresh stats: a rune picked just now counts
        };
        // Daily Challenge: pick a rune before stage 1 too (the others come after each cleared stage).
        // The battle music starts with that first rune pick.
        if (mode === 'daily') { setMusicTrack(isBossStage() ? 'boss' : 'battle'); checkRuneSelectionPrompt(begin); }
        else begin();
    });
}

// ---------- STAGE / BOSS ----------
function isMiniBossStage() {
    return (currentMode === 'campaign' || currentMode === 'event') && !!(activeMap && activeMap.miniBoss) && currentStage === ((activeMap && activeMap.miniStage) || 7) && currentStage !== maxStages;
}

// Rune offers on campaign and event maps: after stages 1, 3, 6, 10, 15, 20, 25, 30, then every 5th stage
const CAMPAIGN_RUNE_STAGES = [1, 3, 6, 10, 15, 20, 25, 30];
function isRuneStage(stage) {
    return CAMPAIGN_RUNE_STAGES.includes(stage) || (stage > 30 && stage % 5 === 0);
}

// True when clearing this stage opens a rune pick in the current mode
function isRuneDueAfter(stage) {
    if (currentMode === 'daily') return true; // Daily Challenge: a rune pick before every stage (stage 1's is at the start)
    if (currentMode === 'endless') return stage % 4 === 0;
    return (currentMode === 'campaign' || currentMode === 'event' || currentMode === 'tower') && isRuneStage(stage);
}

// Progress toward the next rune pick. Computed from the current stage, so it resets every map.
function runeProgressInfo() {
    let next = null;
    for (let s = currentStage; s < maxStages && s <= currentStage + 500; s++) {
        if (isRuneDueAfter(s)) { next = s; break; }
    }
    if (next === null) return null;
    let prev = 0;
    for (let s = currentStage - 1; s >= 1; s--) {
        if (isRuneDueAfter(s)) { prev = s; break; }
    }
    const gap = next - prev;
    const remaining = next - currentStage + 1;
    return { remaining, pct: Math.max(0, Math.min(100, Math.round((1 - remaining / gap) * 100))) };
}

// Resurrection Potion auto-use on/off (default on)
function toggleResurrectionUse() {
    if (player.resurrectionOn === false && (player.resurrectionPotions || 0) <= 0) {
        // Nothing to revive with: stay off and say why
        logMessage('[Resurrection] No Resurrection Potion left. Buy one in the shop or get one from mail.', 'winlose');
        showCombatText('#combat-elixir-btn', 'NO POTION', 'miss');
        updateUI();
        return;
    }
    player.resurrectionOn = player.resurrectionOn === false;
    updateUI();
    // Floating toast on the button: green "Resurrection ON" or red "Resurrection OFF"
    const on = player.resurrectionOn !== false;
    showCombatText('#combat-elixir-btn', on ? 'Resurrection ON' : 'Resurrection OFF', on ? 'heal' : 'resoff');
}

// ---------- FINAL MAP (Lv 110) ----------
// Unlocked after Map Lv. 90 is cleared on all four paths (Map Lv. 99 is no longer a path map). 25 stages: odd stages are monsters, even stages are bosses, stage 25 is the final boss.
const FINAL_PATH_KEYS = ['fire', 'water', 'earth', 'wind'];
const FINAL_BOSS_MULT = 1.2;
const FINAL_STAGE_LEVELS = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99, 99];
const FINAL_LEVEL_MAPS = { 1: 'map1', 10: 'map10', 20: 'map20', 30: 'map30', 40: 'map40', 50: 'map50', 60: 'map60', 70: 'map70', 80: 'map80', 90: 'map90', 99: 'map99' };

function isFinalMapUnlocked() {
    return FINAL_PATH_KEYS.every(pk => !!(player.clearedMaps && player.clearedMaps[`${pk}:map90`]));
}

function finalStageLevel(stage) {
    const idx = Math.min(Math.floor((stage - 1) / 2), FINAL_STAGE_LEVELS.length - 1);
    return FINAL_STAGE_LEVELS[idx];
}

function finalMonsterPool(level) {
    const m = GAME_DATA.maps[FINAL_LEVEL_MAPS[level]];
    return m.enemies;
}

// Monster strength across the 25 final stages: grows by 4% per stage (stage 25 = x1.96)
function finalStageMult(stage) {
    return 1; // no stage scaling in campaign; the final map's level comes from its map pool
}

function spawnFinalStage() {
    const mult = finalStageMult(currentStage);
    // The final boss stage gets a darker vignette (CSS: #combat-stage.final-stage)
    const stageEl = document.getElementById('combat-stage');
    if (stageEl) stageEl.classList.toggle('final-stage', currentStage === maxStages);
    if (currentStage === maxStages) {
        const boss = makeBoss(curveBoss(MONSTERS_DATA.voidColossus, 99)); // final boss (Void Colossus): top of the level curve, then FINAL_BOSS_MULT
        const up = v => Math.floor(v * FINAL_BOSS_MULT);
        const finalBoss = { ...boss, hp: up(boss.hp), maxHp: up(boss.maxHp), atkMin: up(boss.atkMin), atkMax: up(boss.atkMax), isFinalBoss: true };
        const escorts = [
            makeUnit(levelScaled(BASE_15.haloPriest, 100), mult),
            makeUnit(levelScaled(BASE_15.frostArcher, 100), mult),
            { ...makeUnit(levelScaled(BASE_15.jotunFrostMage, 100), mult), element: 'water' },
            { ...makeUnit(levelScaled(BASE_15.helStoneMage, 100), mult), element: 'earth' }
        ];
        monstersList = [finalBoss, ...escorts];
        logMessage(`[Final Boss] ${finalBoss.name} appears with its escort!`, 'winlose');
        return;
    }
    const level = finalStageLevel(currentStage);
    if (currentStage % 2 === 0) {
        const boss = makeBoss(GAME_DATA.maps[FINAL_LEVEL_MAPS[level]].boss);
        monstersList = [boss];
        logMessage(`[Boss] ${boss.name} (Lv ${level}) appears!`, 'winlose');
        return;
    }
    const pool = finalMonsterPool(level);
    const [lo, hi] = campaignCountRange();
    const count = randomInRange(lo, hi);
    monstersList = [];
    for (let i = 0; i < count; i++) monstersList.push(makeUnit(levelScaled(pool[Math.floor(Math.random() * pool.length)], level), mult));
}

function isBossStage() {
    if (currentMode === 'bossmap') return true;
    if (activeMap && activeMap.finalMap) return currentStage % 2 === 0 || currentStage === maxStages;
    if (currentMode === 'tower') return TOWER_BOSS_FLOORS.includes(currentStage);
    if (currentMode === 'campaign' || currentMode === 'event') return !!(activeMap && activeMap.boss) && currentStage === maxStages;
    if (currentMode === 'daily') return DAILY_BOSS_STAGES.includes(currentStage);
    return false;
}

function getBossTemplate() {
    if (currentMode === 'bossmap') {
        // A boss picked on the Events page fights every stage; 'all' cycles through every map's boss
        if (bossGauntletPick !== 'all' && GAME_DATA.maps[bossGauntletPick]?.boss) return curveBoss(GAME_DATA.maps[bossGauntletPick].boss, currentStage);
        // Boss Gauntlet: stage N uses a boss scaled to level N, cycling through the map bosses
        const pool = Object.values(GAME_DATA.maps).map(m => m.boss).filter(Boolean);
        return curveBoss(pool[(currentStage - 1) % pool.length], currentStage);
    }
    if (currentMode === 'campaign' || currentMode === 'event' || currentMode === 'tower') return activeMap.boss;
    const key = ['map1', 'map10', 'map20'][Math.floor(currentStage / 10) - 1];
    return GAME_DATA.maps[key].boss;
}

function getDailyEnemyPool() {
    const key = ['map1', 'map10', 'map20', 'map30'][Math.min(3, Math.floor((currentStage - 1) / 10))];
    const lv = GAME_DATA.maps[key].levelReq;
    return GAME_DATA.maps[key].enemies.map(t => levelScaled(t, lv));
}

// Bosses are stronger than their template and use the boss skills in monsterAct()
function makeBoss(t) {
    return {
        ...t,
        ...combatHitFlee(t),
        hp: Math.floor(t.hp * (t.bossHpMult || BOSS_HP_MULT) * bossLevelHpCut()),
        maxHp: Math.floor(t.maxHp * (t.bossHpMult || BOSS_HP_MULT) * bossLevelHpCut()),
        atkMin: Math.floor(t.atkMin * BOSS_ATK_MULT),
        atkMax: Math.floor(t.atkMax * BOSS_ATK_MULT),
        isBoss: true, rewarded: false, ailments: {}, attackCount: 0, enraged: false,
        // Elemental Support: only on a campaign path whose element matches the boss's element.
        // Cast at the start of the boss stage; element effects x2 for its hits and when it is hit
        elemSupport: bossElementSupportOn(t)
    };
}
function bossElementSupportOn(t) {
    if (currentMode !== 'campaign' || !t || !t.element) return false;
    const pathEl = CAMPAIGN_PATHS[currentPath] && CAMPAIGN_PATHS[currentPath].element;
    return !!pathEl && pathEl === t.element;
}
// Elemental Support doubles the effect of an element: x1.5 becomes x2, x0.5 becomes x0 -> kept at 10% so a fight
// can always end (a same-element hit, x0.25, also stays at 10%)
function supportedElemMult(mult, m) {
    if (!m || !m.elemSupport) return mult;
    return Math.max(0.1, 1 + (mult - 1) * 2);
}

// Black cover over the combat scene: mini boss and boss stages fade in from black and fade out to black
function stageFadeSet(opacity, ms) {
    const el = document.getElementById('stage-fade');
    if (!el) return;
    el.style.transition = `opacity ${ms}ms ease`;
    el.style.opacity = String(opacity);
}
function stageFadeIn(ms = 900) {
    const el = document.getElementById('stage-fade');
    if (!el) return;
    el.style.transition = 'none';
    el.style.opacity = '1';
    void el.offsetWidth; // apply the black frame before the fade starts
    stageFadeSet(0, ms);
}

// True while a black cover is still over the scene: the first-visit map cover or a mini boss / boss fade
function combatCoverShowing() {
    const cover = document.getElementById('map-cover');
    const fade = document.getElementById('stage-fade');
    const op = el => (el ? parseFloat(getComputedStyle(el).opacity) || 0 : 0);
    return (!!cover && (cover.classList.contains('show') || op(cover) > 0.01)) || op(fade) > 0.01;
}
// Runs fn once the black covers are gone (capped at 6 s so the battle can never hang)
function whenCombatCoversClear(fn) {
    const started = Date.now();
    const tick = () => {
        if (!combatCoverShowing() || Date.now() - started > 6000) fn();
        else setTimeout(tick, 40);
    };
    tick();
}

function spawnStageMonsters() {
    if (typeof cancelBossIntro === 'function') cancelBossIntro(); // a running intro never carries into a new stage
    const stageEl = document.getElementById('combat-stage');
    if (stageEl) stageEl.classList.remove('final-stage');
    // Vignette strength follows the stage: stronger on mini boss and boss stages
    const bossLike = isBossStage();
    const miniLike = !bossLike && isMiniBossStage();
    if (stageEl) {
        stageEl.classList.toggle('boss-stage', bossLike);
        stageEl.classList.toggle('mini-stage', miniLike);
    }
    // A new stage starts: fold the Max HP gained last stage into the carried bonus,
    // so later gains are a % of the Max HP at this stage's start
    player.mhpCarry = (player.mhpCarry || 1) * (1 + stageMaxHpAdd());
    player.mhpStart = maxHpCounts();
    isFirstHitOfBattle = true;
    battlePlayerHits = 0;
    battleFirstDamageTaken = false;
    critStreak = 0;
    stageRuneUses = { fullHeal: 0, fullArmor: 0 };
    playerDebuffs = { curseUntil: 0, frost: 0, stun: 0 };
    playerStunUntil = 0;
    // Background music: boss stage or normal stage
    setMusicTrack(isBossStage() ? 'boss' : 'battle');
    // Stasis Rune: the player is stunned for 5 seconds at the start of every stage
    if (runeN('turnStun') > 0) stasisAtkPct += 15; // stacks every stage and lasts for the whole map (reset in resetMapRunes)
    if (runeN('turnStun') > 0) { const ms = 5000 / combatSpeedMult(); playerStunUntil = Date.now() + ms; logMessage(`[Stasis] You are stunned for ${(ms / 1000).toFixed(1)} seconds`, 'winlose'); } // battle speed shortens it
    playerTimedDebuffs = {};
    playerAspdToggle = false;
    const derived = getDerivedStats();
    monstersList = [];
    const dailyScale = currentMode === 'daily' ? 0.7 : currentMode === 'tower' ? towerFloorMult(currentStage) : 1;
    const powerScale = dailyScale * (currentMode === 'daily' ? dailyStageGrowth(currentStage) : 1); // HP and ATK only
    const scaled = (m) => ({
        ...m,
        hp: Math.floor(m.hp * powerScale),
        maxHp: Math.floor(m.maxHp * powerScale),
        atkMin: Math.floor(m.atkMin * powerScale),
        atkMax: Math.floor(m.atkMax * powerScale),
        hit: Math.floor(m.hit * dailyScale),
        flee: Math.floor(m.flee * dailyScale)
    });

    if (activeMap && activeMap.finalMap) {
        spawnFinalStage();
    } else if (isMiniBossStage()) {
        const mini = { ...activeMap.miniBoss, ...combatHitFlee(activeMap.miniBoss), rewarded: false, ailments: {}, isMiniBoss: true, lineupSlot: BOSS_LINEUP_SLOT };
        monstersList.push(mini);
        logMessage(`[Mini Boss] ${mini.name} appears!`, 'winlose');
        if (typeof showBossBalloon === 'function') showBossBalloon('Mini Boss appeared!');
    } else if (isBossStage()) {
        const boss = makeBoss(getBossTemplate());
        // Every boss starts at full HP
        monstersList.push(dailyScale === 1 ? boss : scaled(boss));
        monstersList[0].lineupSlot = BOSS_LINEUP_SLOT; // boss stands in the 3rd lineup slot
        if (currentMode === 'campaign' || currentMode === 'event') addBossSupport(monstersList[0]);
        // Boss intro name card (js/boss-intro.js) replaces the "Boss appeared!" balloon; it starts once the boss is drawn
        if (typeof playBossIntro === 'function') { const b0 = monstersList[0]; setTimeout(() => { if (monstersList[0] === b0) playBossIntro(b0); }, 60); }
        else if (typeof showBossBalloon === 'function') showBossBalloon('Boss appeared!');
        const uniqueTxt = bossUniqueSkillText(boss) ? bossUniqueSkillText(boss) + ', ' : '';
        const supportTxt = boss.elemSupport ? 'Elemental Support (element effects x2), ' : '';
        logMessage(`[Boss] ${boss.name} appears! Skills: ${uniqueTxt}${supportTxt}Enrage (below 35% HP, +50% ATK), ${boss.noHeavyStrike ? '' : 'Heavy Strike (every 4th attack, x2 damage), '}Regeneration (1.5% HP per turn).`, 'winlose');
        if (boss.elemSupport) {
            logMessage(`[Boss Skill] ${boss.name} casts Elemental Support! Element effects are doubled for its hits and when it is hit, until the map ends.`, 'winlose');
            setTimeout(() => { if (typeof showBossBalloon === 'function' && monstersList[0] === boss) showBossBalloon('Elemental Support! Element effects x2'); }, 3200);
        }
    } else if ((currentMode === 'campaign' || currentMode === 'event' || currentMode === 'tower') && activeMap && activeMap.enemies && activeMap.enemies.length > 0) {
        spawnWaveFromSet(dailyScale, scaled);
    } else {
        const pool = currentMode === 'daily' ? getDailyEnemyPool() : currentMode === 'endless' ? [MONSTERS_DATA.slime] : (activeMap && activeMap.enemies) || [];
        if (pool.length > 0) {
            const count = currentMode === 'endless' ? 1 : currentMode === 'voidtest' ? 6 : currentMode === 'daily' ? randomInRange(...dailyCountRange()) : Math.min(activeMap && activeMap.levelReq === 1 ? 3 : 6, Math.floor(Math.random() * 5) + 2);
            const mult = currentMode === 'endless' ? 1 : stageMultiplier(); // Void Tower: one level 1 slime per stage
            for (let i = 0; i < count; i++) {
                let picked = pool[Math.floor(Math.random() * pool.length)];
                if (roleOf(picked) === 'tank' && monstersList.filter(x => roleOf(x) === 'tank').length >= tankCapHere()) picked = pickUnitNoTank(pool);
                const template = (currentMode === 'daily' || currentMode === 'endless') ? picked : levelScaled(picked, activeMap && activeMap.levelReq); // Void Tower keeps its raw lv 1 slime
                const base = {
                    ...template,
                    hp: Math.floor(template.hp * mult),
                    maxHp: Math.floor(template.maxHp * mult),
                    atkMin: Math.floor(template.atkMin * mult * tankDamageMult(template)),
                    atkMax: Math.floor(template.atkMax * mult * tankDamageMult(template)),
                    hit: combatHitFlee(template).hit,
                    flee: combatHitFlee(template).flee,
                    isBoss: false,
                    rewarded: false,
                    ailments: {}
                };
                monstersList.push(dailyScale === 1 ? base : scaled(base));
            }
        }
    }
    if (currentMode === 'tower') towerSetSixMonsters();
    // Tanks stand in the first positions (the front) whenever they are in the stage
    monstersList.sort((a, b) => (roleOf(a) === 'tank' ? 0 : 1) - (roleOf(b) === 'tank' ? 0 : 1));
    updateUI();
}

// ---------- WAVES, ROLES AND SUPPORT ----------
// Player debuffs caused by enemy spells: curseUntil = time (ms) the curse ends; frost = turns left
let playerDebuffs = { curseUntil: 0, frost: 0, stun: 0 };
// Player stun from tank attacks: the time (ms) until which the player cannot attack
let playerStunUntil = 0;
let stasisAtkPct = 0; // Stasis Rune: ATK bonus (%) for the map run (+15 each stage, reset when the run ends)
// Timed debuffs on the player from boss skills: { atk | hit | flee | aspd: { until, pct } }
let playerTimedDebuffs = {};
let playerAspdToggle = false; // Devour: every other player attack tick is skipped while ASPD is down
let combatRunId = 0; // delayed boss effects from an earlier fight do nothing
const BOSS_UNIQUE_SKILL = { M008: 'magmaRoar', M012: 'sandstorm', M016: 'undertow', M020: 'ashFeathers', M024: 'devour', M049: 'iceShield', M062: 'lightningSpear', M075: 'swordSweep', M088: 'raiseDead', M104: 'voidPull' };
// Short text for each unique skill, shown in the "boss appears" log line
const BOSS_SKILL_TEXT = {
    magmaRoar: 'Magma Roar (every 5th attack, x2 damage and ATK -25% for 5s)',
    sandstorm: 'Sandstorm (every 5th attack, HIT -30% for 5s)',
    undertow: 'Undertow (every 5th attack, heals from its hits for 5s)',
    ashFeathers: 'Ash Feathers (every 5th attack, FLEE -30% for 5s)',
    devour: 'Devour (every 5th attack, ASPD -50% for 5s)',
    iceShield: 'Ice Shield (every 5s, blocks 20% of the next hit)',
    lightningSpear: 'Lightning Spear (ignores armor, 20% chance to stun 2s)',
    swordSweep: 'Sword Sweep (every 3rd attack strikes twice)',
    raiseDead: 'Raise Dead (every 6th attack, a fallen monster rises at 30% HP)',
    voidPull: 'Void Pull (every 4th attack, -5% max HP per second for 3s)'
};
function bossUniqueSkillText(m) {
    if (BOSS_SKILL_TEXT[BOSS_UNIQUE_SKILL[m.id]]) return BOSS_SKILL_TEXT[BOSS_UNIQUE_SKILL[m.id]];
    if (m.splitOnDeath) return `Split (splits into ${m.splitOnDeath} slimes when it dies)`;
    return '';
}
function applyPlayerDebuff(kind, pct, ms) { playerTimedDebuffs[kind] = { until: Date.now() + ms, pct }; }
function playerDebuffPct(kind) { const d = playerTimedDebuffs[kind]; return d && Date.now() < d.until ? d.pct : 0; }

const SPELL_DEFS = {
    fireBolt:    { label: "Fire Bolt",    mult: 1.2 },
    rockBolt:   { label: "Rock Bolt",   mult: 1.0 },
    rockCurse:  { label: "Rock Curse",  mult: 0.6 },
    iceBolt:     { label: "Ice Bolt",     mult: 1.0 },
    freezeTouch:  { label: "Freeze Touch",  mult: 0.6 },
    thunderBolt: { label: "Thunder Bolt", mult: 1.3 }
};
// Mage type -> spells it can use (one is picked when the mage spawns)
const MAGE_SPELLS = {
    fire:  ['fireBolt'],
    earth: ['rockBolt', 'rockCurse'],
    ice:   ['iceBolt', 'freezeTouch'],
    wind:  ['thunderBolt']
};

function roleOf(m) {
    return m.role || (m.isRanged ? 'range' : 'melee');
}

// Picks a monster of the wanted role. Falls back to a close role if the map has none of it.
function pickUnit(pool, role) {
    const fallback = { melee: ['melee', 'tank'], tank: ['tank', 'melee'], range: ['range'], healer: ['healer', 'range'], mage: ['mage', 'range', 'melee'] };
    for (const r of (fallback[role] || [role])) {
        const list = pool.filter(m => roleOf(m) === r);
        if (list.length > 0) return list[Math.floor(Math.random() * list.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
}
// Tanks per stage by map level: level 1 maps have none, level 10 has at most 1, all other levels at most 2.
// Tanks always stand at the front (see the sort at the end of spawnStageMonsters).
function maxTanksForLevel(lv) {
    if (lv <= 1) return 0;
    if (lv === 10) return 1;
    return 2;
}
// The tank cap for the stage being spawned. Daily Challenge uses the level of the map its stage draws from.
function tankCapHere() {
    if (currentMode === 'daily') {
        const key = ['map1', 'map10', 'map20', 'map30'][Math.min(3, Math.floor((currentStage - 1) / 10))];
        return maxTanksForLevel(GAME_DATA.maps[key].levelReq);
    }
    if (activeMap && activeMap.levelReq) return maxTanksForLevel(activeMap.levelReq);
    return 2;
}
// Daily Challenge monsters per stage: stages 1-10 have 1-4, 12-20 have 3-5, 22-30 have 4-6 (boss stages are only the boss)
// Daily Challenge curve: after stage 11, monster HP and ATK grow 3% per stage (stage 21 x1.3, stage 31 x1.6)
const DAILY_GROWTH_AFTER = 11;
const DAILY_GROWTH_PER_STAGE = 0.03;
function dailyStageGrowth(stage) {
    return 1 + Math.max(0, stage - DAILY_GROWTH_AFTER) * DAILY_GROWTH_PER_STAGE;
}
function dailyCountRange() {
    if (currentStage <= 10) return [1, 4];
    if (currentStage <= 20) return [3, 5];
    return [4, 6];
}
function pickUnitNoTank(pool) {
    const list = pool.filter(m => roleOf(m) !== 'tank');
    const src = list.length > 0 ? list : pool;
    return src[Math.floor(Math.random() * src.length)];
}

// Campaign monsters do not scale within a map. Each map gets one flat power multiplier:
// the average of its old stage curve (HP/ATK) and hit/flee curve (2% per stage).
function mapPower() {
    if (!activeMap || activeMap.finalMap || !activeMap.campaignStages) return { hp: 1, hitFlee: 1 };
    const n = activeMap.campaignStages;
    const g = activeMap.stageGrowth || STAGE_GROWTH;
    let hpSum = 0, hfSum = 0;
    for (let s = 1; s <= n; s++) {
        hpSum += 1 + (s - 1) * g;
        hfSum += 1 + (s - 1) * 0.02;
    }
    return { hp: hpSum / n, hitFlee: hfSum / n };
}

// Monster hit and flee are based on the map level, like the player's (player hit = 100 + level + DEX, flee = 40 + level + AGI).
// Monster hit = level × 3 + MON_HIT_BASE, monster flee = level + MON_FLEE_BASE. Monster hit chance floor is 35%.
const MON_HIT_BASE = 40;
const MON_FLEE_BASE = 60;

// Campaign and event monsters use their level. Final map uses its stage level. Void keeps its stage scaling. Daily keeps hand-set values.
function combatHitFlee(t) {
    if (currentMode === 'endless') {
        const f = 1 + currentStage * 0.02;
        return { hit: Math.floor(t.hit * f), flee: Math.floor(t.flee * f) };
    }
    if (activeMap && (currentMode === 'campaign' || currentMode === 'event')) {
        const lv = activeMap.finalMap ? finalStageLevel(currentStage) : (activeMap.levelReq || 1);
        return { hit: lv * 3 + MON_HIT_BASE, flee: lv + MON_FLEE_BASE };
    }
    return { hit: t.hit, flee: t.flee };
}

// Map difficulty now lives in the level curve (MONSTER_CURVE in data/maps.js), so stages add no extra multiplier
function stageMultiplier() {
    return 1;
}

// A fresh copy of a template for this stage
// (Tank damage used to be cut to 70% here; it is now part of the tank profile in the level curve.)
function tankDamageMult(t) {
    return 1; // tank damage is part of the tank role profile in the level curve (ROLE_CURVE.tank.atk)
}

function makeUnit(t, mult) {
    const unit = {
        ...t,
        hp: Math.floor(t.hp * mult),
        maxHp: Math.floor(t.maxHp * mult),
        atkMin: Math.floor(t.atkMin * mult * tankDamageMult(t)),
        atkMax: Math.floor(t.atkMax * mult * tankDamageMult(t)),
        hit: combatHitFlee(t).hit,
        flee: combatHitFlee(t).flee,
        isBoss: false, rewarded: false, ailments: {}
    };
    if (roleOf(t) === 'mage') {
        const options = MAGE_SPELLS[t.mageType] || ['fireBolt'];
        unit.spell = options[Math.floor(Math.random() * options.length)];
    }
    return unit;
}

// Most monsters on one campaign stage, by map level: Lv 1-19: 3 | Lv 20-29: 5 | Lv 30+: 6
function campaignMonsterCap(lv) {
    return lv >= 30 ? 6 : lv >= 20 ? 5 : 3;
}
// Monster count per campaign stage. First half of the map: by level band. Second half: 4-6 (never above the cap).
// Lv 1-20: 1-cap | Lv 30-40: 2-cap | Lv 50-80: 3 | Lv 90-110: 4. Boss and mini boss stages are not affected.
function campaignCountRange() {
    const lv = activeMap.levelReq || 1;
    const cap = campaignMonsterCap(lv);
    if (lv <= 1) return [1, cap]; // level 1 maps never have more than 3 monsters at once
    const firstHalf = currentStage <= Math.floor(maxStages / 2);
    if (!firstHalf) return [Math.min(4, cap), cap];
    if (lv <= 20) return [1, cap];
    if (lv <= 40) return [Math.min(2, cap), cap];
    if (lv <= 80) return [3, 3];
    return [4, 4];
}

// Campaign boss on a level 1 map: 10% less max HP
function bossLevelHpCut() {
    const campaign = currentMode === 'campaign' || currentMode === 'event';
    return campaign && activeMap && (activeMap.levelReq || 1) === 1 ? 0.9 : 1;
}

function randomInRange(lo, hi) {
    return lo + Math.floor(Math.random() * (hi - lo + 1));
}

// Normal stage: pick one wave set at random and fill each slot with a monster of that role
function spawnWaveFromSet(dailyScale, scaled) {
    const [lo, hi] = campaignCountRange();
    const n = randomInRange(lo, hi);
    const base = WAVE_SETS[Math.floor(Math.random() * WAVE_SETS.length)];
    const set = [];
    while (set.length < n) set.push(...base);
    set.length = n;
    const pool = activeMap.enemies;
    const mult = stageMultiplier();
    let tanksHere = 0;
    set.forEach(role => {
        let picked = pickUnit(pool, role);
        if (roleOf(picked) === 'tank' && tanksHere >= tankCapHere()) picked = pickUnitNoTank(pool);
        if (roleOf(picked) === 'tank') tanksHere++;
        const unit = makeUnit(levelScaled(picked, activeMap.levelReq), mult);
        monstersList.push(dailyScale === 1 ? unit : scaled(unit));
    });
    logMessage(`[Wave] ${monstersList.length} enemies come forward!`, 'combat');
}

// Boss stage: the boss stands in the 3rd lineup position, and support monsters fill the other positions
// Lineup slots 1-6 (index 0-5). Range and mage go to slot 6, tanks go to the front (slot 1 or the next free one).
const BOSS_LINEUP_SLOT = 2; // boss (and mini-boss) stand in the 3rd lineup position (index 2)
function addBossSupport(boss) {
    const mult = stageMultiplier();
    const used = [];
    used[BOSS_LINEUP_SLOT] = true; // reserved for the boss, so the support units fill the other slots
    const freeSlot = wanted => {
        if (!used[wanted]) return wanted;
        for (let i = 0; i < 6; i++) if (!used[i]) return i;
        return wanted;
    };
    const supports = [];
    let tanksHere = 0;
    ((activeMap && activeMap.bossSupport) || []).forEach(s => {
        let picked = pickUnit(activeMap.enemies, s.role);
        if (roleOf(picked) === 'tank' && tanksHere >= tankCapHere()) picked = pickUnitNoTank(activeMap.enemies);
        if (roleOf(picked) === 'tank') tanksHere++;
        const unit = makeUnit(levelScaled(picked, activeMap.levelReq), mult);
        let want = s.pos - 1;
        if (s.role === 'range' || s.role === 'mage') want = 5;
        else if (s.role === 'tank') want = 0; // tanks take the front slot that is free
        const at = freeSlot(want);
        used[at] = true;
        unit.lineupSlot = at;
        supports.push(unit);
    });
    boss.lineupSlot = BOSS_LINEUP_SLOT;
    monstersList = [boss, ...supports.filter(Boolean)];
    const names = monstersList.slice(1).map(m => m.name).join(', ');
    if (names) logMessage(`[Support] ${names} stand behind ${boss.name}.`, 'winlose');
}

// Combat right panel: active buffs (boosts) and debuffs with time left
function boostTimeText(ms) { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
function renderCombatStatus() {
    const bl = document.getElementById('combat-buff-list');
    const dl = document.getElementById('combat-debuff-list');
    if (!bl || !dl) return;
    const now = Date.now();
    const buffs = [];
    if (boostActive('exp')) buffs.push(`2x EXP · ${boostTimeText(boostLeftMs('exp'))}`);
    if (boostActive('gold')) buffs.push(`2x Gold · ${boostTimeText(boostLeftMs('gold'))}`);
    if (boostActive('drop')) buffs.push(`2x Drops · ${boostTimeText(boostLeftMs('drop'))}`);
    const debuffs = [];
    Object.entries(playerTimedDebuffs).forEach(([k, d]) => { if (now < d.until) debuffs.push(`${k.toUpperCase()} -${d.pct}% · ${boostTimeText(d.until - now)}`); });
    if (now < playerDebuffs.curseUntil) debuffs.push(`Curse: ATK -20% · ${boostTimeText(playerDebuffs.curseUntil - now)}`);
    if (playerDebuffs.frost > 0) debuffs.push(`Freeze: HIT -20 · ${playerDebuffs.frost} turn(s)`);
    if (now < playerStunUntil) debuffs.push(`Stunned · ${boostTimeText(playerStunUntil - now)}`);
    bl.innerHTML = buffs.length ? buffs.map(t => `<div class="text-emerald-300">▴ ${t}</div>`).join('') : '<div class="text-slate-500">None</div>';
    dl.innerHTML = debuffs.length ? debuffs.map(t => `<div class="text-red-300">▾ ${t}</div>`).join('') : '<div class="text-slate-500">None</div>';
}

// Curse and frost wear off one turn at a time
function tickPlayerDebuffs() {
    if (playerDebuffs.frost > 0) playerDebuffs.frost--;
}

// ---------- ENEMY STATUS: FREEZE (water) and ROCK (earth) ----------
const STATUS_MS = 2000;
const MAX_BASE_LV = 99;
const MAX_CLASS_LV = 50;
// Void Tower (test mode): EXP starts at x100 and gold at x10 on stage 1, each rising by 10 more every stage
function voidExpMult(stage) { return 100 + 10 * (stage - 1); }
function voidGoldMult(stage) { return 10 + 10 * (stage - 1); }
const STATUS_DEFS = {
    freeze: { label: "Freeze", element: 'water' },
    rock:   { label: "Rock",   element: 'earth' },
    stun:   { label: "Stun",   element: null }
};
// Freeze or rock: the enemy cannot attack or dodge, and takes the status element, for 2 seconds
function applyEnemyStatus(m, kind) {
    if (!m || m.hp <= 0) return;
    if (!m.status) m.baseElement = m.element;
    m.status = { kind, ms: STATUS_MS };
    m.element = STATUS_DEFS[kind].element;
    const change = kind === 'freeze' ? 'is frozen' : 'turns to rock';
    logMessage(`[${STATUS_DEFS[kind].label}] ${m.name} ${change}! It cannot attack or dodge for 2 seconds.`, 'drop');
}
function combatTickMs(derived) {
    return Math.max(400, 2000 - (derived.aspd * 10));
}
function tickEnemyStatuses(tickMs) {
    monstersList.forEach(m => {
        if (!m.status || m.hp <= 0) return;
        m.status.ms -= tickMs;
        if (m.status.ms <= 0) {
            m.element = m.baseElement || m.element;
            if (m.status.kind === 'stun') m._stunEndAt = Date.now(); // stars pop and the head shakes
            m.status = null;
            logMessage(`[Status] ${m.name} is no longer affected.`, 'combat');
        }
    });
}

// Stuns a monster for 2 seconds (it cannot attack). The stars and STUN label are drawn by stunFxHTML (js/ui.js). Returns true if applied.
function applyStunStatus(m) {
    if (!m || m.hp <= 0 || m.status) return false;
    m.status = { kind: 'stun', ms: STATUS_MS };
    m._stunAt = Date.now(); // the STUN label floats up for a moment from this time
    return true;
}
function getAliveMonsters() {
    return monstersList.filter(m => m.hp > 0);
}

function updateQuestProgress(type, amount) {
    if (!player.dailyQuests) return;
    player.dailyQuests.forEach(q => {
        if (!q.completed) {
            if (q.id === 'q_' + type) {
                q.current = Math.min(q.target, q.current + amount);
                if (q.current >= q.target) {
                    q.completed = true;
                    logMessage(`[Daily Quest Completed!] ${q.title} finished! Claim your chest reward in Quests tab.`, 'levelup');
                }
            }
        }
    });
}

// Base and class level-ups from the current EXP (used by kills and mail rewards)
// EXP requirement per level (cubic curve). Map Lv.20 at ~1100 EXP per run:
// Lv 20 -> 30 takes about 50 runs. Class EXP uses the same curve at 0.67x (class EXP per kill is about 2/3 of base).
const EXP_CURVE_K = 0.3592;
function baseExpNeed(lv) { return Math.max(50, Math.round(EXP_CURVE_K * Math.pow(lv, 3))); }
function jobExpNeed(lv) { return Math.max(40, Math.round(EXP_CURVE_K * 0.67 * Math.pow(lv, 3))); }

function checkLevelUps() {
    let leveled = false;
    let baseLeveled = false;
    if (player.baseLv < MAX_BASE_LV && player.baseExp >= player.baseMaxExp) {
        leveled = true;
        player.baseLv++;
        player.baseExp -= player.baseMaxExp;
        player.baseMaxExp = baseExpNeed(player.baseLv);
        player.statPoints += 3;
        logMessage(`[BASE LEVEL UP!] Reached Base Level ${player.baseLv}! Gained 3 Stat Points`, 'levelup');
        playSfx(SFX.levelup);
        baseLeveled = true;
    }
    if (player.baseLv >= 30 && !guideFlag('lv30')) grantGuideBook();

    if (player.jobLv < MAX_CLASS_LV && player.jobExp >= player.jobMaxExp) {
        leveled = true;
        player.jobLv++;
        player.jobExp -= player.jobMaxExp;
        player.jobMaxExp = jobExpNeed(player.jobLv);
        player.jobSp += 1;
        logMessage(`[CLASS LEVEL UP!] Reached Class Level ${player.jobLv}! Gained 1 SP`, 'levelup');
        if (!baseLeveled) playSfx(SFX.levelup); // same sound as a base level up (played once when both level on one kill)
    }
    if (leveled && typeof playLevelUpFx === 'function') playLevelUpFx();
}

const COIN_DROP_CHANCE_NORMAL = 0.6;

function awardKill(m) {
    m.rewarded = true;
    // Campaign boss, last monster standing: the killing blow plays in slow motion (js/slowmo.js)
    if (m.isBoss && currentMode === 'campaign' && typeof startBossSlowmo === 'function' && monstersList.every(x => x.hp <= 0)) {
        startBossSlowmo(monstersList.indexOf(m));
    }
    if (m.isBoss && activeMap && activeMap.levelReq === 10) updateQuestProgress('bosslv10', 1);
    player.runes.killCount = (player.runes.killCount || 0) + 1;
    if (runeN('reaper') > 0) healPlayer(Math.floor(getDerivedStats().maxHp * runeN('reaper') / 100), 'Reaper');
    const isEvent = currentMode === 'event';
    const isVoidTest = currentMode === 'endless';
    const derived = getDerivedStats();
    // Coin drop chance: normal monsters 60%, mini bosses and bosses always drop a coin.
    const coinDrops = (m.isBoss || m.isMiniBoss) ? true : Math.random() < COIN_DROP_CHANCE_NORMAL;
    // Coin amount per monster: bigger than before (gold/2, was gold/4).
    let finalGold = coinDrops ? Math.floor(((m.gold / 2) * (1 + (skillBonus('goldPct') + ((m.isBoss || m.isMiniBoss) ? skillBonus('bossGoldPct') : 0)) / 100)) * derived.goldMultiplier) : 0;
    let baseExpGain = Math.max(1, Math.floor(m.baseExp / 3));
    let jobExpGain = Math.max(1, Math.floor(m.jobExp / 3));
    if (isEvent && currentEvent === 'gold') { finalGold *= 2; baseExpGain = 0; jobExpGain = 0; }
    if (isEvent && currentEvent === 'xp') { baseExpGain *= 2; jobExpGain *= 2; finalGold = 0; }
    if (boostActive('exp')) { baseExpGain *= 2; jobExpGain *= 2; } // 2x EXP diamond boost
    if (boostActive('gold')) finalGold *= 2; // 2x Gold diamond boost
    if (boostActive('drop')) finalGold *= 2; // 2x Drop Rate diamond boost (gold part)
    const bossKill = !!(m.isBoss || m.isMiniBoss);
    const bossExp = bossKill ? skillBonus('bossExpPct') : 0;
    baseExpGain = Math.floor(baseExpGain * (1 + (skillBonus('baseExpPct') + skillBonus('allExpPct') + bossExp) / 100));
    jobExpGain = Math.floor(jobExpGain * (1 + (skillBonus('classExpPct') + skillBonus('allExpPct') + bossExp) / 100));
    if (isVoidTest) { const em = voidExpMult(currentStage); baseExpGain *= em; jobExpGain *= em; finalGold *= voidGoldMult(currentStage); }
    // Campaign maps above Lv. 20: monsters give 1.5x EXP
    if (currentMode === 'campaign' && activeMap && activeMap.levelReq > 20) { baseExpGain = Math.floor(baseExpGain * 1.5); jobExpGain = Math.floor(jobExpGain * 1.5); }
    if (player.baseLv >= MAX_BASE_LV) baseExpGain = 0;
    if (player.jobLv >= MAX_CLASS_LV) jobExpGain = 0;
    // Home bonus: each owned Tent and Pet House level adds EXP and gold
    const homeMul = 1 + (typeof homeBonusPct === 'function' ? homeBonusPct() : 0) / 100;
    if (homeMul > 1) { baseExpGain = Math.floor(baseExpGain * homeMul); jobExpGain = Math.floor(jobExpGain * homeMul); finalGold = Math.floor(finalGold * homeMul); }
    // Warded Tower kills give a small share of the normal gold and EXP (the run's main pay is the floor reward)
    if (currentMode === 'tower') { finalGold = Math.floor(finalGold * TOWER_KILL_REWARD_MULT); baseExpGain = 0; jobExpGain = 0; } // Warded Tower kills give no EXP (gold only)
    // Bosses and mini bosses always drop at least one coin (100%), even when the event rules zero the gold.
    if (bossKill && finalGold < 1) finalGold = 1;

    if (stageSummary) { stageSummary.gold += finalGold; stageSummary.baseExp += baseExpGain; stageSummary.jobExp += jobExpGain; }
    logMessage(`[Victory] Defeated ${m.name}! Gained ${baseExpGain} Base EXP, ${jobExpGain} Class EXP and <span style="color: yellow;">${finalGold} Gold</span>`, 'winlose');
    player.gold += finalGold;
    if (finalGold > 0) playSfx(SFX.coin);
    if (finalGold > 0) showMonsterGroundDrop(m, `<span style="display:flex; align-items:center; gap:4px;"><img src="assets/icons/goldpile_q85.webp" alt="" style="width:53px;height:41px;object-fit:contain;"><b style="color:#fde68a; font-size:22px; text-shadow:0 1px 2px #000;">+${finalGold}</b></span>`);
    if (m.isFinalBoss) { player.diamonds += 100; logMessage(`[Final Boss] Defeated! Reward: 100 Diamond`, 'drop'); }
    player.baseExp += baseExpGain;
    player.jobExp += jobExpGain;

    updateQuestProgress('slimes', 1);
    updateQuestProgress('gold', finalGold);

    checkLevelUps();

    // Events give no item drops
    if (isEvent) return;

    // Warded Tower: gear of the level nearest the player's base level, rarity odds by difficulty (towerDropRarity)
    const inTower = currentMode === 'tower';
    const dropKey = inTower ? towerDropKey() : (activeMap.dropKey || 'map1');
    const pool = typeof GEAR_POOL !== 'undefined' ? (GEAR_POOL[dropKey] || GEAR_POOL.map1) : [];
    const itemChance = isVoidTest ? 1 : 0.01;
    if (!m.isBoss && !m.isMiniBoss && pool.length > 0 && Math.random() < Math.min(1, itemChance * (boostActive('drop') ? 2 : 1))) { // 2x Drop Rate doubles the item chance
        const template = pool[Math.floor(Math.random() * pool.length)];
        const droppedItem = generatePoEItem(template, null, 0, inTower ? towerDropRarity().regular : null);
        logMessage(`[Monster Drop] ${m.name} dropped <span style="color: yellow;">${droppedItem.name} (Rarity ${droppedItem.rarity})</span>!`, 'drop');
        addItemToInventory(rollSetForDrop(droppedItem)); showMonsterGroundDrop(m, itemIconHTML(droppedItem, 48));
    }
    if (m.isMiniBoss && pool.length > 0 && Math.random() < (isVoidTest ? 1 : 0.5)) {
        const template = pool[Math.floor(Math.random() * pool.length)];
        const droppedItem = generatePoEItem(template, null, 1, MINI_BOSS_RARITY_WEIGHTS);
        logMessage(`[Mini Boss Drop!] ${m.name} dropped <span style="color: yellow;">${droppedItem.name} (Rarity ${droppedItem.rarity})</span>!`, 'drop');
        addItemToInventory(rollSetForDrop(droppedItem)); showMonsterGroundDrop(m, itemIconHTML(droppedItem, 48));
    }
    for (let bd = 0; bd < (m.isFinalBoss ? 2 : 1); bd++) if (m.isBoss && pool.length > 0) {
        const template = pool[Math.floor(Math.random() * pool.length)];
        const droppedItem = generatePoEItem(template, null, 1, inTower ? towerDropRarity().boss : BOSS_RARITY_WEIGHTS);
        logMessage(`[Boss Drop!] ${m.name} dropped <span style="color: yellow;">${droppedItem.name} (Rarity ${droppedItem.rarity})</span>!`, 'drop');
        addItemToInventory(rollSetForDrop(droppedItem)); showMonsterGroundDrop(m, itemIconHTML(droppedItem, 48));
    }
    // Elemental Stone: each campaign boss drops the stone of its element, flat 5% chance per kill
    if (m.isBoss && currentMode === 'campaign') {
        const pathEl = (CAMPAIGN_PATHS[currentPath] || {}).element;
        const stoneEl = m.baseElement || m.element || pathEl;
        if (stoneEl && ELEMENTS[stoneEl] && Math.random() < 0.05) {
            if (!player.elementStones) player.elementStones = { fire: 0, wind: 0, earth: 0, water: 0 };
            player.elementStones[stoneEl] = (player.elementStones[stoneEl] || 0) + 1;
            recordStageDrop({ name: `${ELEMENTS[stoneEl].name} Elemental Stone`, type: 'estone', element: stoneEl, qty: 1, icon: `assets/items/elemental/stone_${stoneEl}.webp`, desc: `Forge ${ELEMENTS[stoneEl].name} onto a weapon at the Blacksmith.` });
            logMessage(`[Elemental Drop] ${m.name} dropped a ${ELEMENTS[stoneEl].name} Elemental Stone!`, 'drop');
            showMonsterGroundDrop(m, `<img src="assets/items/elemental/stone_${stoneEl}.webp" alt="" style="width:44px;height:44px;object-fit:contain;">`);
        }
    }
    // Refine materials: Ingot from normal monsters (2.5%), Bar from mini bosses (5%), Alloy from bosses (2%)
    if (!m.isBoss && !m.isMiniBoss && Math.random() < 0.025) addRefineOre(1, m);
    // Planks (Tent and Pet House upgrades): normal monsters 5%, mini bosses 10%, bosses 20% per kill
    if (!m.isBoss && !m.isMiniBoss && Math.random() < 0.05) addPlank(m);
    if (m.isMiniBoss && Math.random() < 0.1) addPlank(m, 1 + Math.floor(Math.random() * 2)); // 1-2 Planks
    if (m.isBoss && Math.random() < 0.2) addPlank(m, 2 + Math.floor(Math.random() * 2)); // 2-3 Planks
    if (m.isMiniBoss && Math.random() < 0.05) addRefineOre(2, m);
    if (m.isBoss && Math.random() < 0.02) addRefineOre(3, m);
    // Helmet: only from campaign bosses, chance by the map level (see bossHelmetChance)
    if (m.isBoss && activeMap && Math.random() < (isVoidTest ? 1 : bossHelmetChance(activeMap.levelReq))) {
        const helmLv = BOSS_HELMET_LEVEL_BY_ID[m.id] || bossHelmetLevel(activeMap.levelReq);
        const list = HELMET_DROP_POOL[helmLv];
        const template = list[Math.floor(Math.random() * list.length)];
        const droppedItem = generatePoEItem(template, null, 1, BOSS_RARITY_WEIGHTS);
        logMessage(`[Helmet Drop!] ${m.name} dropped <span style="color: yellow;">${droppedItem.name} (Rarity ${droppedItem.rarity})</span>!`, 'drop');
        addItemToInventory(rollSetForDrop(droppedItem)); showMonsterGroundDrop(m, itemIconHTML(droppedItem, 48));
    }
}

// Set buffs now come from monster drops only: every armor, garment or footgear drop gets one of the sets
function rollSetForDrop(item) {
    if (item && item.dropOnly && HEAVY_LIGHT_SLOTS.includes(item.slot)) {
        const keys = Object.keys(SET_DATA);
        item.setName = keys[Math.floor(Math.random() * keys.length)];
    }
    return item;
}

// ---------- HEALING / DAMAGE HELPERS ----------
function healPlayer(amount, source) {
    if (amount <= 0 || player.hp <= 0) return;
    const maxHp = getDerivedStats().maxHp;
    const before = player.hp;
    player.hp = Math.min(maxHp, player.hp + amount);
    const gained = player.hp - before;
    // Potion and stage regen: the healing circle shows the heal in 5 ticks (js/heal-circle.js; presentation only)
    const circle = typeof playHealCircle === 'function' && HEAL_CIRCLE.sources.includes(source) && (gained > 0 || source === 'Potion')
        && playHealCircle(gained, amount);
    if (gained > 0 && !circle) { showHealAura('#combat-player-sprite'); showHealNumber('#combat-player-sprite', gained); }
    const over = amount - Math.max(0, gained); // only the part of the heal above full HP
    if (over > 0 && runeN('overflow') > 0) {
        const alive = getAliveMonsters();
        if (alive.length > 0) {
            const dmg = Math.floor(over * runeN('overflow') / 100);
            const t = alive[Math.floor(Math.random() * alive.length)];
            t.hp -= dmg;
            logMessage(`[Overflow] ${dmg} overheal damage to ${t.name}`, 'drop');
        }
    }
    if (gained <= 0) return;
    logMessage(`[Heal] ${source} restores ${gained} HP`, 'drop');
}

// Called after a heal made outside the combat tick (manual potion)
function checkStageClearAfterHeal() {
    monstersList.forEach(m => { if (m.hp <= 0 && !m.rewarded) awardKill(m); });
    updateUI();
    if (monstersList.length > 0 && getAliveMonsters().length === 0) onStageCleared();
}


// Tank hits: 10% chance to stun the player for at least 2 seconds. Shorter with VIT, and no stun at VIT 70.
function tankStunPlayer(m) {
    if (Math.random() >= 0.10) return;
    const vit = Math.max(1, heroStatsWithSkills().vit); // includes VIT from skill nodes
    const raw = Math.round(1000 * Math.max(0, 1 - vit / 70));
    if (raw <= 0) return;
    const ms = Math.max(2000, raw); // a player stun always lasts at least 2 seconds
    playerStunUntil = Math.max(playerStunUntil, Date.now() + ms / combatSpeedMult()); // battle speed shortens it
    setTimeout(() => showCombatText('#combat-player-sprite', 'STUNNED', 'stun'), 0);
    logMessage(`[Stun] ${m.name} stuns you for ${(ms / 1000).toFixed(2)} seconds!`, 'winlose');
    if (typeof showBossBalloon === 'function') showBossBalloon('Stunned!');
}
function onPlayerDodged(m, source) {
    setTimeout(() => showCombatText('#combat-player-sprite', 'DODGE', 'miss'), 0);
    playPlayerReactAnim('dodge');
    playPlayerDodgeLunge();
    playSfx(SFX.dodge);
    logMessage(`[Dodge] You evaded ${m.name}'s attack! (${source})`, 'combat');
    monsterHitStreak = 0;
    dodgeStreak++;
    const maxHp = getDerivedStats().maxHp;
    if (runeN('evasion') > 0) healPlayer(Math.floor(maxHp * runeN('evasion') / 100), 'Evasion');
    if (runeN('evasiveGuard') > 0) {
        const d = getDerivedStats();
        player.armor = Math.min(d.maxArmor, player.armor + Math.floor(d.maxArmor * runeN('evasiveGuard') / 100));
    }
    if (runeN('twinEvasion') > 0 && dodgeStreak === 2) healPlayer(Math.floor(maxHp * runeN('twinEvasion') / 100), 'Twin Evasion');
    if (runeN('tripleDodge') > 0 && dodgeStreak >= 3) {
        dodgeStreak = 0;
        player.hp = maxHp;
        logMessage('[Triple Dodge] 3 dodges in a row, fully healed!', 'drop');
    }
    if (runeN('counterStrike') > 0) {
        const cdmg = Math.floor(getDerivedStats().atk * runeN('counterStrike') / 100);
        m.hp -= cdmg;
        logMessage(`[Counter Strike] ${cdmg} damage to ${m.name}`, 'drop');
    }
    if (runeN('riposte') > 0) player.runes.riposteReady = true;
}

// Armor absorbs damage first, the rest goes to HP
// Armor absorbs damage first, the rest goes to HP
// Armor Break: the first time the player's armor reaches 0 on a map (reset when a map starts)
let armorBrokenThisMap = false;

function takePlayerDamage(dmg, m, ignoreArmor = false) {
    // Warded Tower: while an ally is in front, the hit goes to that ally instead of the hero
    if (towerIsActive() && !towerAllHit) {
        // Bosses attack any living member (all-to-all); other monsters hit the front
        const target = m && m.isBoss ? towerRandomAlive() : towerFront();
        if (target && target !== 'hero') { towerHitAlly(target, dmg, m); return; }
    }
    playPlayerReactAnim('block');
    flashPlayerHurt();
    lastHitBy = m.name;
    dmg = Math.floor(dmg * (1 - skillBonus('dmgReducePct') / 100));
    // Mithril Hauberk (capstone): less damage taken, and less again while armor is up
    const hauberk = skillBonus('mithrilHauberk');
    if (hauberk > 0) {
        dmg = Math.floor(dmg * (1 - hauberk / 100));
        if (player.armor > 0 && !ignoreArmor) dmg = Math.floor(dmg * (1 - hauberk / 100));
    }
    // Element resistance from gear: a negative value means extra damage from that element
    const incomingRes = m && m.element ? (getDerivedStats().elemRes[m.element] || 0) * (m.elemSupport ? 2 : 1) : 0; // Elemental Support doubles the boss's element effect
    dmg = Math.floor(dmg * (1 - incomingRes / 100));
    let remaining = dmg;
    let absorbed = 0;
    if (player.armor > 0 && !ignoreArmor) {
        absorbed = Math.min(player.armor, remaining);
        player.armor -= absorbed;
        remaining -= absorbed;
        if (player.armor <= 0 && !armorBrokenThisMap) {
            armorBrokenThisMap = true;
            playSfx(SFX.armorBreak0);
            setTimeout(() => playSfx(SFX.armorBreak1), 650); // clip is 0.65 s
            if (typeof playArmorBreakFx === 'function') playArmorBreakFx();
        }
    }
    if (remaining > 0) player.hp -= remaining;
    logMessage(`[Combat] ${m.name} hits you for ${dmg} damage${absorbed ? ` (${absorbed} absorbed by armor)` : ''}`, 'combat');
    // Damage number on the player's sprite: the damage taken (armor-absorbed damage included)
    showCombatText('#combat-player-sprite', String(Math.max(0, Math.round(dmg))), ''); // shows 0 when fully blocked
    checkGuideLowHp();

    if (!battleFirstDamageTaken) {
        battleFirstDamageTaken = true;
        if (runeN('lifeline') > 0) healPlayer(Math.floor(getDerivedStats().maxHp * runeN('lifeline') / 100), 'Lifeline');
    }
}

// ---------- BOSS SKILLS ----------
function bossTurnStart(m) {
    if (m.hp <= 0) return;
    const regen = Math.floor(m.maxHp * 0.015);
    if (m.hp < m.maxHp) {
        m.hp = Math.min(m.maxHp, m.hp + regen);
        logMessage(`[Boss Skill] ${m.name} regenerates ${regen} HP`, 'combat');
    }
    if (!m.enraged && m.hp <= m.maxHp * 0.35) {
        m.enraged = true;
        logMessage(`[Boss Skill] ${m.name} enrages! ATK +50%`, 'winlose');
        if (typeof showBossBalloon === 'function') showBossBalloon('Enraged!');
    }
}

// Boss unique skills: one per boss (BOSS_UNIQUE_SKILL). Each one shows a speech box when it triggers.
function bossDebuffPlayer(m, kind, pct, ms, skillName, label) {
    applyPlayerDebuff(kind, pct, ms);
    logMessage(`[Boss Skill] ${m.name} uses ${skillName}! ${label} for ${ms / 1000} seconds`, 'winlose');
    if (typeof showBossBalloon === 'function') showBossBalloon(`${skillName}! ${label} (${ms / 1000}s)`);
}
function bossSkillOnAttack(m) {
    const n = m.attackCount;
    switch (BOSS_UNIQUE_SKILL[m.id]) {
        case 'sandstorm': if (n % 5 === 0) bossDebuffPlayer(m, 'hit', 30, 5000, 'Sandstorm', 'HIT -30%'); break;
        case 'ashFeathers': if (n % 5 === 0) bossDebuffPlayer(m, 'flee', 30, 5000, 'Ash Feathers', 'FLEE -30%'); break;
        case 'devour': if (n % 5 === 0) bossDebuffPlayer(m, 'aspd', 50, 5000, 'Devour', 'ASPD -50%'); break;
        case 'undertow':
            if (n % 5 === 0) {
                m.undertowUntil = Date.now() + 5000;
                logMessage(`[Boss Skill] ${m.name} uses Undertow! It heals from its hits for 5 seconds`, 'winlose');
                if (typeof showBossBalloon === 'function') showBossBalloon('Undertow! Heals on hit (5s)');
            }
            break;
        case 'voidPull': if (n % 4 === 0) voidPullPlayer(m); break;
        case 'raiseDead': if (n % 6 === 0) raiseFallenMonster(m); break;
    }
}
function bossIceShieldTick(m) {
    if (BOSS_UNIQUE_SKILL[m.id] !== 'iceShield' || m.hp <= 0) return;
    if (Date.now() - (m._shieldAt || 0) >= 5000) {
        m._shieldAt = Date.now();
        m.iceShieldReady = true; // the next hit on this boss is reduced by 20%
        logMessage(`[Boss Skill] ${m.name} raises an Ice Shield`, 'winlose');
        if (typeof showBossBalloon === 'function') showBossBalloon('Ice Shield! Blocks 20% of the next hit');
    }
}
function voidPullPlayer(m) {
    const runId = combatRunId;
    logMessage(`[Boss Skill] ${m.name} uses Void Pull! You lose 5% of max HP each second for 3 seconds`, 'winlose');
    if (typeof showBossBalloon === 'function') showBossBalloon('Void Pull! -5% HP per second (3s)');
    for (let i = 1; i <= 3; i++) {
        setTimeout(() => {
            if (runId !== combatRunId || player.hp <= 0) return;
            const d = Math.max(1, Math.floor(getDerivedStats().maxHp * 0.05));
            player.hp -= d;
            showCombatText('#combat-player-sprite', String(d), '');
            logMessage(`[Void Pull] ${m.name} drains ${d} HP`, 'combat');
            checkGuideLowHp();
        }, i * 1000);
    }
}
function raiseFallenMonster(m) {
    const fallen = monstersList.filter(x => x !== m && x.hp <= 0 && !x.isBoss && !x.isMiniBoss);
    if (!fallen.length) return;
    const t = fallen[Math.floor(Math.random() * fallen.length)];
    t.hp = Math.max(1, Math.floor(t.maxHp * 0.3));
    t._deathAt = 0;
    t.status = null;
    logMessage(`[Boss Skill] ${m.name} uses Raise Dead! ${t.name} rises again at 30% HP`, 'winlose');
    if (typeof showBossBalloon === 'function') showBossBalloon(`Raise Dead! ${t.name} rises`);
}
function stunPlayerFor(ms, m, label) {
    playerStunUntil = Math.max(playerStunUntil, Date.now() + ms / combatSpeedMult()); // battle speed shortens it
    setTimeout(() => showCombatText('#combat-player-sprite', 'STUNNED', 'stun'), 0);
    logMessage(`[Stun] ${m.name}'s ${label} stuns you for ${(ms / 1000).toFixed(1)} seconds!`, 'winlose');
    if (typeof showBossBalloon === 'function') showBossBalloon(`${label}! Stunned (${(ms / 1000).toFixed(1)}s)`);
}

function monsterAct(m, derived, position = 0) {
    // Warded Tower: monsters keep fighting while a friend still stands, even with the hero down
    if ((player.hp <= 0 && !towerAnyAlive()) || m.hp <= 0) return;
    if (m.isBoss) { bossTurnStart(m); bossIceShieldTick(m); }
    if (m.status) {
        logMessage(`[${STATUS_DEFS[m.status.kind].label}] ${m.name} cannot attack!`, 'winlose');
        return;
    }
    if (m.isBoss) m.attackCount = (m.attackCount || 0) + 1;
    if (m.isBoss) bossSkillOnAttack(m);

    // Healers restore the most wounded ally by a flat amount instead of attacking.
    // When every monster still standing is a healer (for example a wave of only healers), they attack instead:
    // healing each other forever would leave a fight that nobody can win or lose.
    const onlyHealersLeft = getAliveMonsters().every(x => roleOf(x) === 'healer');
    if (roleOf(m) === 'healer' && m.heal && !onlyHealersLeft) {
        const hurtAllies = getAliveMonsters().filter(x => x !== m && x.hp < x.maxHp).sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
        const wounded = hurtAllies[0] || (m.hp < m.maxHp ? m : null); // no hurt ally: heal self
        if (wounded) {
            const healDelay = (monsterOpenerRound ? COMBAT_OPENER_MONSTER_DELAY_MS : 0) + position * COMBAT_MONSTER_STAGGER_MS;
            startMonsterAttack(m, healDelay); // healing plays the attack animation
            const healSfx = monsterSfxOf(m);
            if (healSfx && healSfx.attack) setTimeout(() => playSfx(healSfx.attack), healDelay); // healer's heal sound, in step with the animation
            const amount = Math.min(Math.floor(m.heal * (wounded.ailments && wounded.ailments.poison ? 0.5 : 1)), wounded.maxHp - wounded.hp); // Venom: poisoned monsters heal 50% less
            wounded.hp += amount;
            logMessage(`[Heal] ${m.name} heals ${wounded.name} for ${amount} HP`, 'combat');
            return;
        }
    }
    // Melee and tank units only strike when they are the first monster facing the player
    if (!m.isBoss && !towerIsActive() && (roleOf(m) === 'melee' || roleOf(m) === 'tank') && position >= 1) return; // Warded Tower: the front three all strike

    startMonsterAttack(m, (monsterOpenerRound ? COMBAT_OPENER_MONSTER_DELAY_MS : 0) + position * COMBAT_MONSTER_STAGGER_MS); // same moment as the player's attack, except the first round of a map
    const hitChance = Math.min(0.95, Math.max(MON_HIT_MIN, (m.hit - derived.flee + 50) / 100));
    if (Math.random() <= hitChance) {
        let eDmg = Math.max(1, Math.floor((Math.floor(Math.random() * (m.atkMax - m.atkMin + 1)) + m.atkMin) * 100 / (100 + derived.def)));
        if (m.isBoss && m.enraged) eDmg = Math.floor(eDmg * 1.5);
        let heavyStrike = false;
        if (m.isBoss && !m.noHeavyStrike && m.attackCount % 4 === 0) {
            heavyStrike = true;
            eDmg = Math.floor(eDmg * 2);
            logMessage(`[Boss Skill] ${m.name} uses Heavy Strike!`, 'winlose');
            if (typeof showBossBalloon === 'function') showBossBalloon('Heavy Strike!');
            if (typeof playHeavyFx === 'function') setTimeout(() => playHeavyFx(), 0); // dark vignette and screen shake
        }
        let ignoreArmor = false;
        if (m.isBoss && BOSS_UNIQUE_SKILL[m.id] === 'magmaRoar' && m.attackCount % 5 === 0) {
            eDmg = Math.floor(eDmg * 2);
            bossDebuffPlayer(m, 'atk', 25, 5000, 'Magma Roar', 'ATK -25%');
        }
        if (m.isBoss && BOSS_UNIQUE_SKILL[m.id] === 'lightningSpear') {
            ignoreArmor = true; // the spear goes through armor
            if (Math.random() < 0.2) stunPlayerFor(2000, m, 'Lightning Spear');
        }
        if (player.runes.zeroArmor && player.armor > 0) eDmg = Math.floor(eDmg * 0.9);
        if (isSlime(m)) playSfx(SFX.slimeAttack); // slime attacks
        else if (monsterSfxOf(m) && monsterSfxOf(m).attack) playSfx(monsterSfxOf(m).attack); // monster's own attack sound
        else if (rangedFireSfx(m)) playSfx(rangedFireSfx(m)); // ranged monsters fire
        if (heavyStrike && towerIsActive()) towerHitEveryone(eDmg, m, ignoreArmor); // Warded Tower: Heavy Strike hits the whole party
        else takePlayerDamage(eDmg, m, ignoreArmor);
        if (roleOf(m) === 'tank') tankStunPlayer(m);
        if (m.isBoss && BOSS_UNIQUE_SKILL[m.id] === 'swordSweep' && m.attackCount % 3 === 0 && player.hp > 0) {
            logMessage(`[Boss Skill] ${m.name} uses Sword Sweep! It strikes twice`, 'winlose');
            if (typeof showBossBalloon === 'function') showBossBalloon('Sword Sweep! Second strike');
            takePlayerDamage(eDmg, m);
        }
        if (m.isBoss && m.undertowUntil > Date.now() && m.hp > 0) {
            const heal = Math.floor(eDmg * 0.3);
            m.hp = Math.min(m.maxHp, m.hp + heal);
            logMessage(`[Undertow] ${m.name} heals ${heal} HP`, 'combat');
        }
        dodgeStreak = 0;
        monsterHitStreak++;
        if (runeN('lastResort') > 0 && monsterHitStreak >= 10) {
            monsterHitStreak = 0;
            player.hp = getDerivedStats().maxHp;
            logMessage('[Last Resort] You took 10 hits in a row and are fully healed!', 'drop');
        }
        thornOnHitTaken(m, eDmg, derived);
    } else {
        onPlayerDodged(m, 'Evade');
    }
    tryMageSpellCast(m);
}

// Thorn Guardian: what happens to a monster whose hit lands on the hero
//   Briar Thorn (+ Thorns nodes): melee attackers take a share of their own hit back
//   Spiked Shell (+ Spiked Hide nodes): every attacker takes a share of the hero's DEF
//   Retaliation: every 5th hit taken strikes back for ATK + DEF.  Bramble Heart: heals a share of all reflected damage
let hitsTakenCount = 0;
function thornOnHitTaken(m, eDmg, derived) {
    if (!m || m.hp <= 0) return;
    let reflected = 0;
    const thornPct = runeN('thorn') + skillBonus('thornPct');
    if (!m.isRanged && thornPct > 0) reflected += Math.floor(eDmg * thornPct / 100);
    const shellPct = runeN('spikedShell') + skillBonus('reflectDefPct');
    if (shellPct > 0) reflected += Math.floor(derived.def * shellPct / 100);
    if (reflected > 0) {
        m.hp -= reflected;
        logMessage(`[Thorn] Reflects ${reflected} damage to ${m.name}`, 'drop');
    }
    hitsTakenCount++;
    if (runeN('retaliation') > 0 && hitsTakenCount % 5 === 0 && m.hp > 0) {
        const back = derived.atk + derived.def;
        m.hp -= back;
        reflected += back;
        logMessage(`[Retaliation] You strike ${m.name} back for ${back} damage`, 'drop');
    }
    if (reflected > 0 && runeN('brambleHeart') > 0) healPlayer(Math.floor(reflected * runeN('brambleHeart') / 100), 'Bramble Heart');
}
// ---- Poison and ignite (Rune Bleeder) ----
// A tick deals a share of the hit that applied it: poison 20% for 4 monster turns, ignite 40% for 2 turns.
// DEX raises it (+1% per DEX) and so do the Toxin nodes. A new application keeps the stronger tick and refreshes the turns.
const POISON_TICK_PCT = 20, POISON_TURNS = 4, IGNITE_TICK_PCT = 40, IGNITE_TURNS = 2;
function heroStat(k) { return (typeof currentMode !== 'undefined' && currentMode === 'daily') ? 1 : (heroStatsWithSkills()[k] || 1); }
function ailmentTickFor(hitDmg, pct, kind) {
    const nodeDmg = skillBonus('dotDmgPct') + skillBonus(kind + 'DmgPct'); // Berserker path: Poison DMG / Ignite DMG nodes
    return Math.max(1, Math.floor(hitDmg * pct / 100 * (1 + heroStat('dex') / 100) * (1 + nodeDmg / 100)));
}
function applyAilment(m, kind, hitDmg) {
    if (!m || m.hp <= 0 || hitDmg <= 0) return;
    const pct = kind === 'poison' ? POISON_TICK_PCT : IGNITE_TICK_PCT;
    const turns = kind === 'poison' ? POISON_TURNS : IGNITE_TURNS;
    const dmg = ailmentTickFor(hitDmg, pct, kind);
    m.ailments = m.ailments || {};
    const cur = m.ailments[kind];
    m.ailments[kind] = { dmg: Math.max(dmg, cur ? cur.dmg : 0), turns };
    if (!cur) logMessage(`[${kind === 'poison' ? 'Poison' : 'Ignite'}] ${m.name} is ${kind === 'poison' ? 'poisoned' : 'set on fire'} (${m.ailments[kind].dmg} per turn)`, 'drop');
}
// Ignite spreads: a burning monster that dies passes its fire (same tick, fresh turns) to the next living monster
function spreadIgniteFromDead() {
    monstersList.forEach(m => {
        if (m.hp > 0 || !m.ailments || !m.ailments.ignite) return;
        const fire = m.ailments.ignite;
        delete m.ailments.ignite;
        const next = getAliveMonsters().find(x => !(x.ailments && x.ailments.ignite));
        if (next) {
            next.ailments = next.ailments || {};
            next.ailments.ignite = { dmg: fire.dmg, turns: IGNITE_TURNS };
            logMessage(`[Ignite] The fire spreads to ${next.name}`, 'drop');
        }
    });
}
// Once per monster turn, before the monsters act
function tickAilments() {
    getAliveMonsters().forEach(m => {
        const a = m.ailments;
        if (!a) return;
        [['poison', 'Poison', 'poison damage'], ['ignite', 'Ignite', 'fire damage']].forEach(([k, label, what]) => {
            const e = a[k];
            if (!e || m.hp <= 0) return;
            m.hp -= e.dmg;
            m._boltDmg = (m._boltDmg || 0) + e.dmg; // shown below in its own colour, so the white hit number leaves it out
            logMessage(`[${label}] ${m.name} takes ${e.dmg} ${what}`, 'combat');
            const idx = monstersList.indexOf(m);
            if (idx >= 0) setTimeout(() => showCombatText(`#monsters-lineup-container > div:nth-child(${idx + 1}) img`, String(e.dmg), k), 0);
            if (--e.turns <= 0) delete a[k];
        });
    });
    spreadIgniteFromDead();
}

// Mages roll a 10% chance to cast their spell after every attack (hit or miss).
// Monsters always keep at least this hit chance, so FLEE (mostly from AGI) can dodge at most 35% of attacks
const MON_HIT_MIN = 0.65;
const MAGE_SPELL_CAST_CHANCE = 0.10;
// Damage runes that change the physical hit also change a bolt (MATK) hit: giant slayer, monster hunter, hunter's mark,
// iron fortress, iron stance, dragon's gamble and divine light. Stunning Strike is left out (it counts the first hit).
function boltRuneDamage(base, target, derived) {
    let d = base;
    if (runeN('divineLight') > 0 && attackCount % 3 === 0) d += Math.floor(derived.matk * runeN('divineLight') / 100);
    if (runeN('giantSlayer') > 0 && (target.isBoss || target.isMiniBoss)) d = Math.floor(d * (1 + runeN('giantSlayer') / 100));
    if (runeN('monsterHunter') > 0 && !target.isBoss && !target.isMiniBoss) d = Math.floor(d * (1 + runeN('monsterHunter') / 100));
    if (runeN('sameTarget') > 0) d = Math.floor(d * (1 + 0.1 * sameTargetCount));
    if (runeN('ironFortress') > 0 && player.armor > 0) d = Math.floor(d * 3);
    if (runeN('armorStance') > 0 && player.armor > 0) d = Math.floor(d * 1.2);
    if (runeN('tenfold') > 0 && Math.random() < 0.05) d = d * 10;
    return d;
}
// Mage spells that are bolts, and the element each one uses for its bolt effect
const MONSTER_BOLT_ELEMENT = { fireBolt: 'fire', iceBolt: 'water', rockBolt: 'earth', thunderBolt: 'wind' };
function tryMageSpellCast(m) {
    if (!m.spell || (player.hp <= 0 && !towerAnyAlive()) || m.hp <= 0) return;
    if (Math.random() >= MAGE_SPELL_CAST_CHANCE) return;
    const def = SPELL_DEFS[m.spell];
    let eDmg = Math.max(1, Math.floor((Math.floor(Math.random() * (m.atkMax - m.atkMin + 1)) + m.atkMin) * 100 / (100 + getDerivedStats().def)));
    eDmg = Math.max(1, Math.floor(eDmg * def.mult));
    logMessage(`[Spell] ${m.name} casts ${def.label} for ${eDmg} damage`, 'combat');
    if (m.spell === 'rockCurse') { playerDebuffs.curseUntil = Date.now() + 3000; logMessage('[Curse] Your attacks are weaker for 3 seconds', 'winlose'); if (typeof showBossBalloon === 'function') showBossBalloon('Curse! ATK -20% (3 seconds)'); }
    if (m.spell === 'freezeTouch') { playerDebuffs.frost = 3; logMessage('[Freeze] Your aim is worse for 3 turns', 'winlose'); if (typeof showBossBalloon === 'function') showBossBalloon('Freeze! HIT -20 (3 turns)'); }
    // The bolt spells fall on you exactly like your own bolts (same effect, same element colour); the curses have no bolt
    const spellBolt = MONSTER_BOLT_ELEMENT[m.spell];
    if (spellBolt && typeof playBoltFx === 'function') playBoltFx(spellBolt, '#combat-player-sprite', 1, 0, [], 'combat');
    takePlayerDamage(eDmg, m);
}

// Same Target Rune: each landed hit on the same enemy adds 10% more damage. Switching to another enemy (or the target dying) restarts it
let sameTargetRef = null;
let sameTargetCount = 0;
function sameTargetStreak(m) {
    if (m !== sameTargetRef) { sameTargetRef = m; sameTargetCount = 0; }
    sameTargetCount++;
    return sameTargetCount;
}

// ---------- MAIN LOOP ----------
// Monsters take their turn on their own fixed timer (COMBAT_MONSTER_MS), so ASPD only changes the player's attack speed
const COMBAT_MONSTER_MS = 1620; // = a base-stat character's attack tick (ASPD 38)
let monsterInterval = null;
function monsterTurnTick() {
    if (combatPaused) return;
    if (typeof bossIntroRunning === 'function' && bossIntroRunning()) return; // the boss name card first, then the fight
    const derived = getDerivedStats();
    let alive = getAliveMonsters();
    if (alive.length === 0 || (player.hp <= 0 && !towerAnyAlive())) return;
    // ---- Monster turn (every living monster attacks) ----
    tickPlayerDebuffs();
    tickAilments(); // poison and ignite (a monster can fall to them before it acts)
    alive = getAliveMonsters();
    alive.forEach((m, i) => monsterAct(m, derived, i));
    monsterOpenerRound = false;
    towerHeroDownCheck(); // Warded Tower: the hero falls (or is revived) while allies still fight

    monstersList.forEach(m => { if (m.hp <= 0 && !m.rewarded) awardKill(m); });
    if (getAliveMonsters().length === 0) {
        onStageCleared();
        return;
    }

    // Warded Tower: the hero being down is not a defeat while an ally still stands
    if (player.hp <= 0 && !towerAnyAlive()) {
        sendTowerFriendRewards(); // Warded Tower: the run is over, so the friends get their share
        if (player.runes.angelOfDeath && !player.angelUsedThisRun) {
            player.angelUsedThisRun = true;
            player.hp = derived.maxHp;
            logMessage(`[Angel of Death] You rise again with full HP!`, 'levelup');
            updateUI();
            return;
        }
        if ((player.resurrectionPotions || 0) > 0 && !player.runes.resurrectionUsed && player.resurrectionOn !== false) {
            player.resurrectionPotions--;
            player.runes.resurrectionUsed = true;
            player.hp = derived.maxHp;
            logMessage(`[Resurrection] Resurrection Potion activated, restoring full HP! (${player.resurrectionPotions} left)`, 'winlose');
            updateUI();
            return;
        }

        if (currentMode === 'tower') grantTowerRunReward(); // the run ends here (no revive left)
        stopCombatTimers(); combatRunId++;
        removeGuideSpotlight();
        if (typeof resetMapRunes === 'function') resetMapRunes();
        logMessage(`[Defeat] You have been defeated... Returning to town`, 'winlose');
        player.deathCount = (player.deathCount || 0) + 1; // total defeats (avatar unlocks)
        player.hp = 0; // the hero stays at 0 HP on the defeat screen; HP refills when leaving the fight (restoreAfterCombat)
        updateUI();
        const firstDeath = !guideFlag('death'); // first defeat ever: point to the Refining page and teach refining
        if (firstDeath) markGuide('death');
        // Event-type maps (Warded Tower, Void Tower, Void Test, Boss Gauntlet) say "Event" and return to their own page
        const isEventMap = currentMode === 'tower' || currentMode === 'voidtest' || currentMode === 'bossmap' || currentMode === 'endless';
        const defeatLabel = currentMode === 'tower' ? 'Return to Tower' : isEventMap ? 'Return to Events' : undefined;
        const defeatHtml = buildMapSummaryHTML('lose', defeatLabel, firstDeath);
        playPlayerFallAnim(); // the hero falls first, then the result shows
        const failReturn = currentMode === 'tower' ? 'tower' : (currentMode === 'voidtest' || currentMode === 'bossmap') ? 'events' : 'expeditions';
        const rejoinCampaign = currentMode === 'campaign', rejoinFinal = currentPath === 'final';
        setTimeout(() => {
            showModal('', '', defeatHtml, () => switchView(failReturn));
            if (rejoinCampaign) scheduleAutoRejoin(rejoinFinal); // VIP Auto Rejoin
        }, PLAYER_FALL_MS);
    }
    updateUI();
}
// Battle speed. Shown as 1x / 1.5x / 2x / 3x; real speeds 1.2 / 1.6 / 2.0 / 3.0.
// Everyone can switch 1x and 1.5x; 2x and 3x are VIP only. player.battleSpeed stores the shown value (1, 1.5, 2 or 3).
// Each bolt deals this share of MATK (was 0.5; lowered to 0.3 when MATK weapons were added)
const BOLT_MATK_RATIO = 0.3;
const DEFAULT_BATTLE_SPEED = 1.2;
const BATTLE_SPEED_REAL = { 1: DEFAULT_BATTLE_SPEED, 1.5: 1.6, 2: 2, 3: 3 };
function battleSpeedShown() {
    const s = player.battleSpeed;
    if ((s === 2 || s === 3) && isVipActive()) return s;
    if (s === 1.5 || s === 2 || s === 3) return 1.5; // a saved 2x or 3x falls back to 1.5x when VIP runs out
    return 1;
}
function combatSpeedMult() { return BATTLE_SPEED_REAL[battleSpeedShown()]; }
// Starts the player's attack timer (ASPD) and the monsters' timer; stopCombatTimers clears both
let combatTimerDerived = null;
let combatPlayerIntervalMs = 0; // time between the hero's attacks (the attack animation is fitted into it)
function startCombatTimers(derived) {
    stopCombatTimers();
    combatTimerDerived = derived;
    const speed = combatSpeedMult(); // VIP battle turns run faster (the stage walk is already skipped for VIP)
    combatPlayerIntervalMs = Math.max(400, 2000 - (derived.aspd * 10)) / speed;
    combatInterval = setInterval(runCombatTick, combatPlayerIntervalMs);
    monsterInterval = setInterval(monsterTurnTick, COMBAT_MONSTER_MS / speed);
}
// The speed button: 1x -> 1.5x (-> 2x for VIP) -> 1x. Switching during a battle restarts the timers at the new speed.
function toggleBattleSpeed() {
    const cur = battleSpeedShown();
    const vip = isVipActive();
    const next = cur === 1 ? 1.5 : (cur === 1.5 && vip) ? 2 : (cur === 2 && vip) ? 3 : 1;
    player.battleSpeed = next;
    updateSpeedButton();
    if (combatInterval !== null && combatTimerDerived) startCombatTimers(combatTimerDerived);
    showCombatText('#combat-speed-btn', next + 'x'); // default white bold float text
    saveGame();
}
function updateSpeedButton() {
    const btn = document.getElementById('combat-speed-btn');
    if (!btn) return;
    btn.classList.remove('hidden'); // everyone has 1x / 1.5x
    const shown = battleSpeedShown();
    btn.title = 'Battle speed ' + shown + 'x' + (isVipActive() ? '' : ' (2x and 3x with VIP)');
    const img = document.getElementById('combat-speed-img');
    const press = document.getElementById('combat-speed-press');
    const badge3 = document.getElementById('combat-speed-3x');
    if (badge3) badge3.style.display = 'none'; // 3x has its own picture now, no text badge
    // 1.5x and 3x have their own picture pairs; 1x and 2x keep their pictures (pressed shows the same picture)
    const src = shown === 3 ? 'assets/cha/button/btn_3x_q85.webp' : shown === 1.5 ? 'assets/cha/button/btn_speed15x_q85.webp' : shown === 2 ? 'assets/combat/speed/speed_2x_q85.webp' : 'assets/combat/speed/speed_1x_q85.webp';
    const pressSrc = shown === 3 ? 'assets/cha/button/btn_3xpress_q85.webp' : shown === 1.5 ? 'assets/cha/button/btn_speed15xpress_q85.webp' : src;
    if (img) { img.src = src; img.style.filter = ''; }
    if (press) press.src = pressSrc;
}
function stopCombatTimers() {
    clearInterval(combatInterval); clearInterval(monsterInterval);
    combatInterval = null; monsterInterval = null;
}
function runCombatTick() {
    if (typeof bossIntroRunning === 'function' && bossIntroRunning()) return; // the boss name card first, then the fight
    if (combatPaused) {
        if (isVipActive()) return;
        combatPaused = false;
        updatePauseButton();
    }
    const derived = getDerivedStats();
    let alive = getAliveMonsters();
    if (alive.length === 0) {
        monstersList.forEach(m => { if (m.hp <= 0 && !m.rewarded) awardKill(m); });
        if (monstersList.length > 0) onStageCleared();
        return;
    }
    if (player.hp <= 0) { if (towerIsActive()) towerAllyAttacks(); return; }

    attackCount++;
    if (towerIsActive()) {
        towerAllyAttacks();
        alive = getAliveMonsters(); // allies may have finished the stage's last monster
        if (alive.length === 0) return;
    }
    tickEnemyStatuses(combatTickMs(derived));

    // ---- Player attack ----
    let targetEnemy = alive[0];
    if (runeN('randomHitCount') > 0 && alive.length > 1 && Math.random() < 0.5) {
        targetEnemy = alive[Math.floor(Math.random() * alive.length)];
    }

    if (runeN('armorBreath') > 0) {
        const brAmt = Math.floor(derived.maxArmor * 0.2);
        player.armor = Math.min(derived.maxArmor, player.armor + brAmt);
        logMessage(`[Rune] Guardian Breath restores ${brAmt} armor`, 'drop');
    }

    if (runeN('fortify') > 0 && attackCount % 3 === 0) {
        const fortAmt = Math.floor(derived.maxArmor * runeN('fortify') / 100);
        player.armor = Math.min(derived.maxArmor, player.armor + fortAmt);
        logMessage(`[Rune] Fortify restores ${fortAmt} armor`, 'drop');
    }

    const stunned = Date.now() < playerStunUntil;
    const aspdSkip = playerDebuffPct('aspd') > 0 && (playerAspdToggle = !playerAspdToggle); // Devour: every other tick
    const attackBlocked = stunned || aspdSkip;
    if (stunned) logMessage('[Stun] You are stunned and cannot attack!', 'winlose');
    const hitChance = Math.min(0.95, Math.max(0.2, (derived.hit - (playerDebuffs.frost > 0 ? 20 : 0) - targetEnemy.flee + 50) / 100));
    if (!attackBlocked && (runeN('hawkEye') > 0 || !!targetEnemy.status || Math.random() <= hitChance)) {
        const firstOnThis = !targetEnemy._struck; // Stunning Strike: first hit against each enemy
        targetEnemy._struck = true;
        const bonusDmg = (firstOnThis ? Math.floor(derived.atk * runeN('firstHitBonus') / 100) : 0);
        const elemMult = player.runes.elementIgnore ? 1 : supportedElemMult(getElementMultiplier(player.equipped.weapon?.element, targetEnemy.element), targetEnemy);
        if (elemMult !== 1 && !player.runes.elementIgnore) {
            logMessage(`[Element] ${elemMult > 1 ? 'Advantage' : 'Resisted'} x${elemMult} vs ${targetEnemy.name}`, elemMult > 1 ? 'drop' : 'combat');
        }
        if (isFirstHitOfBattle && runeN('armorFirstHit') > 0) {
            const gainArmor = Math.floor(derived.maxArmor * runeN('armorFirstHit') / 100);
            player.armor = Math.min(derived.maxArmor, player.armor + gainArmor);
            logMessage(`[Ironclad] First hit restores ${gainArmor} armor`, 'drop');
        }
        // Juggernaut: Titan Strike (+ Titan Blood nodes) adds a share of Max HP; Blood Price spends HP for bonus damage
        let hpBonus = Math.floor(derived.maxHp * (runeN('titanStrike') + skillBonus('hpStrikePct')) / 100);
        if (runeN('bloodPrice') > 0) {
            const cost = Math.floor(player.hp * 0.02);
            if (cost > 0 && player.hp - cost >= 1) { player.hp -= cost; hpBonus += cost * 4; }
        }
        let pDmg = Math.floor((derived.atk + bonusDmg + hpBonus) * elemMult);
        if (Date.now() < playerDebuffs.curseUntil) pDmg = Math.floor(pDmg * 0.8);
        if (targetEnemy.armor) pDmg = Math.floor(pDmg * (1 - targetEnemy.armor / 100));
        if (targetEnemy.isBoss || targetEnemy.isMiniBoss) pDmg = Math.floor(pDmg * (1 + skillBonus('bossDmgPct') / 100));
        if (targetEnemy.iceShieldReady) {
            pDmg = Math.floor(pDmg * 0.8);
            targetEnemy.iceShieldReady = false;
            logMessage(`[Ice Shield] ${targetEnemy.name} blocks 20% of your hit`, 'winlose');
            if (typeof showBossBalloon === 'function') showBossBalloon('Ice Shield blocks 20%!');
        }
        if (targetEnemy.hp > 0 && targetEnemy.hp <= targetEnemy.maxHp * 0.5) pDmg = Math.floor(pDmg * (1 + skillBonus('lowHpDmgPct') / 100));
        if (runeN('giantSlayer') > 0 && (targetEnemy.isBoss || targetEnemy.isMiniBoss)) pDmg = Math.floor(pDmg * (1 + runeN('giantSlayer') / 100));
        if (runeN('monsterHunter') > 0 && !targetEnemy.isBoss && !targetEnemy.isMiniBoss) pDmg = Math.floor(pDmg * (1 + runeN('monsterHunter') / 100));
        if (runeN('sameTarget') > 0) pDmg = Math.floor(pDmg * (1 + 0.1 * sameTargetStreak(targetEnemy))); // Same Target Rune
        if (runeN('ironFortress') > 0 && player.armor > 0) pDmg = Math.floor(pDmg * 3);
        if (runeN('armorStance') > 0 && player.armor > 0) pDmg = Math.floor(pDmg * 1.2);
        if (player.runes.patientReady) { pDmg = pDmg * 4; player.runes.patientReady = false; }
        // Festering: more damage to poisoned or burning enemies
        if (runeN('festering') > 0 && targetEnemy.ailments && (targetEnemy.ailments.poison || targetEnemy.ailments.ignite)) pDmg = Math.floor(pDmg * 1.3);
        // Fortune: 5 crits saved up make this hit 4x
        if ((player.runes.fortuneStacks || 0) >= 5) { pDmg = pDmg * 4; player.runes.fortuneStacks = 0; logMessage('[Fortune] Fortune pays out: 4x damage!', 'levelup'); }
        // Jackpot: LUK/10 % chance (max 15%), plus the Jackpot nodes (these work without the rune), to deal 5x damage
        const jackpotPct = Math.min(15, (runeN('jackpot') > 0 ? heroStat('luk') / 10 : 0) + skillBonus('jackpotPct'));
        if (jackpotPct > 0 && Math.random() * 100 < jackpotPct) { pDmg = pDmg * 5; logMessage('[Jackpot] 5x damage!', 'levelup'); }
        if (runeN('tenfold') > 0 && Math.random() < 0.05) { pDmg = pDmg * 10; logMessage("[Dragon's Gamble] 10x damage!", 'levelup'); }
        if (attackCount % 3 === 0 && runeN('divineLight') > 0) {
            const extra = Math.floor(derived.atk * runeN('divineLight') / 100);
            pDmg += extra;
            logMessage(`[Divine Light] +${extra} bonus damage`, 'levelup');
        }

        const riposteCrit = !!player.runes.riposteReady;
        player.runes.riposteReady = false;
        const surgeBonus = player.runes.surgeReady ? runeN('surgeFocus') : 0;
        player.runes.surgeReady = false;
        const critRoll = () => Math.random() * 100 < derived.crit + surgeBonus;
        const isCrit = (isFirstHitOfBattle && player.runes.alwaysCritFirst) || runeN('relentless') > 0 || riposteCrit || critRoll() || (runeN('luckyCrit') > 0 && critRoll()); // Four-Leaf: a second roll
        playPlayerAttackAnim(isCrit);
        targetEnemy.lastHitCrit = !!isCrit;
        targetEnemy.lastHitElem = (elemMult > 1 && !player.runes.elementIgnore) ? (player.equipped.weapon?.element || null) : null; // element advantage shows the number in that element's colour
        if (isCrit) {
            pDmg = Math.floor(pDmg * (1.5 + (skillBonus('critDmgPct') + setStat('critDmgPct')) / 100));
            const critIdx = monstersList.indexOf(targetEnemy);
            if (critIdx >= 0 && typeof playCritFx === 'function') setTimeout(() => playCritFx(`#monsters-lineup-container > div:nth-child(${critIdx + 1}) img`), 0);
            updateQuestProgress('crit', 1);
            playSfx(attackSfx(true));
            const critVoice = monsterSfxOf(targetEnemy);
            if (!isSlime(targetEnemy) && critVoice && critVoice.damaged) setTimeout(() => playSfx(critVoice.damaged), SLIME_VOICE_DELAY_MS); // monster's hurt voice on crits too
            logMessage(`[Critical!] Attacked ${targetEnemy.name} for critical ${pDmg} damage!`, 'combat');
            critStreak++;
            if (runeN('critSplash') > 0) {
                const pool = getAliveMonsters();
                if (pool.length) {
                    const pick = pool[Math.floor(Math.random() * pool.length)];
                    const splash = Math.max(1, Math.floor(pDmg * 0.2));
                    pick.hp -= splash;
                    logMessage(`[Critical Splash] ${splash} damage to ${pick.name}`, 'drop');
                }
            }
            if (runeN('ironGuard') > 0) player.armor = Math.min(derived.maxArmor, player.armor + Math.floor(derived.maxArmor * runeN('ironGuard') / 100));
            if (runeN('fortitude') > 0 && Math.random() < 0.5) player.runes.fortitudeStacks = (player.runes.fortitudeStacks || 0) + 1;
            player.runes.surgeReady = runeN('surgeFocus') > 0;
            if (runeN('fortune') > 0) player.runes.fortuneStacks = (player.runes.fortuneStacks || 0) + 1;
            if (runeN('critHeal') > 0) healPlayer(Math.floor(getDerivedStats().maxHp * runeN('critHeal') / 100), 'Critical Heal');
            if (critStreak >= 3) {
                critStreak = 0;
                if (runeN('momentum') > 0) healPlayer(Math.floor(getDerivedStats().maxHp * runeN('momentum') / 100), 'Momentum');
            }
        } else {
            critStreak = 0;
            if (isSlime(targetEnemy)) playSlimeHitSfx(attackSfx(false));
            else if (monsterSfxOf(targetEnemy) && monsterSfxOf(targetEnemy).damaged) playMonsterHitSfx(attackSfx(false), monsterSfxOf(targetEnemy).damaged);
            else playSfx(attackSfx(false));
            const atkIdx = monstersList.indexOf(targetEnemy);
            if (atkIdx >= 0 && typeof playAtkFx === 'function') setTimeout(() => playAtkFx(`#monsters-lineup-container > div:nth-child(${atkIdx + 1}) img`), 0);
            logMessage(`[Attack] Hit ${targetEnemy.name} for ${pDmg} damage`, 'combat');
        }
        if (runeN('sharedDamage') > 0 && alive.length > 1) {
            const share = Math.max(1, Math.floor(pDmg / alive.length));
            alive.forEach(e => { e.hp -= share; });
            logMessage(`[Shared Pain] Damage split: ${share} to each of ${alive.length} enemies`, 'drop');
        } else {
            targetEnemy.hp -= pDmg;
        }
        // Skofnung (capstone): a critical hit strikes a second time for part of its damage
        if (isCrit && skillBonus('skofnungEcho') > 0 && targetEnemy.hp > 0) {
            const echo = Math.max(1, Math.floor(pDmg * skillBonus('skofnungEcho') / 100));
            targetEnemy.hp -= echo;
            // its own sky-blue number a moment after the crit (the crit number leaves it out, like bolts)
            targetEnemy._boltDmg = (targetEnemy._boltDmg || 0) + echo;
            const echoIdx = monstersList.indexOf(targetEnemy);
            if (echoIdx >= 0) showCombatText(`#monsters-lineup-container > div:nth-child(${echoIdx + 1}) img`, String(echo), 'echo', typeof fxMs === 'function' ? fxMs(180) : 180);
            logMessage(`[Skofnung] Second strike: ${echo} damage to ${targetEnemy.name}`, 'drop');
        }
        if (runeN('splash') > 0 && Math.random() < 0.2) {
            const idx = monstersList.indexOf(targetEnemy);
            const behind = monstersList.slice(idx + 1).find(e => e.hp > 0);
            if (behind) {
                const splashDmg = Math.max(1, Math.floor(pDmg * 0.2));
                behind.hp -= splashDmg;
                logMessage(`[Splash] ${splashDmg} damage to ${behind.name} behind ${targetEnemy.name}`, 'drop');
            }
        }
        battlePlayerHits++;
        // Poison and ignite: Venom / Ember runes and the Toxin nodes; each tick is a share of this hit
        if (targetEnemy.hp > 0) {
            // Blight Vow (Berserker capstone): every 3rd attack applies the ailment of the path the hero took
            // (attack speed, not crits: this style raises AGI and DEX)
            const vowPath = attackCount % 3 === 0 && skillBonus('blightVow') > 0 ? skillAilmentPath(skillTakenList()) : null;
            const poisonCh = runeN('venom') + skillBonus('poisonPct');
            if (vowPath === 'poison' || (poisonCh > 0 && Math.random() * 100 < poisonCh)) applyAilment(targetEnemy, 'poison', pDmg);
            const igniteCh = runeN('ember') + skillBonus('ignitePct');
            if (vowPath === 'ignite' || (igniteCh > 0 && Math.random() * 100 < igniteCh)) applyAilment(targetEnemy, 'ignite', pDmg);
        }
        // Titan's Pulse: every 4th attack hits every enemy for a share of Max HP
        if (runeN('titanPulse') > 0 && attackCount % 4 === 0) {
            const pulse = Math.floor(derived.maxHp * runeN('titanPulse') / 100);
            getAliveMonsters().forEach(e => { e.hp -= pulse; });
            logMessage(`[Titan's Pulse] ${pulse} damage to every enemy`, 'levelup');
        }
        spreadIgniteFromDead(); // a burning enemy killed by this hit passes its fire on
        if (targetEnemy.hp > 0 && runeN('freezeTouch') > 0 && Math.random() < 0.10) applyEnemyStatus(targetEnemy, 'freeze');
        if (targetEnemy.hp > 0 && runeN('rockCurse') > 0 && Math.random() < 0.10) applyEnemyStatus(targetEnemy, 'rock');
        if (targetEnemy.hp > 0 && runeN('stunTouch') > 0 && Math.random() < 0.10) applyStunStatus(targetEnemy);
        if (runeN('rangeStun') > 0 && Math.random() < 0.20) {
            const casters = getAliveMonsters().filter(m => ['range', 'mage', 'healer'].includes(roleOf(m)) && !m.status);
            if (casters.length) applyStunStatus(casters[Math.floor(Math.random() * casters.length)]);
        }
        // Bolts: 4 bolts of their element, each BOLT_MATK_RATIO (30%) of MATK (element advantage applies as for other attacks).
        // Each element rolls its own chance: the bolt rune's chance (10% when picked) + that element's bolt % from
        // Arcane skill nodes + Arcane Strike (capstone, added to every element). Bolts that proc on the same hit
        // are shown one cast after another, never at the same time.
        const BOLT_ELEMENT = { fireBolt: 'fire', coldBolt: 'water', thunderBolt: 'wind', rockBolt: 'earth' };
        const BOLT_SKILL = { fireBolt: 'boltFire', coldBolt: 'boltWater', thunderBolt: 'boltWind', rockBolt: 'boltEarth' };
        const arcaneStrike = skillBonus('arcaneStrike');
        let castsThisHit = 0;
        ['fireBolt', 'coldBolt', 'thunderBolt', 'rockBolt'].forEach(id => {
            const ch = runeN(id) + skillBonus(BOLT_SKILL[id]) + arcaneStrike;
            if (ch > 0 && Math.random() * 100 < ch) {
                const boltIdx = monstersList.indexOf(targetEnemy);
                let landed = 0;
                const boltDmgs = []; // each bolt's damage, shown as its own number when that bolt explodes
                for (let b = 0; b < 4; b++) {
                    if (targetEnemy.hp <= 0) break;
                    const bolt = Math.max(1, boltRuneDamage(Math.floor(derived.matk * BOLT_MATK_RATIO * getElementMultiplier(BOLT_ELEMENT[id], targetEnemy.element) * (1 + skillBonus('boltDmgPct') / 100)), targetEnemy, derived)); // Arcane: Bolt damage nodes; damage runes apply too
                    targetEnemy.hp -= bolt;
                    targetEnemy._boltDmg = (targetEnemy._boltDmg || 0) + bolt; // bolts show their own numbers, so the hit number leaves them out
                    landed++;
                    boltDmgs.push(bolt);
                    logMessage(`[Bolt] ${ELEMENTS[BOLT_ELEMENT[id]].name} Bolt hits ${targetEnemy.name} for ${bolt} damage`, 'drop');
                }
                // Each bolt falls from the top right onto the monster and explodes (js/bolt-fx.js)
                if (landed && boltIdx >= 0 && typeof playBoltFx === 'function') playBoltFx(BOLT_ELEMENT[id], `#monsters-lineup-container > div:nth-child(${boltIdx + 1}) img`, landed, castsThisHit * BOLT_CAST_GAP_MS, boltDmgs);
                if (landed) castsThisHit++;
            }
        });
        if (runeN('instantKill') > 0 && targetEnemy.hp > 0 && !targetEnemy.isBoss && !targetEnemy.isMiniBoss && Math.random() < 0.01) {
            targetEnemy.hp = 0;
            logMessage(`[Death Whisper] ${targetEnemy.name} is struck down instantly!`, 'drop');
        }
        if (runeN('vampire') > 0) healPlayer(Math.floor(pDmg * runeN('vampire') / 100), 'Vampire');
        if (runeN('babyVampire') > 0) healPlayer(Math.floor(pDmg * runeN('babyVampire') / 100), 'Baby Vampire');
        // Enemy behind the one hit (next in the lineup): Chaos Rune 50% ATK, Backstab Rune 20% ATK
        const lineup = getAliveMonsters();
        const behindEnemy = lineup[lineup.indexOf(targetEnemy) + 1];
        if (behindEnemy && behindEnemy.hp > 0) {
            [[runeN('randomHitCount') > 0 ? 50 : 0, 'Chaos'], [runeN('backstab'), 'Backstab']].forEach(([pct, label]) => {
                if (!pct || behindEnemy.hp <= 0) return;
                const dmg = Math.max(1, Math.floor(derived.atk * pct / 100));
                behindEnemy.hp -= dmg;
                logMessage(`[${label}] ${behindEnemy.name} takes ${dmg} damage behind the target`, 'drop');
            });
        }
    } else {
        critStreak = 0;
        if (!attackBlocked) playPlayerAttackAnim(false); // the swing plays on a miss too
        if (!attackBlocked) {
            const di = monstersList.indexOf(targetEnemy);
            if (di >= 0) setTimeout(() => showCombatText(`#monsters-lineup-container > div:nth-child(${di + 1}) img`, 'DODGE', 'miss'), 0);
            playSfx(SFX.miss);
        }
        logMessage(`[Miss] Attack on ${targetEnemy.name} missed!`, 'combat');
        if (runeN('focus') > 0) healPlayer(Math.floor(getDerivedStats().maxHp * runeN('focus') / 100), 'Focus');
        if (runeN('shieldRecovery') > 0) player.armor = Math.min(derived.maxArmor, player.armor + Math.floor(derived.maxArmor * runeN('shieldRecovery') / 100));
        if (runeN('patientStrike') > 0) player.runes.patientReady = true;
    }
    isFirstHitOfBattle = false;

    // ---- Kills ----
    // Split on death (Lv. 1 Giant Moss Slime): once dead, spawn slimes that keep the fight going
    monstersList.forEach(m => {
        if (m.hp > 0 || !m.splitOnDeath || m.splitDone) return;
        m.splitDone = true;
        logMessage(`[Split] ${m.name} splits into ${m.splitOnDeath} slimes!`, 'winlose');
        if (typeof showBossBalloon === 'function') showBossBalloon('Divide and Slime!');
        for (let i = 0; i < m.splitOnDeath; i++) {
            const slime = makeUnit(levelScaled(BASE_15.slime, activeMap.levelReq), stageMultiplier());
            monstersList.push({ ...slime, element: m.element, isBoss: false, isMiniBoss: false, rewarded: false });
        }
    });
    const newlyDead = monstersList.filter(m => m.hp <= 0 && !m.rewarded);
    if (runeN('killBlast') > 0 && newlyDead.length > 0) {
        const blast = Math.floor(derived.atk * runeN('killBlast') / 100) * newlyDead.length;
        getAliveMonsters().forEach(m => { m.hp -= blast; });
        logMessage(`[Shockwave] ${blast} damage to all monsters`, 'drop');
    }
    if (runeN('killStun') > 0 && newlyDead.length > 0) {
        getAliveMonsters().forEach(applyStunStatus);
        logMessage(`[Stun Burst] All enemies are stunned for 2 seconds!`, 'drop');
    }
    monstersList.forEach(m => { if (m.hp <= 0 && !m.rewarded) awardKill(m); });
    updateUI();

    alive = getAliveMonsters();
    if (alive.length === 0) {
        onStageCleared();
        return;
    }

    updateUI();
}

// Time between stages: faster movement means a shorter run (3 m/s = 2 seconds)
// Time between stages: faster movement means a shorter walk. VIP skips the walk.
function stageDelay() {
    if (isVipActive()) return 300;
    const mv = getDerivedStats().movementSpeed || 3;
    return Math.max(400, Math.round(6000 / mv));
}

function onStageCleared() {
    if (stageClearing) return;
    stageClearing = true;
    stopCombatTimers(); combatRunId++;
    updateUI(); // draws the last kills so their death animations start (the lineup only starts a death when it is drawn)
    logMessage(`[Stage Cleared] Stage ${currentStage} completed!`, 'drop');
    const sid = combatSessionId;
    const wasBossStage = isBossStage(); // read before the stage number moves on
    const clearElapsed = towerElapsedMs(); // tower time at the moment the floor is cleared
    const wasFadeStage = wasBossStage; // only boss stages fade out to black when cleared

    // A boss stays on screen for its damaged and death animations (BOSS_DEATH_STAY_MS); the stage waits for that
    // Every dead monster, the last one included, plays its death animation before the stage ends
    const bossStayLeft = monstersList.reduce((t, x) => (x.hp <= 0)
        ? Math.max(t, (x._deathAt || Date.now()) + monsterDeathTotalMs(x) - Date.now()) : t, 0)
        + (typeof slowmoExtraMs === 'function' ? slowmoExtraMs() : 0); // a boss's last-hit slow motion stretches its death
    setTimeout(() => {
        if (sid !== combatSessionId) return; // player left combat before the stage ended
        const proceedNext = () => {
            if (sid !== combatSessionId) return;
            stageClearing = false;
            // Stage-end regen (10% Max HP) happens when the next round starts, before new monsters appear
            healPlayer(Math.ceil(getDerivedStats().maxHp * 0.1), 'stage');
            showCombatText('#combat-player-sprite', 'REGENERATED', 'heal');
            if (currentMode === 'tower') { grantTowerFloorReward(currentStage); if (typeof reportTowerFloor === 'function') reportTowerFloor(currentStage); }
            currentStage++;

            if (currentMode === 'tower' && currentStage > maxStages) {
                if (typeof resetMapRunes === 'function') resetMapRunes();
                grantTowerRunReward();
                sendTowerFriendRewards();
                logMessage(`[Tower] The Warded Tower is cleared!`, 'levelup');
                showModal("Warded Tower Cleared!", '', buildMapSummaryHTML('win', 'Return to Tower'), () => switchView('tower'));
                updateUI();
                saveGame();
                return;
            }

            if (currentMode === 'event' && currentStage > maxStages) {
                if (typeof resetMapRunes === 'function') resetMapRunes();
                recordEventSweep(currentEvent, currentEventMapKey, stageSummary); // unlocks Sweep for this map
                logMessage(`[Event] ${activeMap.title} cleared!`, 'levelup');
                showModal("Event Cleared!", '', buildMapSummaryHTML('win', 'Return to Events'), () => switchView('events'));
                updateUI();
                saveGame();
                return;
            }

            if ((currentMode === 'voidtest' || currentMode === 'bossmap') && currentStage > maxStages) {
                if (typeof resetMapRunes === 'function') resetMapRunes();
                showModal('', '', buildMapSummaryHTML('win', 'Return to Events'), () => switchView('events'));
                updateUI();
                saveGame();
                return;
            }

            if (currentMode === 'campaign' && currentStage > maxStages) {
                if (typeof resetMapRunes === 'function') resetMapRunes();
                if (!player.clearedMaps) player.clearedMaps = {};
                const clearKey = `${currentPath}:${activeMap.dropKey}`;
                const firstClear = !player.clearedMaps[clearKey];
                // Clear count and best rewards: a map cleared 3 times can be swept from the map select page
                if (!player.clearCounts) player.clearCounts = {};
                if (!firstClear && !player.clearCounts[clearKey]) player.clearCounts[clearKey] = 1; // cleared before counts started
                player.clearCounts[clearKey] = (player.clearCounts[clearKey] || 0) + 1;
                recordCampaignSweep(clearKey, stageSummary);
                player.clearedMaps[clearKey] = true;
                if (firstClear) {
                    const diamondBonus = 1;
                    player.diamonds += diamondBonus;
                    logMessage(`[First Clear] ${activeMap.title} cleared for the first time: +${diamondBonus} Diamond!`, 'levelup');
                }
                const pool = typeof GEAR_POOL !== 'undefined' ? (GEAR_POOL[activeMap.dropKey || 'map1'] || GEAR_POOL.map1) : [];
                const template = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : { name: "Explorer's Blade", slot: "weapon", levelReq: 1, stats: { atk: 15 } };
                const reward = generatePoEItem(template, 3, 1);
                addItemToInventory(rollSetForDrop(reward));

                showModal('', '', buildMapSummaryHTML('win'), () => switchView('expeditions'));
                scheduleAutoRejoin(currentPath === 'final'); // VIP Auto Rejoin
                return;
            }

            if (currentMode === 'daily' && currentStage > maxStages) {
                logMessage(`[Daily] Daily Challenge cleared! Gold chest awarded`, 'levelup');
                getEventState().dailyCleared = true;
                updateUI();
                saveGame();
                openChest('gold');
                switchView('town');
                return;
            }

            const titleEl = document.getElementById('node-title');
            if (currentMode === 'endless') {
                if (titleEl) titleEl.innerText = `Void Tower — Wave ${currentStage}`;
            } else {
                if (titleEl) titleEl.innerText = `${activeMap.title} — Stage ${currentStage} / ${maxStages} ${isBossStage() ? '(Boss)' : ''}`;
            }

            // Layers and positions swap first; the stage's monsters and ticks start after that
            const enterNextStage = () => changeEarthLayers().then(() => {
                if (sid !== combatSessionId) return; // left combat while the next stage loaded
                // Mini boss and boss stages fade in from black; monsters and timers start once the black is gone
                if (isBossStage()) stageFadeIn(); else stageFadeSet(0, 400);
                whenCombatCoversClear(() => {
                    if (sid !== combatSessionId) return;
                    startCombatTimers(getDerivedStats());
                    spawnStageMonsters();
                });
            });
            // Leaving a mini boss or boss stage: fade to black as the player moves on (not at the clear,
            // so the Next Stage button and the rewards stay visible while they wait)
            if (wasFadeStage) {
                stageFadeSet(1, 500);
                setTimeout(() => { if (sid === combatSessionId) enterNextStage(); }, 550);
            } else {
                enterNextStage();
            }
        };

        const continueRun = () => {
            // Last stage: go straight to the result screen (no "next chapter" step before it)
            if (currentStage >= maxStages) { proceedNext(); return; }
            if (isRuneDueAfter(currentStage) && currentStage < maxStages) {
                checkRuneSelectionPrompt(proceedNext);
            } else {
                proceedNext(); // every stage moves on by itself (no Next Stage button)
            }
        };
        if (wasBossStage && currentStage < maxStages && currentMode !== 'tower') { // the Tower shows its result only at the end
            // Boss stage completed (not the last stage): show the result right away; closing it moves on
            showModal("Boss Defeated!", '', buildMapSummaryHTML('win', `Continue to Stage ${currentStage + 1}`, false, 'Boss Defeated'), () => continueRun());
        } else if (wasBossStage) {
            // Final boss: its result is the map result shown by proceedNext, so only the sound plays here
            continueRun();
        } else {
            continueRun();
        }
    }, Math.max(stageDelay(), bossStayLeft));
}


// Leaving a battle needs two taps: the first arms it and shows a prompt, the second within 3 seconds confirms
let combatReturnArmed = null;
// The return button shows its pressed picture while armed
function setReturnArmed(on) {
    document.getElementById('combat-return-btn')?.classList.toggle('armed', on);
}
function combatReturnClick() {
    if (combatReturnArmed) {
        clearTimeout(combatReturnArmed);
        combatReturnArmed = null;
        setReturnArmed(false);
        returnToTown();
        return;
    }
    setReturnArmed(true);
    showCombatText('#combat-return-btn', 'Tap again to leave', 'below');
    combatReturnArmed = setTimeout(() => { combatReturnArmed = null; setReturnArmed(false); }, 3000);
}

function returnToTown() {
    if (combatReturnArmed) { clearTimeout(combatReturnArmed); combatReturnArmed = null; }
    setReturnArmed(false);
    stopCombatTimers(); combatRunId++;
    removeGuideSpotlight();
    combatPaused = false;
    updatePauseButton();
    if (typeof resetMapRunes === 'function') resetMapRunes();
    // Warded Tower: leaving partway still pays the highest floor cleared (once) and the friends' share
    const leftTower = currentMode === 'tower';
    if (currentMode === 'tower' && towerParty) { grantTowerRunReward(); sendTowerFriendRewards(); }
    switchView(leftTower ? 'tower' : 'town');
    logMessage(`[System] Safely returned to Haven of Dawn`, 'winlose');
}

// ---------- STAGE RESULT / PAUSE ----------
function newStageSummary(stage) {
    return { stage, gold: 0, baseExp: 0, jobExp: 0, items: [], runes: [], log: [] };
}

function recordStageLog(msg, type) {
    if (stageSummary) stageSummary.log.push({ msg, type });
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function logClassFor(type) {
    return type === 'combat' ? "text-red-400" : (type === 'winlose' ? "text-blue-400 font-bold" : (type === 'drop' ? "text-yellow-400 font-bold" : (type === 'levelup' ? "text-purple-400 font-bold" : "text-slate-300")));
}

// The big YOU WIN / YOU LOSE banner: gold glow for a win, red for a loss, with a shine sweep (CSS in index.html)
function summaryBannerHTML(kind) {
    const win = kind === 'win';
    // Win only: gold sparks float up over the background (CSS in index.html)
    // Gold confetti: bursts from the middle of the banner and fades out after about 5 seconds, then stops
    const sparks = win ? Array.from({ length: 40 }, () => {
        const r = (a, b) => a + Math.random() * (b - a);
        const color = ['#fde047', '#facc15', '#fbbf24', '#f59e0b', '#fff7c2'][Math.floor(Math.random() * 5)];
        return `<span class="summary-spark" style="left:${r(40, 60).toFixed(1)}%; top:${r(30, 50).toFixed(1)}%; width:${r(4, 7).toFixed(1)}px; height:${r(6, 10).toFixed(1)}px; background:${color}; --dx:${r(-170, 170).toFixed(0)}px; --dy:${r(-90, 150).toFixed(0)}px; --rot:${r(-540, 540).toFixed(0)}deg; animation-delay:${r(0, 0.4).toFixed(2)}s;"></span>`;
    }).join('') : '';
    return `<div class="summary-banner ${win ? 'win' : 'lose'}"><img src="assets/summary/${win ? 'win' : 'lose'}_glow_q85.webp" alt="${win ? 'You Win' : 'You Lose'}"><span class="summary-shine"></span>${sparks}</div>`;
}
function buildMapSummaryHTML(kind, returnLabel = 'Return to Expedition Gates', guideHint = false, headerText = '') {
    const s = stageSummary || newStageSummary(currentStage);
    const label = escapeHtml(kind === 'win' && activeMap ? activeMap.title : (document.getElementById('node-title')?.innerText || `Stage ${s.stage}`));
    const fmt = n => Number(n).toLocaleString();
    const card = (title, value, cls) => `<div class="border border-slate-800 rounded-xl p-2 text-center min-w-0" style="background:rgba(2,6,23,.7);"><div class="text-[10px] text-slate-500 uppercase">${title}</div><div class="text-sm font-bold font-mono truncate ${cls}">${value}</div></div>`;
    const section = (title, count, body, open = true) => `<details ${open ? 'open' : ''} class="border border-slate-800 rounded-xl p-3" style="background:rgba(2,6,23,.7);"><summary class="cursor-pointer text-xs font-bold text-slate-300 select-none">${title} <span class="text-slate-500">(${count})</span></summary><div class="mt-2 text-[11px] text-slate-300 flex flex-col gap-1">${body}</div></details>`;
    // Items as icons; a click opens the item's detail (the same detail menu as the inventory)
    // Same plain items (materials, planks, potions) share one slot with a count; gear stays one slot per piece
    const dropGroups = [], dropByKey = {};
    s.items.forEach((i, idx) => {
        const key = i.slot ? 'gear' + idx : 'name:' + i.name;
        if (!dropByKey[key]) { dropByKey[key] = { item: i, idx, qty: 0 }; dropGroups.push(dropByKey[key]); }
        dropByKey[key].qty += (i.qty || 1);
    });
    const itemBody = s.items.length
        ? `<div class="flex flex-wrap gap-2">${dropGroups.map(g => `<button onclick="showResultItemDetail(${g.idx})" title="${escapeHtml(g.item.name)}" class="cursor-pointer rounded-lg border border-slate-700 bg-slate-950 hover:border-amber-400 p-1 relative" style="width:64px;height:64px;display:flex;align-items:center;justify-content:center;">${itemIconHTML(g.item, 50)}${g.item.slot && g.item.rarity ? `<span class="absolute pointer-events-none" style="left:4px; top:4px; right:4px; bottom:4px; border:2px solid ${RARITY_HEX[g.item.rarity] || '#94a3b8'}; border-radius:6px; box-shadow: inset 0 0 6px ${RARITY_HEX[g.item.rarity] || '#94a3b8'}66;"></span>` : ''}${g.qty > 1 ? `<span class="absolute bottom-0 right-1 text-[11px] font-bold text-amber-200">x${g.qty}</span>` : ''}</button>`).join('')}</div>`
        : '<div class="text-slate-500">No item dropped</div>';
    const runeBody = s.runes.length ? s.runes.map(r => `<div class="${(RARITY_INFO[r.rarity] || RARITY_INFO[1]).text}">${escapeHtml(r.text)}</div>`).join('') : '<div class="text-slate-500">No rune picked</div>';
    const logBody = s.log.length ? `<div class="max-h-48 overflow-y-auto font-mono text-[10px] flex flex-col gap-0.5">${s.log.map(l => `<div class="${logClassFor(l.type)}">${l.msg}</div>`).join('')}</div>` : '<div class="text-slate-500">No log</div>';
    const statCards = (kind === 'win')
        ? card('Gold', `+${fmt(s.gold)}`, 'text-yellow-300') + card('Base EXP', `+${fmt(s.baseExp)}`, 'text-blue-300') + card('Job EXP', `+${fmt(s.jobExp)}`, 'text-purple-300')
        : card('Killed by', escapeHtml(lastHitBy || 'Unknown'), 'text-red-300') + card('Stage Died', `Stage ${currentStage}${currentMode !== 'endless' && maxStages < 999 ? ' / ' + maxStages : ''}`, 'text-slate-200') + card('Base EXP', `+${fmt(s.baseExp)}`, 'text-blue-300') + card('Job EXP', `+${fmt(s.jobExp)}`, 'text-purple-300') + card('Gold', `+${fmt(s.gold)}`, 'text-yellow-300');
    const title = kind === 'win'
        ? '' // the win banner replaces the "Map Cleared" heading

        : ''; // the banner is the heading after a defeat too
    // All three sections start collapsed; the Return button sits in the window's top-right corner (see showModal)
    const sections = kind === 'win'
        ? section('Item Drop', s.items.length, itemBody, false) + section('Rune Picked', s.runes.length, runeBody, false) + section('Fight Log', s.log.length, logBody, false)
        : section('Fight Log', s.log.length, logBody, false) + section('Item Drop', s.items.length, itemBody, false) + section('Rune Picked', s.runes.length, runeBody, false);
    // Return button: top-right corner of the window (the window is the modal panel, which is position:relative)
    const returnBtn = `<button onclick="closeModal()" title="${escapeHtml(returnLabel)}" class="summary-return cursor-pointer" style="position:absolute; top:12px; right:12px; z-index:2; padding:0; border:0; background:transparent;"><img src="assets/cha/button/returnbuttonsmall_q85.webp" alt="${escapeHtml(returnLabel)}" style="width:72px; height:auto; display:block;"></button>`;
    const header = title ? `<div class="flex items-center justify-between gap-3">${title}</div>` : '';
    // After a defeat: the main page's refining menu icon links to the Refining page to improve gear
    const powerBox = kind === 'win' ? '' : `<div class="flex flex-col gap-2">`
        + `<button onclick="goFromResult('blacksmith')" class="${guideHint ? 'guide-flash-link ' : ''}flex items-center gap-3 bg-slate-950 border border-amber-700/50 rounded-xl p-2 text-left cursor-pointer hover:bg-slate-900 transition"><img src="assets/page01/articanbutton_q85.webp" alt="" style="width:64px;height:64px;object-fit:contain;flex:none"><span class="text-xs font-bold text-amber-300">Lost this stage? Make your gear stronger at the Refining.</span></button>`
        + `<button onclick="goFromResult('character')" class="flex items-center gap-3 bg-slate-950 border border-amber-700/50 rounded-xl p-2 text-left cursor-pointer hover:bg-slate-900 transition"><img src="assets/page01/characterbutton_q85.webp" alt="" style="width:64px;height:64px;object-fit:contain;flex:none"><span class="text-xs font-bold text-amber-300">Check your upgrade status and skills on the Character.</span></button>`
        + `</div>`;
    return `<div class="flex flex-col gap-3 text-left">${returnBtn}${summaryBannerHTML(kind)}${header}<div class="grid grid-cols-2 sm:grid-cols-3 gap-2">${statCards}</div>${towerRewardHTML()}${powerBox}<div class="flex flex-col gap-2">${sections}</div></div>`;
}

// Result-screen quick link: close the result without running its return action, then open the page
function goFromResult(view) {
    window.modalCallback = null;
    closeModal();
    switchView(view);
}
// VIP auto-rune: when the rune window opens, the rarest offered rune is picked for the player
// (a tie between equally rare runes is picked at random)
function scheduleVipAutoRune(choices) {
    if (!player.vipAutoRune || !isVipActive() || !choices || choices.length === 0) return;
    const rar = id => (RUNE_DEFS[id] && RUNE_DEFS[id].rarity) || 0;
    const top = Math.max(...choices.map(rar));
    const rarest = choices.filter(id => rar(id) === top);
    const pick = rarest[Math.floor(Math.random() * rarest.length)];
    setTimeout(() => { if (isRuneOffered(pick)) selectRuneChoice(pick, window.runeCallback); }, 400);
}
function toggleVipAutoRune() {
    if (!isVipActive()) return;
    player.vipAutoRune = !player.vipAutoRune;
    updatePauseButton();
    showCombatText('#combat-auto-rune-btn', player.vipAutoRune ? 'Auto Rune ON' : 'Auto Rune OFF', player.vipAutoRune ? 'heal' : 'resoff');
    saveGame();
}

// VIP Auto Rejoin: after a campaign map is cleared or failed, the result stays up for a few seconds
// (with a countdown and a Stop button), then the same map starts again. Closing the result yourself cancels it.
const AUTO_REJOIN_SECONDS = 5;
let autoRejoinTimer = null;
function autoRejoinOn() { return !!player.vipAutoRejoin && isVipActive(); }
function toggleAutoRejoin() {
    if (!isVipActive()) return;
    player.vipAutoRejoin = !player.vipAutoRejoin;
    if (!player.vipAutoRejoin) cancelAutoRejoin();
    updateAutoRejoinButton();
    showCombatText('#combat-rejoin-btn', player.vipAutoRejoin ? 'Auto Rejoin ON' : 'Auto Rejoin OFF', player.vipAutoRejoin ? 'heal' : 'resoff');
    saveGame();
}
function stopAutoRejoin() {
    player.vipAutoRejoin = false;
    cancelAutoRejoin();
    updateAutoRejoinButton();
    saveGame();
}
function cancelAutoRejoin() {
    clearInterval(autoRejoinTimer);
    autoRejoinTimer = null;
    document.getElementById('auto-rejoin-count')?.remove();
}
function updateAutoRejoinButton() {
    const btn = document.getElementById('combat-rejoin-btn');
    if (!btn) return;
    btn.classList.toggle('hidden', !isVipActive() || currentMode !== 'campaign'); // campaign maps only
    btn.classList.toggle('on', autoRejoinOn()); // the press picture and a green glow show while on
    btn.title = 'Auto Rejoin (VIP): ' + (autoRejoinOn() ? 'On' : 'Off');
}
function scheduleAutoRejoin(final) {
    if (!autoRejoinOn()) return;
    cancelAutoRejoin();
    const modalEl = document.getElementById('game-modal');
    const area = document.getElementById('modal-content-area');
    if (!modalEl || !area) return;
    let left = AUTO_REJOIN_SECONDS;
    const box = document.createElement('div');
    box.id = 'auto-rejoin-count';
    box.style.cssText = 'display:flex; align-items:center; justify-content:center; gap:12px; margin:0 0 10px; padding:8px 12px; border-radius:10px; background:rgba(16,185,129,.15); border:1px solid #10b981; color:#a7f3d0; font-weight:700;';
    box.innerHTML = '<span id="auto-rejoin-text"></span><button onclick="stopAutoRejoin()" style="padding:4px 14px; border-radius:8px; background:#7f1d1d; color:#fff; font-weight:800; cursor:pointer;">Stop</button>';
    area.prepend(box);
    const render = () => { const t = document.getElementById('auto-rejoin-text'); if (t) t.textContent = `Auto Rejoin: the same map starts in ${left}s`; };
    render();
    autoRejoinTimer = setInterval(() => {
        if (modalEl.classList.contains('hidden')) { cancelAutoRejoin(); return; } // the player closed the result
        left--;
        if (left > 0) { render(); return; }
        cancelAutoRejoin();
        if (!autoRejoinOn()) return;
        closeModal(); // the normal return to the Expedition Gates (clean-up), then start again
        startExpedition('campaign', final ? { final: true } : {});
    }, 1000);
}

function toggleCombatPause() {
    if (!isVipActive()) return;
    combatPaused = !combatPaused;
    updatePauseButton();
    showCombatText('#combat-pause-btn', combatPaused ? 'Paused' : 'Resumed', combatPaused ? 'resoff' : 'heal');
    logMessage(combatPaused ? '[System] Combat paused' : '[System] Combat resumed', 'winlose');
}

function updatePauseButton() {
    const btn = document.getElementById('combat-pause-btn');
    if (!btn) return;
    btn.classList.toggle('hidden', !isVipActive());
    btn.title = combatPaused ? 'Resume' : 'Pause';
    btn.classList.toggle('paused', combatPaused); // press graphic while paused
    updateSpeedButton();
    updateAutoRejoinButton();
    const ar = document.getElementById('combat-auto-rune-btn');
    if (ar) {
        ar.classList.toggle('hidden', !isVipActive());
        ar.title = 'Auto Rune: ' + (player.vipAutoRune ? 'On' : 'Off');
        ar.classList.toggle('on', !!player.vipAutoRune); // press graphic while on
    }
}

// ---------- EVENTS ----------
// Each event allows 3 plays per day (per event). Daily Challenge also locks once cleared that day.
const EVENT_LIMIT = 3;
const EVENT_CONFIG = {
    gold: { name: "Gold Frenzy", desc: "Monsters at x1.5 HP and damage. Gold x2, but no EXP. No item drops." },
    xp: { name: "Wisdom Trial", desc: "Monsters at x1.5 HP and damage. Base and Class EXP x2, but no Gold. No item drops." }
};
const EVENT_MAPS = {
    gold: [
        { mapKey: 'map10', label: 'Copper Mines', sub: 'Campaign Lv. 10' },
        { mapKey: 'map30', label: 'Silver Vault', sub: 'Campaign Lv. 30' },
        { mapKey: 'map50', label: "Dragon's Hoard", sub: 'Campaign Lv. 50' }
    ],
    xp: [
        { mapKey: 'map10', label: 'Moonlit Grove', sub: 'Campaign Lv. 10' },
        { mapKey: 'map30', label: 'Sage Library', sub: 'Campaign Lv. 30' },
        { mapKey: 'map50', label: 'Starfall Peak', sub: 'Campaign Lv. 50' }
    ]
};

function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Resets the play counters when the date changes
function getEventState() {
    if (!player.events || player.events.date !== todayKey()) {
        player.events = { date: todayKey(), plays: { daily: 0, gold: 0, xp: 0, tower: 0 }, dailyCleared: false };
    }
    return player.events;
}

// ---------- CAMPAIGN SWEEP ----------
// A campaign map cleared 3 times or more can be swept from the map select page: it costs 1 stamina like a run and
// pays the best clear's Gold and EXP plus the map's clear reward (one Rarity 3 gear piece). Monster item drops are
// not included. Records live in player.campaignSweep['earth:map10'] = { gold, baseExp, jobExp }.
const CAMPAIGN_SWEEP_CLEARS = 3;
function campaignClearCount(key) { return (player.clearCounts && player.clearCounts[key]) || 0; }
function campaignSweepRecord(key) { return (player.campaignSweep && player.campaignSweep[key]) || null; }
function campaignSweepReady(key) { return campaignClearCount(key) >= CAMPAIGN_SWEEP_CLEARS && !!campaignSweepRecord(key); }
function recordCampaignSweep(key, summary) {
    if (!key || !summary) return;
    if (!player.campaignSweep) player.campaignSweep = {};
    const rec = { gold: summary.gold || 0, baseExp: summary.baseExp || 0, jobExp: summary.jobExp || 0 };
    const old = player.campaignSweep[key];
    if (!old || rec.baseExp + rec.gold > old.baseExp + old.gold) player.campaignSweep[key] = rec;
}
function sweepCampaign(key) {
    if (!campaignSweepReady(key)) { floatFailAt(`Clear this map ${CAMPAIGN_SWEEP_CLEARS} times to unlock Sweep`); return; }
    if (typeof staminaSpendCampaign === 'function' && !staminaSpendCampaign()) return; // none left: the refill window opens
    const rec = campaignSweepRecord(key);
    const gold = rec.gold || 0;
    const baseExp = player.baseLv >= MAX_BASE_LV ? 0 : (rec.baseExp || 0);
    const jobExp = player.jobLv >= MAX_CLASS_LV ? 0 : (rec.jobExp || 0);
    player.gold += gold;
    player.baseExp += baseExp;
    player.jobExp += jobExp;
    if (gold > 0) updateQuestProgress('gold', gold);
    // The map's clear reward: one Rarity 3 gear piece from its drop pool, as on a real clear
    const dropKey = key.split(':')[1];
    const pool = typeof GEAR_POOL !== 'undefined' ? (GEAR_POOL[dropKey] || GEAR_POOL.map1) : [];
    if (pool.length > 0) addItemToInventory(rollSetForDrop(generatePoEItem(pool[Math.floor(Math.random() * pool.length)], 3, 1)));
    player.clearCounts[key] = campaignClearCount(key) + 1;
    checkLevelUps();
    const fmt = n => Number(n).toLocaleString();
    const text = `+${fmt(gold)} Gold, +${fmt(baseExp)} Base EXP, +${fmt(jobExp)} Class EXP`;
    logMessage(`[Campaign] Sweep: ${text} and a Rarity 3 gear piece`, 'levelup');
    floatSuccessAt(`Sweep: ${text}`);
    if (gold > 0 && typeof playSfx === 'function') playSfx(SFX.coin);
    updateUI();
    saveGame();
    if (typeof renderMapGateUI === 'function') renderMapGateUI();
}

// ---------- EVENT SWEEP ----------
// Gold Frenzy and Wisdom Trial: once a map is fully cleared, Sweep finishes it at once for one of the day's plays.
// A Sweep pays the rewards of your best full clear of that map (best = most Gold for Gold Frenzy, most Base EXP
// for Wisdom Trial). Records live in player.eventSweep['gold:map10'] = { gold, baseExp, jobExp }.
function eventSweepRecord(kind, mapKey) {
    return (player.eventSweep && player.eventSweep[`${kind}:${mapKey}`]) || null;
}
function recordEventSweep(kind, mapKey, summary) {
    if ((kind !== 'gold' && kind !== 'xp') || !mapKey || !summary) return;
    if (!player.eventSweep) player.eventSweep = {};
    const key = `${kind}:${mapKey}`;
    const rec = { gold: summary.gold || 0, baseExp: summary.baseExp || 0, jobExp: summary.jobExp || 0 };
    const old = player.eventSweep[key];
    const score = r => kind === 'gold' ? r.gold : r.baseExp;
    if (!old || score(rec) > score(old)) player.eventSweep[key] = rec;
}
function sweepEvent(kind, mapKey) {
    const rec = eventSweepRecord(kind, mapKey);
    if (!rec) { floatFailAt('Clear this map once to unlock Sweep'); return; }
    if (!eventCanPlay(kind)) { floatFailAt(`No plays left today (${EVENT_LIMIT} per day)`); return; }
    getEventState().plays[kind]++;
    const gold = rec.gold || 0;
    const baseExp = player.baseLv >= MAX_BASE_LV ? 0 : (rec.baseExp || 0);
    const jobExp = player.jobLv >= MAX_CLASS_LV ? 0 : (rec.jobExp || 0);
    player.gold += gold;
    player.baseExp += baseExp;
    player.jobExp += jobExp;
    if (gold > 0) updateQuestProgress('gold', gold);
    checkLevelUps();
    const fmt = n => Number(n).toLocaleString();
    const text = kind === 'gold' ? `+${fmt(gold)} Gold` : `+${fmt(baseExp)} Base EXP, +${fmt(jobExp)} Class EXP`;
    logMessage(`[Event] Sweep: ${EVENT_CONFIG[kind].name} ${text}`, 'levelup');
    floatSuccessAt(`Sweep: ${text}`);
    if (gold > 0 && typeof playSfx === 'function') playSfx(SFX.coin);
    updateUI();
    saveGame();
    if (typeof renderEventsView === 'function') renderEventsView();
}

// The developer account (confirmed by the server: cloudCheckAdmin sets window.isOwnerAccount) has no event limits
// and no friend cooldown in the Warded Tower, for testing.
function isDevAccount() { return window.isOwnerAccount === true; }
function eventCanPlay(kind) {
    if (isDevAccount()) return true;
    const st = getEventState();
    if (kind === 'daily' && st.dailyCleared) return false;
    if (kind === 'tower') return st.plays.tower < 1; // Warded Tower: one attempt per day
    return st.plays[kind] < EVENT_LIMIT;
}

// ---------- CASTLE TOWER ----------
const TOWER_FLOORS = 21;
// Share of the normal kill gold and EXP that a Warded Tower kill gives (tune here)
const TOWER_KILL_REWARD_MULT = 0.1;
// Monsters get stronger every floor: normal stats on floor 1, then x1.6 on floor 2, +0.1 per floor (x3.5 on floor 21)
// ---------- WARDED TOWER TIMER ----------
// Counts from the start of a tower run. Each cleared floor saves the time it took to reach it.
let towerRunStartedAt = 0;
let towerTimerTick = null;
function towerElapsedMs() { return towerRunStartedAt ? Date.now() - towerRunStartedAt : 0; }
function formatTowerTime(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    const pad = n => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
function towerTimerDraw() {
    const el = document.getElementById('tower-timer');
    if (el) el.textContent = formatTowerTime(towerElapsedMs());
}
function towerTimerStart() {
    towerRunStartedAt = Date.now();
    clearInterval(towerTimerTick);
    towerTimerTick = setInterval(towerTimerDraw, 1000);
    document.getElementById('tower-timer')?.classList.remove('hidden');
    towerTimerDraw();
}
function towerTimerStop() {
    clearInterval(towerTimerTick);
    towerTimerTick = null;
    towerRunStartedAt = 0;
    document.getElementById('tower-timer')?.classList.add('hidden');
}

function towerFloorMult(f) { return f <= 1 ? 1 : 1.5 + 0.1 * (f - 1); } // floor 1: normal stats
// Bosses grow at the same rate as the regular monsters: the floor 2 boss as before, x2.19 on floor 21
function towerBossFloorMult(f) { return towerFloorMult(Math.max(2, f)) / towerFloorMult(2); }

// Gear drops: the gear level nearest the player's base level (Lv 43 -> Lv 40 gear, Lv 45 -> Lv 50, Lv 95 -> Lv 99)
const TOWER_GEAR_LEVELS = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99];
function towerDropKey() {
    const lv = (player && player.baseLv) || 1;
    let best = TOWER_GEAR_LEVELS[0];
    TOWER_GEAR_LEVELS.forEach(L => { if (Math.abs(lv - L) <= Math.abs(lv - best)) best = L; }); // a tie rounds up
    return 'map' + best;
}
// Rarity odds [common, uncommon, rare, epic, legendary] by difficulty: harder tiers give rarer gear more often
const TOWER_DROP_RARITY = {
    normal: { regular: [50, 30, 15, 4, 1],   boss: [5, 20, 25, 30, 20] },   // same as the campaign
    hard:   { regular: [30, 30, 25, 11, 4],  boss: [2, 12, 24, 34, 28] },
    hell:   { regular: [15, 25, 30, 20, 10], boss: [0, 5, 20, 40, 35] }
};
function towerDropRarity() { return TOWER_DROP_RARITY[typeof towerRunDiff === 'function' ? towerRunDiff() : 'normal'] || TOWER_DROP_RARITY.normal; }

// Floor-clear rewards (draft table). Gold 1,600 per floor number.
function towerFloorReward(f) {
    return {
        gold: 1600 * f,
        diamonds: f <= 6 ? 10 : f <= 15 ? 20 : f <= 20 ? 30 : 100,
        planks: f <= 6 ? 1 : f <= 15 ? 2 : f <= 20 ? 3 : 5,
        ore: f <= 6 ? 2 : f <= 15 ? 4 : f <= 20 ? 6 : 10,
        stones: f <= 6 ? 0 : f <= 15 ? (Math.random() < 0.5 ? 1 : 0) : f === 21 ? 2 : 1, // Elemental stones; floors 7-15 are a 50% chance
        costume: f === 21 // Costume Chest on the top floor
    };
}

// Each cleared floor only updates the run's best floor (the reward is for the highest floor cleared, not stacked)
function grantTowerFloorReward(f) {
    if (towerParty) {
        towerParty.best = Math.max(towerParty.best || 0, f);
        towerParty.cleared = Math.max(towerParty.cleared || 0, f);
        // Highest floor reached on this difficulty (Tower page; also unlocks Hard and Hell)
        const diff = towerParty.diff || 'normal';
        if (!player.towerBest) player.towerBest = {};
        player.towerBest[diff] = Math.max(Number(player.towerBest[diff]) || 0, f);
    }
    logMessage(`[Tower] Floor ${f} cleared!`, 'drop');
    saveGame();
}
// Paid once when the run ends (win or defeat): the reward of the highest floor cleared
function grantTowerRunReward() {
    if (!towerParty || !towerParty.best || towerParty.paid) return;
    towerParty.paid = true;
    const f = towerParty.best;
    const r = towerFloorReward(f);
    const rm = typeof towerDiffRewardMult === 'function' ? towerDiffRewardMult() : 1; // Hard x2, Hell x3 gold and diamonds
    r.gold = Math.floor(r.gold * rm); r.diamonds = Math.floor(r.diamonds * rm);
    // What this run paid, shown as "Previous reward" on the Tower page
    const last = { floor: f, gold: r.gold, diamonds: r.diamonds, planks: 0, ore: 0, stones: {}, costume: 0, at: Date.now() };
    if (!player.towerLast) player.towerLast = {};
    player.towerLast[towerParty.diff || 'normal'] = last;
    player.gold += r.gold;
    player.diamonds = (player.diamonds || 0) + r.diamonds;
    const tally = towerParty && towerParty.rewards; // the run's running total for the result screen
    if (tally) { tally.gold += r.gold; tally.diamonds += r.diamonds; }
    const got = [`${r.gold} Gold`, `${r.diamonds} Diamond`];
    if (r.planks > 0) {
        const plank = { ...PLANK_ITEM, qty: r.planks };
        if (placeItemInInventory(plank)) { updateQuestProgress('plank', r.planks || 1); recordStageDrop(plank); got.push(`${r.planks} Plank`); if (tally) tally.planks += r.planks; last.planks = r.planks; }
    }
    if (r.ore > 0) {
        const ore = { ...REFINE_MATERIAL_ITEMS[2], qty: r.ore };
        if (placeItemInInventory(ore)) { recordStageDrop(ore); got.push(`${r.ore} Refine Ore`); if (tally) tally.ore += r.ore; last.ore = r.ore; }
    }
    for (let i = 0; i < r.stones; i++) {
        const els = Object.keys(ELEMENTS);
        const el = els[Math.floor(Math.random() * els.length)];
        if (!player.elementStones) player.elementStones = { fire: 0, wind: 0, earth: 0, water: 0 };
        player.elementStones[el] = (player.elementStones[el] || 0) + 1;
        recordStageDrop({ name: `${ELEMENTS[el].name} Elemental Stone`, type: 'estone', element: el, qty: 1, icon: `assets/items/elemental/stone_${el}.webp`, desc: `Forge ${ELEMENTS[el].name} onto a weapon at the Blacksmith.` });
        got.push(`${ELEMENTS[el].name} Elemental Stone`);
        if (tally) tally.stones[el] = (tally.stones[el] || 0) + 1;
        last.stones[el] = (last.stones[el] || 0) + 1;
    }
    if (r.costume) {
        const chest = { name: "Costume Chest", type: 'chest', chestType: 'costume', qty: 1, icon: 'assets/chest/costume/costumeicon_q85.webp', desc: "" };
        if (placeItemInInventory(chest)) { recordStageDrop(chest); got.push('Costume Chest'); if (tally) tally.costume++; last.costume = 1; }
    }
    logMessage(`[Tower] Run reward for floor ${f}: ${got.join(', ')}`, 'drop');
    updateUI();
    saveGame();
}

// The Tower reuses the Earth monster roster at the top campaign level; each floor scales it (towerFloorMult)
function buildTowerMap() {
    const base = GAME_DATA.maps.map50;
    return { ...base, title: "Warded Tower", maxStages: TOWER_FLOORS, miniBoss: null, miniStage: 0 };
}

// Starts a Warded Tower run. One attempt per day.
const TOWER_FRIEND_COOLDOWN_MS = 72 * 3600 * 1000; // a friend can join again 72 hours after their last run
// Time left (ms) before this friend can join a Tower run again. startTower stamps player.towerCooldowns[id].
function towerFriendCooldownLeft(id) {
    if (isDevAccount()) return 0; // DEV: friends can always join
    const last = (player.towerCooldowns || {})[id];
    if (!last) return 0;
    return Math.max(0, last + TOWER_FRIEND_COOLDOWN_MS - Date.now());
}
// Ally from a friend's saved tent: HP from base level and VIT, ATK from STR and LUK (gear and skills not counted yet)
function towerAllyFromSnapshot(snap) {
    // Run the game's own stat calculation on the friend's saved data (stats, gear, skills, runes)
    const saved = player;
    let d = null;
    try {
        player = { ...saved, ...snap };
        d = getDerivedStats();
    } catch (e) {
        d = null;
    } finally {
        player = saved;
    }
    if (d && Number.isFinite(d.maxHp) && Number.isFinite(d.atk)) {
        const maxHp = Math.max(1, Math.floor(d.maxHp));
        return { name: snap.name || 'Friend', avatar: snap.avatar || '', snap, hp: maxHp, maxHp, atk: Math.max(1, Math.floor(d.atk)) };
    }
    // Fallback if the friend's data cannot be calculated: a rough estimate from base level and stats
    const lv = Number(snap.baseLv) || 1;
    const st = snap.stats || {};
    const maxHp = Math.max(1, 100 + (Number(st.vit) || 0) * 15 + lv * 10);
    const atk = Math.max(1, 10 + (Number(st.str) || 0) * 2 + Math.floor((Number(st.luk) || 0) / 3));
    return { name: snap.name || 'Friend', avatar: snap.avatar || '', snap, hp: maxHp, maxHp, atk };
}
let towerPendingAllies = null;
let towerPendingOrder = null; // formation chosen on the Events page (front first)
let towerPendingIds = null;   // the two friends' user ids, in pick order

// Starts a Warded Tower run with two friends. One attempt per day.
async function startTower(friendIds, order) {
    if (!eventCanPlay('tower')) {
        floatFailAt("Already entered today");
        return;
    }
    const ids = friendIds || []; // zero, one or two friends (going alone is allowed)
    if (ids.length > 2) { floatFailAt("Choose up to 2 friends"); return; }
    if (ids.some(id => towerFriendCooldownLeft(id) > 0)) {
        floatFailAt("A chosen friend is resting (3 days after a run)");
        return;
    }
    const res = await Promise.all(ids.map(id => friendApi.visitTent(id)));
    const bad = res.find(r => !r.data);
    if (bad) { floatFailAt(bad.error || "Could not load your friends' tents"); return; }
    towerPendingAllies = res.map(r => towerAllyFromSnapshot(r.data)); // empty when going alone
    towerPendingOrder = Array.isArray(order) && order.length >= 1 ? order.slice() : null;
    towerPendingIds = ids.slice();
    if (!player.towerCooldowns) player.towerCooldowns = {};
    ids.forEach(id => { player.towerCooldowns[id] = Date.now(); });
    getEventState().plays.tower = (getEventState().plays.tower || 0) + 1;
    saveGame();
    startExpedition('tower');
}

// ---------- CASTLE TOWER MONSTERS ----------
// Every floor has six monsters. These floors have a boss in one of the six.
const TOWER_BOSS_FLOORS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 21];

// Builds the floor's six monsters in fixed lineup slots (0-5).
// Slots 1-3 are melee or tank. Boss floors: slot 3 is the boss, slot 4 is any other unit,
// and slots 5-6 are healers. Other floors: slots 4-6 are ranged or mage.
// Every Warded Tower monster (regular, healer and boss) gets this much more HP, ATK and heal (2026-11-22: tower was too easy)
const TOWER_MONSTER_MULT = 2.5;
function towerSetSixMonsters() {
    const k = towerFloorMult(currentStage) * (typeof towerDiffMonsterMult === 'function' ? towerDiffMonsterMult() : 1); // Hard x2, Hell x4
    const scaledUnit = u => ({
        ...u,
        hp: Math.floor(u.hp * k), maxHp: Math.floor(u.maxHp * k),
        atkMin: Math.floor(u.atkMin * k), atkMax: Math.floor(u.atkMax * k),
        hit: Math.floor(u.hit * k), flee: Math.floor(u.flee * k)
    });
    // Floor 1 uses the campaign Lv 10 roster at level 10; later floors use the tower roster
    const lv10 = currentStage === 1 && GAME_DATA.maps.map10;
    const pool = lv10 ? lv10.enemies : activeMap.enemies;
    // Floors 2+: regular monsters use the level 1 curve, times the floor factor
    const lvl = lv10 ? lv10.levelReq : 1;
    // Boss: the boss of a map level from this difficulty's list (Normal Lv 1-30, Hard 40-70, Hell 80-99),
    // spread evenly over the boss floors (see bossMaps in js/tower-page.js)
    const bossIdx = Math.max(0, TOWER_BOSS_FLOORS.indexOf(currentStage));
    const bossMapKeys = ((typeof TOWER_DIFFS !== 'undefined' && TOWER_DIFFS[towerRunDiff()]) || {}).bossMaps || ['map1'];
    const bossMapKey = bossMapKeys[Math.min(bossMapKeys.length - 1, Math.floor(bossIdx * bossMapKeys.length / TOWER_BOSS_FLOORS.length))];
    const bossSrc = (GAME_DATA.maps[bossMapKey] && GAME_DATA.maps[bossMapKey].boss) || activeMap.boss;
    const plan = isBossStage()
        ? ['front', 'front', 'boss', 'back', 'healer', 'healer']
        : ['front', 'front', 'front', 'back', 'back', 'back'];
    let tanks = 0;
    const make = role => {
        let picked = pickUnit(pool, role);
        if (roleOf(picked) === 'tank' && tanks >= tankCapHere()) picked = pickUnit(pool, 'melee');
        if (roleOf(picked) === 'tank') tanks++;
        return scaledUnit(makeUnit(levelScaled(picked, lvl), 1));
    };
    const slots = plan.map((p, i) => {
        if (p === 'boss') {
            if (!bossSrc) return null;
            const boss = makeBoss({ ...bossSrc });
            const g = towerBossFloorMult(currentStage); // bosses get stronger every floor too
            ['hp', 'maxHp', 'atkMin', 'atkMax'].forEach(k => { if (typeof boss[k] === 'number') boss[k] = Math.floor(boss[k] * g); });
            boss.lineupSlot = i;
            return boss;
        }
        const unit = p === 'front' ? make(Math.random() < 0.5 ? 'melee' : 'tank')
            : p === 'healer' ? make('healer')
            : make(Math.random() < 0.5 ? 'range' : 'mage');
        unit.lineupSlot = i;
        return unit;
    });
    monstersList = slots.filter(Boolean);
    monstersList.forEach(m => {
        ['hp', 'maxHp', 'atkMin', 'atkMax', 'heal'].forEach(k => { if (typeof m[k] === 'number') m[k] = Math.floor(m[k] * TOWER_MONSTER_MULT); });
    });
}

// Warded Tower: each chosen friend gets a mail with their share of the floors cleared (once per run)
function sendTowerFriendRewards() {
    if (!towerIsActive() || !towerParty.cleared) return;
    const floors = towerParty.cleared;
    towerParty.cleared = 0;
    Object.values(towerParty.ids || {}).filter(Boolean).forEach(id => {
        friendApi.towerRewards(id, floors).then(res => {
            if (res.error) logMessage(`[Tower] Friend rewards not sent: ${res.error}`, 'winlose');
            else logMessage(`[Tower] Your friend was sent their share of ${floors} floor(s) by mail.`, 'drop');
        });
    });
}

// Set by towerHitEveryone so the hero takes the hit directly, not through the front-ally route
let towerAllHit = false;
// A hit that reaches every living party member (Heavy Strike)
function towerHitEveryone(dmg, m, ignoreArmor) {
    logMessage(`[Tower] ${m.name}'s Heavy Strike hits the whole party!`, 'winlose');
    towerParty.order.forEach(id => {
        if (!towerMemberAlive(id)) return;
        if (id === 'hero') {
            towerAllHit = true;
            try { takePlayerDamage(dmg, m, ignoreArmor); } finally { towerAllHit = false; }
        } else {
            towerHitAlly(id, dmg, m);
        }
    });
}

// ---------- CASTLE TOWER PARTY ----------
// The party is the hero plus two allies. Each has its own HP. order[0] is the front:
// monsters hit the first living member in order, and every living ally attacks each combat tick.
// The hero is down when player.hp is 0; the run ends only when the whole party is down.
let towerParty = null; // { order: ['hero','a1','a2'], members: { a1: {name,hp,maxHp,atk}, a2: {...} } }
function towerIsActive() { return currentMode === 'tower' && !!towerParty; }
function towerMemberAlive(id) { return id === 'hero' ? player.hp > 0 : towerParty.members[id].hp > 0; }
function towerFront() { return towerParty ? towerParty.order.find(towerMemberAlive) || null : null; }
function towerAnyAlive() { return !!towerParty && towerParty.order.some(towerMemberAlive); }
function towerRandomAlive() {
    const alive = towerParty ? towerParty.order.filter(towerMemberAlive) : [];
    return alive[Math.floor(Math.random() * alive.length)] || null;
}

// Warded Tower: the hero going down while allies still stand. A Resurrection Potion or Angel of Death revives the hero only (not the allies).
function towerReviveHero() {
    const derived = getDerivedStats();
    let how = '';
    if (player.runes.angelOfDeath && !player.angelUsedThisRun) {
        player.angelUsedThisRun = true;
        how = 'Angel of Death';
    } else if ((player.resurrectionPotions || 0) > 0 && !player.runes.resurrectionUsed && player.resurrectionOn !== false) {
        player.resurrectionPotions--;
        player.runes.resurrectionUsed = true;
        how = `Resurrection Potion (${player.resurrectionPotions} left)`;
    }
    if (!how) return false;
    player.hp = derived.maxHp;
    // Stand back up (a fall still playing is cut short)
    combatPlayerDeadAt = 0;
    combatPlayerFalling = false;
    const sp = document.getElementById('combat-player-sprite');
    if (sp) {
        sp.getAnimations().forEach(a => { if (!(a instanceof CSSAnimation)) a.cancel(); });
        sp.style.transform = '';
        sp.style.transformOrigin = '';
    }
    logMessage(`[Tower] ${how} brings you back up!`, 'winlose');
    updateUI();
    return true;
}
// Runs after each monster turn: a hero who is down while allies stand is revived, or falls once and the allies fight on
function towerHeroDownCheck() {
    if (!towerIsActive() || player.hp > 0 || !towerAnyAlive()) return;
    if (towerReviveHero()) return;
    if (combatPlayerDeadAt) return; // already down
    logMessage(`[Tower] You are down! Your allies keep fighting.`, 'winlose');
    playPlayerFallAnim();
}
// Warded Tower: a potion heals every living ally by the same amount (capped at each ally's max HP)
function towerHealAllies(amount) {
    if (!towerIsActive() || amount <= 0) return;
    towerParty.order.forEach(id => {
        const a = id === 'hero' ? null : towerParty.members[id];
        if (!a || a.hp <= 0) return;
        const before = a.hp;
        a.hp = Math.min(a.maxHp, a.hp + amount);
        if (a.hp > before) showHealNumber(`#tower-field-${id}`, a.hp - before);
    });
    towerRenderField();
}
// Warded Tower: what the run has earned so far, shown on the result screen
function newTowerRewardTally() { return { gold: 0, diamonds: 0, planks: 0, ore: 0, stones: {}, costume: 0 }; }
function towerRewardHTML() {
    const t = towerParty && towerParty.rewards;
    if (!t) return '';
    const cell = (icon, label, qty) => `<div class="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl p-2 min-w-0"><img src="${icon}" alt="" class="w-9 h-9 object-contain shrink-0"><div class="min-w-0"><div class="text-[10px] text-slate-500 truncate">${label}</div><div class="text-sm font-bold font-mono text-slate-100">x${Number(qty).toLocaleString()}</div></div></div>`;
    const cells = [];
    if (t.gold) cells.push(cell('assets/icons/goldpile_q85.webp', 'Gold', t.gold));
    if (t.diamonds) cells.push(cell('assets/icons/diamondiconsmall_q85.webp', 'Diamond', t.diamonds));
    if (t.planks) cells.push(cell('assets/items/mat_plank_q85.webp', 'Plank', t.planks));
    if (t.ore) cells.push(cell('assets/items/mat_bar_q85.webp', 'Bar', t.ore)); // the ore reward is a Bar
    Object.keys(t.stones).forEach(el => { if (t.stones[el]) cells.push(cell(`assets/items/elemental/stone_${el}.webp`, `${ELEMENTS[el].name} Stone`, t.stones[el])); });
    if (t.costume) cells.push(cell('assets/chest/costume/costumeicon_q85.webp', 'Costume Chest', t.costume));
    return `<div class="flex flex-col gap-2"><div class="text-xs font-bold text-slate-300">Tower Reward</div>${cells.length ? `<div class="grid grid-cols-2 sm:grid-cols-3 gap-2">${cells.join('')}</div>` : '<div class="text-slate-500 text-xs">No floor cleared</div>'}</div>`;
}

// Allies come from the two chosen friends' tents. Fallback (not expected): 70% stubs
function setupTowerParty() {
    const d = getDerivedStats();
    const fallback = i => ({ name: `Friend ${i}`, hp: Math.max(1, Math.floor(d.maxHp * 0.7)), maxHp: Math.max(1, Math.floor(d.maxHp * 0.7)), atk: Math.max(1, Math.floor(d.atk * 0.7)) });
    const allies = towerPendingAllies || []; // no friends picked: the hero goes alone
    towerPendingAllies = null;
    const members = {};
    allies.forEach((a, i) => { members['a' + (i + 1)] = a; });
    // Formation only lists the hero and the friends who came (front first)
    const present = ['hero', ...Object.keys(members)];
    const order = (towerPendingOrder || ['hero', 'a1', 'a2']).filter(id => present.includes(id));
    present.forEach(id => { if (!order.includes(id)) order.push(id); }); // anyone missing goes to the back
    towerPendingOrder = null;
    const ids = towerPendingIds || [];
    towerPendingIds = null;
    // cleared: highest floor cleared this run (the friends' mail is sent for it when the run ends)
    towerParty = { order, members, ids: { a1: ids[0], a2: ids[1] }, cleared: 0, rewards: newTowerRewardTally(), diff: (typeof towerDifficulty !== 'undefined' ? towerDifficulty : 'normal') };
}

// A hit on the front ally (returns true when the hit went to an ally)
function towerHitAlly(id, dmg, m) {
    const a = towerParty.members[id];
    a.hp = Math.max(0, a.hp - dmg);
    logMessage(`[Tower] ${m.name} hits ${a.name} for ${dmg} damage`, 'combat');
    showCombatText(document.getElementById(`tower-field-${id}`) ? `#tower-field-${id}` : `#tower-ally-${id}`, String(dmg), '');
    const card = document.getElementById(`tower-ally-${id}`);
    if (card) { card.classList.add('tp-hit'); setTimeout(() => card.classList.remove('tp-hit'), 220); }
    if (a.hp <= 0) logMessage(`[Tower] ${a.name} falls! The next in line takes the front.`, 'winlose');
}

// Each living ally attacks the first living monster on a combat tick
function towerAllyAttacks() {
    if (!towerIsActive()) return;
    towerParty.order.forEach(id => {
        if (id === 'hero') return;
        const a = towerParty.members[id];
        if (!a || a.hp <= 0) return;
        // The front-most monster by lineup slot (slot 1 first), not the internal list order
        const t = getAliveMonsters().slice().sort((x, y) => (x.lineupSlot ?? 99) - (y.lineupSlot ?? 99))[0];
        if (!t) return;
        const dmg = Math.max(1, Math.floor(a.atk * (0.8 + Math.random() * 0.4) * 100 / (100 + (t.def || 0))));
        t.hp -= dmg;
        // One swing plays two poses in order (attack then attack02); every third swing plays the critical pair (damage unchanged)
        const swing = (a.swings = (a.swings || 0) + 1);
        a.attackPair = swing % 3 === 0 ? ['CRI', 'CRI2'] : ['ATTACK', 'ATTACK2'];
        a.attackAt = Date.now();
        a.attackUntil = a.attackAt + TOWER_ALLY_SWING_MS; // then back to idle
        const ti = monstersList.indexOf(t);
        if (ti >= 0) showCombatText(`#monsters-lineup-container > div:nth-child(${ti + 1}) img`, String(dmg), '');
        logMessage(`[Tower] ${a.name} hits ${t.name} for ${dmg} damage`, 'combat');
    });
    towerRenderField();
    setTimeout(towerRenderField, TOWER_ALLY_STEP_MS + 5); // switch to the second pose
    setTimeout(towerRenderField, TOWER_ALLY_SWING_MS + 5); // back to idle
}
const TOWER_ALLY_STEP_MS = 220; // first pose of a friend's swing
const TOWER_ALLY_SWING_MS = 460; // whole swing (both poses)

// A friend's idle combat frame, built from their saved gear and costume (cached once the art has loaded)
function towerFriendFrame(m, pose = 'IDLE') {
    if (!m.frames) m.frames = {};
    if (m.frames[pose]) return m.frames[pose];
    if (!m.snap) return null;
    const saved = player;
    let f = null;
    try {
        player = { ...saved, ...m.snap };
        f = combatPose()[pose];
    } catch (e) {
        f = null;
    } finally {
        player = saved;
    }
    if (f) m.frames[pose] = f;
    return f;
}

// Friends stand on the battlefield behind the hero, on the same ground line (stage coordinates).
// Elements are kept between renders, so a fallen friend plays the hero's fall animation once.
const TOWER_FRIEND_GAP_X = 190;
// Fixed tower battle spots (feet, stage coordinates). Each member keeps its own spot; party order no longer moves them.
// hero = main player (red), a1 = 2nd (green), a2 = 3rd (blue).
const TOWER_SLOT_FEET = { hero: { x: 561, y: 824 }, a1: { x: 718, y: 690 }, a2: { x: 656, y: 749 } };
function towerSlotFeet(id) { return TOWER_SLOT_FEET[id] || TOWER_SLOT_FEET.a2; }
// Feet of the hero's own sprite: the fixed red spot in a tower fight, the normal spot otherwise
function combatHeroFeet() {
    return towerIsActive() ? towerSlotFeet('hero') : { x: combatPlayerAnchor.x + COMBAT_PLAYER_FOOT.x, y: combatPlayerAnchor.y + COMBAT_PLAYER_FOOT.y };
}
// Warded Tower: your own sprite is drawn over the friends (they keep their order among themselves)
const TOWER_HERO_LAYER = 6;
function towerRenderField() {
    const heroSprite = document.getElementById('combat-player-sprite');
    if (heroSprite) heroSprite.style.zIndex = towerIsActive() ? String(TOWER_HERO_LAYER) : '';
    const stage = document.querySelector('#combat-stage .ts-inner');
    if (!towerIsActive() || !stage) {
        document.querySelectorAll('.tower-field-ally').forEach(n => n.remove());
        return;
    }
    const S = COMBAT_PLAYER_SCALE;
    const footY = combatPlayerAnchor.y + COMBAT_PLAYER_FOOT.y;
    const keep = new Set();
    // Depth: a friend standing further back (higher on screen) is drawn behind one standing further forward,
    // including while falling. Friends use layers 4 and up; the hero (TOWER_HERO_LAYER) stays on top.
    const friendIds = towerParty.order.filter(id => id !== 'hero');
    const depthYs = friendIds.map(id => towerSlotFeet(id).y).sort((a, b) => a - b);
    const layerOf = id => 4 + Math.max(0, depthYs.indexOf(towerSlotFeet(id).y));
    towerParty.order.filter(id => id !== 'hero').forEach((id, i) => {
        const m = towerParty.members[id];
        if (!m) return;
        const alive = m.hp > 0;
        const footX = towerSlotFeet(id).x;
        const footY = towerSlotFeet(id).y;
        const attacking = alive && Date.now() < (m.attackUntil || 0);
        const step = Date.now() - (m.attackAt || 0) < TOWER_ALLY_STEP_MS ? 0 : 1;
        const pose = (m.attackPair || ['ATTACK'])[step];
        const f = !alive ? (towerFriendFrame(m, 'DEAD') || towerFriendFrame(m, 'IDLE'))
            : attacking ? (towerFriendFrame(m, pose) || towerFriendFrame(m, 'IDLE'))
            : towerFriendFrame(m, 'IDLE');
        const elId = `tower-field-${id}`;
        keep.add(elId);
        let el = document.getElementById(elId);
        if (f) {
            if (!el || el.tagName !== 'IMG') {
                if (el) el.remove();
                el = document.createElement('img');
                el.id = elId;
                el.className = 'tower-field-ally';
                stage.appendChild(el);
            }
            if (el.dataset.src !== f.src) { el.src = f.src; el.dataset.src = f.src; }
            const fx = f.fx !== undefined ? f.fx : f.w / 2;
            const fy = f.fy !== undefined ? f.fy : f.h;
            el.style.cssText = `position:absolute;left:${footX - fx * S}px;top:${footY - fy * S}px;width:${f.w * S}px;height:${f.h * S}px;image-rendering:pixelated;z-index:${layerOf(id)};pointer-events:none;`;
        } else {
            // Art still loading: show the avatar until the sprite is ready
            if (!el || el.tagName !== 'DIV') {
                if (el) el.remove();
                el = document.createElement('div');
                el.id = elId;
                el.className = 'tower-field-ally';
                el.innerHTML = friendAvatarHTML(m.avatar || '');
                stage.appendChild(el);
            }
            el.style.cssText = `position:absolute;left:${footX - 32}px;top:${footY - 70}px;width:64px;height:64px;border-radius:8px;overflow:hidden;border:2px solid #ffd45a;background:#1d1a14;z-index:${layerOf(id)};pointer-events:none;`;
        }
        // Fall once when the friend goes down (same animation as the hero)
        if (!alive) { el.classList.add('tower-fall'); m.attackUntil = 0; } // down: the fall plays once, no swing continues
        else el.classList.remove('tower-fall');

        const labelId = `tower-label-${id}`;
        keep.add(labelId);
        let label = document.getElementById(labelId);
        if (!label) {
            label = document.createElement('div');
            label.id = labelId;
            label.className = 'tower-field-ally';
            stage.appendChild(label);
        }
        label.textContent = m.name;
        label.style.cssText = `position:absolute;left:${footX - 60}px;top:${footY + 4}px;width:120px;text-align:center;font-size:14px;color:#fff;text-shadow:0 1px 2px #000,0 0 2px #000;z-index:4;pointer-events:none;opacity:${alive ? 1 : 0.35};`;
    });
    document.querySelectorAll('.tower-field-ally').forEach(n => { if (!keep.has(n.id)) n.remove(); });
}

// Party strip, right after the stage name: front member marked, DOWN when fallen
function towerRenderParty() {
    towerRenderField();
    let el = document.getElementById('tower-party');
    const title = document.getElementById('node-title');
    if (!towerIsActive()) {
        if (el) el.remove();
        if (title) title.style.display = '';
        return;
    }
    const host = title ? title.parentElement : null;
    if (!host) return;
    if (!el || el.parentElement !== host) {
        if (el) el.remove();
        el = document.createElement('div');
        el.id = 'tower-party';
        host.appendChild(el);
    }
    title.style.display = 'inline-block';
    el.style.cssText = 'display:inline-flex;gap:8px;align-items:center;vertical-align:middle;margin-left:14px;font-size:13px;color:#fff;background:rgba(0,0,0,.55);padding:4px 10px;border-radius:6px;white-space:nowrap;pointer-events:none';
    const d = getDerivedStats();
    const front = towerFront();
    el.innerHTML = towerParty.order.map(id => {
        const alive = towerMemberAlive(id);
        const m = id === 'hero' ? null : towerParty.members[id];
        const name = id === 'hero' ? 'You' : m.name;
        const hp = id === 'hero' ? Math.max(0, player.hp) : m.hp;
        const max = id === 'hero' ? d.maxHp : m.maxHp;
        const avatar = id === 'hero' ? player.avatar : (m.avatar || '');
        const pct = max > 0 ? Math.max(0, Math.min(100, Math.round(hp / max * 100))) : 0;
        return `<div id="tower-ally-${id}" style="display:flex;flex-direction:column;align-items:center;width:64px;opacity:${alive ? 1 : 0.35};filter:${alive ? 'none' : 'grayscale(1)'};${id === front ? 'outline:2px solid #ffd45a;border-radius:6px;' : ''}">
            <div style="width:44px;height:44px;border-radius:6px;overflow:hidden;background:#1d1a14">${friendAvatarHTML(avatar)}</div>
            <div style="font-size:11px;line-height:1.1;margin-top:2px">${id === front ? '▶ ' : ''}${escapeHtml(name)}</div>
            <div style="width:56px;height:5px;background:#3a1f1f;border-radius:3px;overflow:hidden;margin-top:2px"><div style="width:${pct}%;height:100%;background:#4ade80"></div></div>
            <div style="font-size:10px;line-height:1.1">${alive ? `${hp}/${max}` : 'DOWN'}</div>
        </div>`;
    }).join('');
}

// Campaign-style map with the event modifiers applied to every enemy
function buildEventMap(kind, mapKey) {
    const base = GAME_DATA.maps[mapKey];
    const scale = t => ({
        ...t,
        powerMult: (t.powerMult || 1) * 1.5, // regular monsters get their stats from the level curve, x1.5
        hp: Math.floor(t.hp * 1.5),
        maxHp: Math.floor(t.maxHp * 1.5),
        atkMin: Math.floor(t.atkMin * 1.5),
        atkMax: Math.floor(t.atkMax * 1.5)
    });
    return {
        title: `${EVENT_CONFIG[kind].name} — ${base.title}`,
        dropKey: base.dropKey,
        levelReq: base.levelReq,
        maxStages: base.campaignStages || 11,
        miniStage: base.miniStage,
        bossSupport: base.bossSupport,
        enemies: base.enemies.map(scale),
        boss: base.boss ? scale(base.boss) : null,
        miniBoss: base.miniBoss ? scale(base.miniBoss) : null
    };
}

function startEvent(kind, mapKey) {
    if (kind === 'daily') {
        if (!eventCanPlay('daily')) {
            floatFailAt(getEventState().dailyCleared ? "Already cleared today" : `No plays left today (${EVENT_LIMIT} per day)`);
            return;
        }
        getEventState().plays.daily++;
        saveGame();
        startExpedition('daily');
        return;
    }
    if (!eventCanPlay(kind)) {
        floatFailAt(`No plays left today (${EVENT_LIMIT} per day)`);
        return;
    }
    getEventState().plays[kind]++;
    saveGame();
    startExpedition('event', { kind, mapKey });
}


// Leaving combat restores HP and armor
function restoreAfterCombat() {
    combatSessionId++;
    if (!player.inCombat) return;
    player.inCombat = false;
    towerTimerStop();
    stopCombatTimers(); combatRunId++;
    const d = getDerivedStats();
    player.hp = d.maxHp;
    player.armor = d.maxArmor;
}

// ---------- VIP ----------
function isVipActive() {
    return (player.vipUntil || 0) > Date.now();
}

// VIP gives one Resurrection Potion by mail each day
function grantVipDailyMail() {
    if (!isVipActive()) return false;
    if (player.vipLastMail === todayKey()) return false;
    player.vipLastMail = todayKey();
    if (!player.mailBox) player.mailBox = [];
    player.mailBox.unshift({ id: Date.now(), title: "VIP Daily Reward", sender: "VIP Office", message: "Your VIP Pass grants 1 Resurrection Potion today.", rewards: { resurrection: 1 }, claimed: false, sentAt: Date.now() });
    return true;
}

// ---------- FIRST-TIME GUIDE ----------
// Saved once per account in player.guide: lowHp (first time HP drops below 40%) and death (first defeat)
function guideFlag(key) { return !!(player.guide && player.guide[key]); }
function markGuide(key) {
    if (!player.guide) player.guide = { lowHp: false, death: false };
    player.guide[key] = true;
    saveGame();
}
let guideLowHpActive = false;

// First time the base level reaches 30: a Guide book goes into the stash (or the bag if the stash is full)
function grantGuideBook() {
    if (guideFlag('lv30')) return;
    const item = { ...GUIDE_ITEM, qty: 1 };
    const st = stashState();
    const slot = st.slots.findIndex(s => !s);
    if (slot >= 0) st.slots[slot] = item;
    else if (!placeItemInInventory(item)) return; // no room: try again on the next level-up
    markGuide('lv30');
    logMessage(`[Guide] Reached Base Level 30! A Guide was added to your stash.`, 'drop');
}

// Called after every hit on the player. Pauses the fight and points at the potion button the first time HP drops below 40%
function checkGuideLowHp() {
    if (guideLowHpActive || guideFlag('lowHp') || player.hp <= 0 || currentMode === 'daily') return;
    const maxHp = getDerivedStats().maxHp;
    if (player.hp >= maxHp * 0.4) return;
    markGuide('lowHp');
    guideLowHpActive = true;
    stopCombatTimers();
    const slot = player.equipped.potionSlot;
    if (!slot || (slot.qty || 0) <= 0) {
        // No potion equipped: give one Minor Healing Potion so the player can recover
        player.equipped.potionSlot = { name: "Minor Healing Potion", type: "potion", heal: 200, qty: 1, desc: "Restores 200 HP" };
        logMessage(`[Guide] A free Minor Healing Potion was added to your potion slot.`, 'drop');
    }
    updateUI();
    showGuideSpotlight();
}

function showGuideSpotlight() {
    removeGuideSpotlight();
    // The dim layer lives inside the scaled combat screen, under the real potion button, which is raised above it
    const inner = document.querySelector('#combat-stage .ts-inner');
    const btn = document.getElementById('combat-potion-btn');
    if (!inner || !btn) return;
    const overlay = document.createElement('div');
    overlay.id = 'guide-overlay';
    inner.appendChild(overlay);
    btn.classList.add('guide-lit');
    btn.dataset.guideOnclick = btn.getAttribute('onclick') || '';
    btn.setAttribute('onclick', 'guideDrinkPotion()');
    const tip = document.createElement('div');
    tip.id = 'guide-tip';
    tip.textContent = 'HP is low! Drink a potion to recover.';
    tip.style.left = ((parseFloat(btn.style.left) || 0) + (parseFloat(btn.style.width) || 0) / 2) + 'px';
    tip.style.top = ((parseFloat(btn.style.top) || 0) - 12) + 'px';
    inner.appendChild(tip);
}
function removeGuideSpotlight() {
    document.getElementById('guide-overlay')?.remove();
    document.getElementById('guide-tip')?.remove();
    const btn = document.getElementById('combat-potion-btn');
    if (btn) {
        btn.classList.remove('guide-lit');
        if (btn.dataset.guideOnclick !== undefined && btn.dataset.guideOnclick !== '') btn.setAttribute('onclick', btn.dataset.guideOnclick);
        delete btn.dataset.guideOnclick;
    }
    guideLowHpActive = false;
}
// ---------- FIRST-TIME GUIDES: rune pick and next stage ----------
// Same look as the potion guide: a glowing target and a tip. Saved once per account in player.guide.
function guideGlowOn(el) {
    el.style.zIndex = '51';
    el.style.boxShadow = '0 0 18px 4px #fbbf24';
    el.style.animation = 'guideGlow 1s steps(2, end) infinite';
}
function guideGlowOff(el) {
    el.style.zIndex = '';
    el.style.boxShadow = '';
    el.style.animation = '';
}
function guideTipAbove(text, rect, parent) {
    const tip = document.createElement('div');
    tip.className = 'guide-tip-box';
    tip.textContent = text;
    tip.style.cssText = 'position:absolute; z-index:52; transform:translate(-50%, -100%); white-space:nowrap; background:#0f172a; border:1px solid #fbbf24; color:#fde68a; padding:6px 10px; border-radius:10px; font-size:14px;';
    tip.style.left = (rect.left + rect.width / 2) + 'px';
    tip.style.top = (rect.top - 12) + 'px';
    parent.appendChild(tip);
    return tip;
}


// First time a rune pick window opens: glow the first card and say what to do
function showRuneGuide() {
    if (guideFlag('rune')) return;
    const root = document.getElementById('rune-pick-root'); // the whole pick window, not one card
    if (!root || !root.querySelector('.rune-pick-card')) return;
    markGuide('rune');
    guideGlowOn(root);
    const tip = guideTipAbove('Pick one rune to power up this run.', root.getBoundingClientRect(), document.body);
    tip.style.position = 'fixed';
    tip.dataset.runeGuide = '1';
}
function removeRuneGuide() {
    document.querySelectorAll('[data-rune-guide="1"]').forEach(el => el.remove());
    const root = document.getElementById('rune-pick-root');
    if (root) guideGlowOff(root);
    document.querySelectorAll('#rune-pick-root .rune-pick-card').forEach(guideGlowOff);
}

// Drinks one potion through the normal path, then resumes the fight
function guideDrinkPotion() {
    removeGuideSpotlight();
    manualDrinkPotion();
    if (player.hp > 0 && getAliveMonsters().length > 0) startCombatTimers(getDerivedStats());
}

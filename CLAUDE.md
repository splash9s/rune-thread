# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Rune Thread is an idle RPG written in vanilla browser JavaScript, with no bundler, no modules and no test suite. It runs live at https://rune-thread.com, which deploys straight from the `main` branch on GitHub. The Android apps load that same site: a Capacitor WebView in `android-cap/` and a Trusted Web Activity (TWA) in `android/`.

## Running and building

- **Run locally:** serve the repo root and open it in a browser, for example `python -m http.server 8767 --bind 127.0.0.1`. There is no build step for JS.
- **Debug on a phone:** add `?debug=1` to the URL to list each start-up step with its time. Script errors always show on screen, from the inline script at the top of `index.html`.
- **Tailwind:** `css/tailwind.css` is prebuilt and committed. After using new Tailwind classes, rebuild it with:
  `npx @tailwindcss/cli@4.1.11 -i tw-input.css -o css/tailwind.css --minify`
  Then bump its `?v=` tag.
- **Asset list:** after adding or removing art or sound, run `node tools/build-asset-list.mjs`. It writes `data/asset-list.json`, which the Android app uses for its background download.
- **Balance simulator:** `tools/sim/` runs real expeditions in Playwright. See `tools/sim/README.md`; note it expects the site on port 8765.
- **Android (Capacitor):** run `android-cap\build.ps1` for a debug APK, or `-Release` for a Play AAB. Before a Play upload, raise `versionCode`; the script header says where. `data/app-version.json` (`latest` / `minimum`) tells installed apps to update.
- **Android (TWA), Play Billing, AdMob and the server setup** are covered in `android/README.md`.
- **Backend:** Supabase. `supabase/*.sql` files are run by hand in the SQL editor. Edge functions live in `supabase/functions/`: `play-purchase`, `admob-ssv` and `stripe-webhook`.

## Release conventions (must follow on every change)

- **Cache-busting.** Every `<script>`/`<link>` in `index.html` has a `?v=` token. When you change a JS, CSS or data file, change its token too, otherwise players keep the old copy. `sw.js` caches versioned files by URL, and a new `?v=` is fetched at once.
- **Build number.** Also bump `window.BUILD` near the top of `index.html` (format `YYYYMMDD-sN`, raise N). Other scripts read it, and commit messages end with `(version …-sN)`.
- **Line endings.** Files are CRLF. Keep them CRLF when editing with scripts, for example Python with `newline=''`.
- **Pushing.** Push only when the user says so. Both `dev` and `main` get the same commit:
  ```
  git fetch -q origin
  git merge-base --is-ancestor origin/dev HEAD && git merge-base --is-ancestor origin/main HEAD
  git push origin HEAD:refs/heads/dev HEAD:refs/heads/main
  ```
- **Commit messages** describe the player-visible change in plain words.

## Architecture

**Globals and load order.** Every file in `js/` and `data/` is a classic script. Scripts share top-level `function`/`let`/`const` names, and the order of the `<script>` tags at the bottom of `index.html` is the dependency order:
1. `data/items.js`, `data/monsters.js` and `data/maps.js` define `GAME_DATA`, the monster curve and the maps.
2. Then Supabase and Turnstile from CDN, then `platform.js` → `player.js` → `audio.js` → `cloud.js` → `hero-body.js` → …
3. Then `combat.js` → … → `ui.js` → the i18n files → the feature modules → `loader.js`.

Later files call functions from earlier ones freely. Optional modules are guarded with `typeof fn === 'function'`. `game.js` is an old entry point that is no longer loaded.

**Core files:**
- **`js/player.js`:** the `player` save object, derived stats (`getDerivedStats`), `saveGame`/`loadGame` (localStorage key `ragnatale_save`) and rarity info.
- **`js/combat.js`:** expeditions and stages:
  - entry points `startExpedition(mode)` and `spawnStageMonsters()`
  - modes: campaign, daily, tower, endless and events
  - runes: `RUNES` table and `runeN(key)`
  - two `setInterval` loops: the player attack tick (`runCombatTick`, ASPD-based) and the monster tick
  - battle speed (`combatSpeedMult()`): divide combat time spans by it, so player stuns and timers based on `Date.now()` shrink at higher speeds
- **`js/ui.js`:** the largest file, covering:
  - `updateUI()`, the main render, called often during combat. It skips pages that are hidden during battle (`battleOnScreen()`/`uiBattleStale`); keep it cheap, because tablets lag when it re-renders hidden pages.
  - `switchView(name)` for page navigation
  - a 60 ms sprite loop for player and monster frames, which writes only DOM values that changed (`setStyleIf`)
  - the inventory, equipment, skill-map and shop renders
- **`js/hero-body.js`:** layered hero sprite composition (body, gear and poses), with pose pre-warming.
- **`js/cloud.js`:** Supabase auth (Gmail OAuth), cloud saves (written on manual save or page hide, never on a timer) and the admin check that sets `window.isOwnerAccount`. The DEV account bypasses event limits through `isDevAccount()`.
- **`js/platform.js`:** detects the Android app (`IS_ANDROID_APP`, `IS_CAP_APP`). In the app, top-ups go through `play-billing.js` and rewarded ads through `rewarded-ad.js`/AdMob. On the web they go through Stripe.
- **Localization:** `i18n.js` handles `data-i18n` keys and log-line prefixes. `names-th.js` holds Thai names for game data, keyed by the English name, plus Thai rune text. When rune or item text changes in `combat.js`/data, update `names-th.js` to match.

Most other `js/` files are self-contained features (town, friends, market, tower page, guides, visual effects). Each starts with a header comment explaining it.

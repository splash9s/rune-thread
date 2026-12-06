// Rune Thread: adds the AdMob rewarded ad screen to the Bubblewrap Android project, and makes the app open in Chrome.
// Run after `bubblewrap init` and again after every `bubblewrap update` (which rewrites the manifest and build.gradle):
//   node android/apply-native.mjs [--bump] [project folder, default android/twa]
// --bump: raise the version (code and name) by 1 for a new Play upload. It also tells Bubblewrap the manifest is
// already applied, so `bubblewrap build` does not regenerate the project (which would remove everything added here).
// Never answer Yes to "There are changes in twa-manifest.json. Would you like to apply them?" without running this again.
// Reads the package name from twa-manifest.json and the AdMob IDs from android/ads-config.json. Safe to run twice.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const bump = args.includes("--bump");
const dir = path.resolve(args.find((a) => !a.startsWith("--")) || path.join(here, "twa"));
const read = (p) => fs.readFileSync(p, "utf8");
const must = (p) => { if (!fs.existsSync(p)) { console.error(`Not found: ${p}\nRun bubblewrap init in ${dir} first.`); process.exit(1); } return p; };

const CHROME_PACKAGES = ["com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary"];
const twaPath = must(path.join(dir, "twa-manifest.json"));
const twa = JSON.parse(read(twaPath));
const pkg = twa.packageId;
const cfg = JSON.parse(read(path.join(here, "ads-config.json")));
if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(pkg || "")) { console.error(`Bad packageId in twa-manifest.json: ${pkg}`); process.exit(1); }
if (cfg.admobAppId.startsWith("ca-app-pub-3940256099942544")) console.warn("ads-config.json still has Google's TEST ad IDs (fine for testing, replace before release).");

// 1. The ad screen
const javaDir = path.join(dir, "app", "src", "main", "java", ...pkg.split("."));
fs.mkdirSync(javaDir, { recursive: true });
const java = read(path.join(here, "RewardedAdActivity.java.template")).replace(/__PACKAGE__/g, pkg).replace(/__AD_UNIT_ID__/g, cfg.rewardedAdUnitId);
fs.writeFileSync(path.join(javaDir, "RewardedAdActivity.java"), java);

// 2. AndroidManifest.xml: the AdMob app ID and the ad screen, opened by runethread://rewarded
const manifestPath = must(path.join(dir, "app", "src", "main", "AndroidManifest.xml"));
let manifest = read(manifestPath).replace(/\s*<!-- rune-thread-ads -->[\s\S]*?<!-- \/rune-thread-ads -->/, "");
const block = `
        <!-- rune-thread-ads -->
        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${cfg.admobAppId}" />
        <activity
            android:name="${pkg}.RewardedAdActivity"
            android:exported="true"
            android:excludeFromRecents="true"
            android:configChanges="orientation|screenSize|screenLayout|keyboardHidden"
            android:theme="@android:style/Theme.Translucent.NoTitleBar">
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="runethread" android:host="rewarded" />
            </intent-filter>
        </activity>
        <!-- /rune-thread-ads -->
`;
const end = manifest.lastIndexOf("</application>");
if (end < 0) { console.error("No </application> in AndroidManifest.xml"); process.exit(1); }
const lineStart = manifest.lastIndexOf("\n", end) + 1; // insert above the </application> line
manifest = manifest.slice(0, lineStart) + block.replace(/^\n/, "") + manifest.slice(lineStart);

// 2b. Let the app see which Chrome versions are installed (Android 11+ hides other apps unless listed here)
manifest = manifest.replace(/\s*<!-- rune-thread-chrome -->[\s\S]*?<!-- \/rune-thread-chrome -->/, "");
const queries = `
    <!-- rune-thread-chrome -->
    <uses-permission android:name="com.google.android.gms.permission.AD_ID" />
    <queries>
${CHROME_PACKAGES.map((p) => `        <package android:name="${p}" />`).join("\n")}
    </queries>
    <!-- /rune-thread-chrome -->
`;
const appStart = manifest.indexOf("<application");
if (appStart < 0) { console.error("No <application> in AndroidManifest.xml"); process.exit(1); }
const appLine = manifest.lastIndexOf("\n", appStart) + 1;
manifest = manifest.slice(0, appLine) + queries.replace(/^\n/, "") + manifest.slice(appLine);
// 2d. The start screen (LauncherActivity, with the splash) opens sideways too. Without this it opened upright
// and the screen turned when the game appeared (the game itself is sideways from twa-manifest orientation).
manifest = manifest.replace(/(<activity android:name="LauncherActivity")(?![^>]*screenOrientation)/,
  '$1\n            android:screenOrientation="sensorLandscape"');
fs.writeFileSync(manifestPath, manifest);

// 2c. LauncherActivity: always open the game in Chrome when it is installed.
// Other browsers (e.g. Samsung Internet) may ignore the landscape + fullscreen settings, and Play Billing needs Chrome.
const launcherPath = must(path.join(javaDir, "LauncherActivity.java"));
let launcher = read(launcherPath).replace(/\s*\/\/ rune-thread-chrome[\s\S]*?\/\/ \/rune-thread-chrome\n/, "\n");
const override = `
    // rune-thread-chrome (added by android/apply-native.mjs)
    private static final String[] CHROME_PACKAGES = { ${CHROME_PACKAGES.map((p) => `"${p}"`).join(", ")} };

    @Override
    protected com.google.androidbrowserhelper.trusted.TwaLauncher createTwaLauncher() {
        android.content.pm.PackageManager pm = getPackageManager();
        for (String p : CHROME_PACKAGES) {
            try {
                android.content.pm.ApplicationInfo ai = pm.getApplicationInfo(p, 0);
                if (ai.enabled) return new com.google.androidbrowserhelper.trusted.TwaLauncher(this, p);
            } catch (android.content.pm.PackageManager.NameNotFoundException e) { /* not installed */ }
        }
        return super.createTwaLauncher(); // no Chrome: the phone's default browser
    }

    // Full screen that also uses the camera notch side of the screen (Bubblewrap's "fullscreen" leaves a dark strip there)
    @Override
    protected androidx.browser.trusted.TrustedWebActivityDisplayMode getDisplayMode() {
        return new androidx.browser.trusted.TrustedWebActivityDisplayMode.ImmersiveMode(true,
                android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES);
    }
    // /rune-thread-chrome
`;
const classOpen = launcher.indexOf("{", launcher.indexOf("class LauncherActivity"));
if (classOpen < 0) { console.error("No LauncherActivity class in " + launcherPath); process.exit(1); }
launcher = launcher.slice(0, classOpen + 1) + override + launcher.slice(classOpen + 1);
fs.writeFileSync(launcherPath, launcher);

// 3. app/build.gradle: the AdMob and consent libraries (AdMob needs minSdk 23 or higher)
const gradlePath = must(path.join(dir, "app", "build.gradle"));
let gradle = read(gradlePath);
if (!gradle.includes("play-services-ads")) {
  gradle = gradle.replace(/dependencies\s*\{/, (m) => `${m}
    implementation 'com.google.android.gms:play-services-ads:23.6.0'
    implementation 'com.google.android.ump:user-messaging-platform:3.1.0'`);
}
gradle = gradle.replace(/minSdkVersion\s+(\d+)/, (m, v) => (Number(v) < 23 ? "minSdkVersion 23" : m));
fs.writeFileSync(gradlePath, gradle);

// 4. --bump: new version for Play, in twa-manifest.json and build.gradle, and the checksum Bubblewrap compares
// (so `bubblewrap build` builds this project as it is instead of regenerating it)
if (bump) {
  const v = (Number(twa.appVersionCode) || 1) + 1;
  let t = read(twaPath)
    .replace(/("appVersionCode"\s*:\s*)\d+/, (m, a) => a + v)
    .replace(/("appVersionName"\s*:\s*)"[^"]*"/, (m, a) => `${a}"${v}"`)
    .replace(/("appVersion"\s*:\s*)"[^"]*"/, (m, a) => `${a}"${v}"`);
  fs.writeFileSync(twaPath, t);
  gradle = read(gradlePath).replace(/versionCode\s+\d+/, `versionCode ${v}`).replace(/versionName\s+"[^"]*"/, `versionName "${v}"`);
  fs.writeFileSync(gradlePath, gradle);
  console.log(`Version is now ${v}.`);
}
// 5. The app opens the game with its version in the address ("/?src=android&av=8"), so the game can ask players on an
// old version to update from Google Play (js/app-update.js, data/app-version.json)
{
  const code = Number(JSON.parse(read(twaPath)).appVersionCode) || 1;
  const start = `/?src=android&av=${code}`;
  fs.writeFileSync(twaPath, read(twaPath).replace(/("startUrl"\s*:\s*)"[^"]*"/, (m, a) => `${a}"${start}"`));
  fs.writeFileSync(gradlePath, read(gradlePath).replace(/launchUrl:\s*'[^']*'/, `launchUrl: '${start}'`));
  console.log(`Start address: ${start}`);
}
fs.writeFileSync(path.join(dir, "manifest-checksum.txt"), crypto.createHash("sha1").update(fs.readFileSync(twaPath)).digest("hex"));

console.log(`Ad screen, ad ID permission, Chrome launcher and sideways start screen added to ${dir} for ${pkg}.`);

# Rune Thread Android app (Capacitor): build script. Run from PowerShell:
#   .\build.ps1            test build: android-cap\rune-thread-debug.apk (install it on a phone to try)
#   .\build.ps1 -Release   Google Play build: android-cap\rune-thread-release.aab (asks for the keystore passwords)
# Uses Java 21 in %USERPROFILE%\.jdks and the Android SDK that Bubblewrap installed. Before a new Play upload, raise versionCode in
# android\app\build.gradle and the version in capacitor.config.json (av= and RuneThreadApp/), then run: npx cap sync android
param([switch]$Release)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:JAVA_HOME = "$env:USERPROFILE\.jdks\jdk-21.0.13.1+2"  # Capacitor 9 needs Java 21 (Eclipse Temurin)
$env:ANDROID_HOME = "$env:USERPROFILE\.bubblewrap\android_sdk"
Set-Location (Join-Path $here 'android')
try {
    if ($Release) {
        $ks = Read-Host 'Password for the Key Store' -AsSecureString
        $kp = Read-Host 'Password for the Key (Enter = same as Key Store)' -AsSecureString
        $plain = { param($s) [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)) }
        $env:RT_KEYSTORE_PASS = & $plain $ks
        $env:RT_KEY_PASS = & $plain $kp
        if (-not $env:RT_KEY_PASS) { $env:RT_KEY_PASS = $env:RT_KEYSTORE_PASS }
        .\gradlew.bat bundleRelease --console=plain
        if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
        Copy-Item 'app\build\outputs\bundle\release\app-release.aab' (Join-Path $here 'rune-thread-release.aab') -Force
        Write-Host "`nDone: $(Join-Path $here 'rune-thread-release.aab')  (upload this to Google Play)" -ForegroundColor Green
    } else {
        .\gradlew.bat assembleDebug --console=plain
        if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
        Copy-Item 'app\build\outputs\apk\debug\app-debug.apk' (Join-Path $here 'rune-thread-debug.apk') -Force
        Write-Host "`nDone: $(Join-Path $here 'rune-thread-debug.apk')" -ForegroundColor Green
    }
} finally {
    Remove-Item Env:RT_KEYSTORE_PASS, Env:RT_KEY_PASS -ErrorAction SilentlyContinue
    Set-Location $here
}

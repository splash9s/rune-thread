package com.runethread.game;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.OnUserEarnedRewardListener;
import com.google.android.gms.ads.initialization.InitializationStatus;
import com.google.android.gms.ads.initialization.OnInitializationCompleteListener;
import com.google.android.gms.ads.rewarded.RewardItem;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.gms.ads.rewarded.ServerSideVerificationOptions;
import com.google.android.ump.ConsentForm;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.FormError;
import com.google.android.ump.UserMessagingPlatform;

// Rune Thread: plays one AdMob rewarded ad, then closes and returns to the game.
// The game opens it through RuneThreadPlugin.showRewarded (data: runethread://rewarded?slot=..&nonce=..&uid=..).
// The reward is not given here: AdMob calls the admob-ssv server function with user_id = uid and
// custom_data = "slot:nonce", and the game claims it from the server when it is visible again.
// Copied from android/RewardedAdActivity.java.template (the Chrome app uses the same ad screen).
public class RewardedAdActivity extends Activity {
    private static final String AD_UNIT_ID = "ca-app-pub-9953980849513175/3034852597";
    private boolean started = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Uri data = getIntent().getData();
        final String slot = param(data, "slot");
        final String nonce = param(data, "nonce");
        final String uid = param(data, "uid");
        if (slot.isEmpty() || nonce.isEmpty() || uid.isEmpty()) { finish(); return; }

        // Consent first (required for players in the EEA, UK and Switzerland), then the ad
        final ConsentInformation consent = UserMessagingPlatform.getConsentInformation(this);
        consent.requestConsentInfoUpdate(this, new ConsentRequestParameters.Builder().build(),
            new ConsentInformation.OnConsentInfoUpdateSuccessListener() {
                @Override public void onConsentInfoUpdateSuccess() {
                    UserMessagingPlatform.loadAndShowConsentFormIfRequired(RewardedAdActivity.this,
                        new ConsentForm.OnConsentFormDismissedListener() {
                            @Override public void onConsentFormDismissed(FormError error) { startAd(consent, slot, nonce, uid); }
                        });
                }
            },
            new ConsentInformation.OnConsentInfoUpdateFailureListener() {
                @Override public void onConsentInfoUpdateFailure(FormError error) { startAd(consent, slot, nonce, uid); }
            });
    }

    private void startAd(ConsentInformation consent, final String slot, final String nonce, final String uid) {
        if (started) return;
        started = true;
        if (!consent.canRequestAds()) { fail(); return; }
        MobileAds.initialize(this, new OnInitializationCompleteListener() {
            @Override public void onInitializationComplete(InitializationStatus status) { loadAd(slot, nonce, uid); }
        });
    }

    private void loadAd(final String slot, final String nonce, final String uid) {
        RewardedAd.load(this, AD_UNIT_ID, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd ad) {
                if (isFinishing()) return;
                ad.setServerSideVerificationOptions(new ServerSideVerificationOptions.Builder()
                    .setUserId(uid)
                    .setCustomData(slot + ":" + nonce)
                    .build());
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override public void onAdDismissedFullScreenContent() { finish(); }
                    @Override public void onAdFailedToShowFullScreenContent(AdError error) { fail(); }
                });
                ad.show(RewardedAdActivity.this, new OnUserEarnedRewardListener() {
                    @Override public void onUserEarnedReward(RewardItem reward) { /* credited by the server (SSV) */ }
                });
            }
            @Override public void onAdFailedToLoad(LoadAdError error) { fail(); }
        });
    }

    private void fail() {
        Toast.makeText(this, "No ad is available right now. Please try again later.", Toast.LENGTH_SHORT).show();
        finish();
    }

    private static String param(Uri data, String name) {
        if (data == null) return "";
        String v = data.getQueryParameter(name);
        return v == null ? "" : v;
    }
}

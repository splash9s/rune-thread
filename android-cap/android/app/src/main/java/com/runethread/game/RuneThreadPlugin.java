package com.runethread.game;

import android.app.Activity;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.gms.ads.rewarded.ServerSideVerificationOptions;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// The game's link to the phone (window.Capacitor.Plugins.RuneThread in the page):
//   showRewarded({slot, nonce, uid}) -> {earned}: plays one AdMob rewarded ad (loaded ahead, so it shows at once).
//   googleSignIn({clientId, nonce}) -> {idToken} | {cancelled: true, reason?}: Gmail sign-in with Google's account sheet.
//   billingPrices({skus}) -> {items: [{id, price}]}: Google Play prices in the player's currency.
//   billingBuy({sku, accountId}) -> {purchaseToken} | {cancelled: true} | {pending: true}: Google Play's purchase sheet.
//   billingPurchases() -> {items: [{sku, purchaseToken}]}: paid purchases not consumed yet.
// Purchases are checked, credited and consumed by the play-purchase server function, not here (js/play-billing.js).
@CapacitorPlugin(name = "RuneThread")
public class RuneThreadPlugin extends Plugin implements PurchasesUpdatedListener {

    private BillingClient billing;
    private final Map<String, ProductDetails> products = new HashMap<>();
    private PluginCall buyCall; // the purchase sheet that is open

    // ---------- Rewarded ad ----------
    // One ad is loaded ahead (when the app opens, and again after each ad), so it shows at once when tapped.
    // Consent (EEA, UK, Switzerland) is asked before the first load.
    private static final String AD_UNIT_ID = "ca-app-pub-9953980849513175/3034852597";
    private static final long AD_WAIT_MS = 15000; // tapped before an ad was ready: how long to wait for one
    private final Handler main = new Handler(Looper.getMainLooper());
    private RewardedAd readyAd;
    private boolean adLoading = false;
    private PluginCall adCall;        // the ad the player asked for, waiting to be shown or playing
    private boolean adEarned = false; // the player watched long enough for the reward
    private boolean adShowing = false; // the ad is on screen (the wait timeout no longer applies)

    @Override
    public void load() { main.post(this::preloadAd); }

    private void preloadAd() {
        final Activity a = getActivity();
        if (a == null || adLoading || readyAd != null) return;
        adLoading = true;
        final ConsentInformation consent = UserMessagingPlatform.getConsentInformation(a);
        consent.requestConsentInfoUpdate(a, new ConsentRequestParameters.Builder().build(),
            () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(a, err -> loadAd(consent)),
            err -> loadAd(consent));
    }

    private void loadAd(ConsentInformation consent) {
        if (!consent.canRequestAds()) { adLoading = false; adUnavailable(); return; }
        final Context ctx = getContext();
        MobileAds.initialize(ctx, status -> RewardedAd.load(ctx, AD_UNIT_ID, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd ad) {
                adLoading = false;
                readyAd = ad;
                if (adCall != null) showAd();
            }
            @Override public void onAdFailedToLoad(LoadAdError error) {
                adLoading = false;
                adUnavailable();
            }
        }));
    }

    private void adUnavailable() {
        if (adCall == null) return;
        PluginCall c = adCall;
        adCall = null;
        c.reject("No ad is available right now");
    }

    // showRewarded({slot, nonce, uid}) -> {earned}: plays one ad; earned is true when the player watched for the reward.
    // The ad also reports to AdMob's server check (admob-ssv) with user_id = uid and custom_data = "slot:nonce".
    @PluginMethod
    public void showRewarded(final PluginCall call) {
        if (call.getString("slot", "").isEmpty() || call.getString("uid", "").isEmpty()) { call.reject("missing slot or uid"); return; }
        call.setKeepAlive(true);
        main.post(() -> {
            if (adCall != null) { call.reject("An ad is already open"); return; }
            adCall = call;
            if (readyAd != null) { showAd(); return; }
            preloadAd();
            main.postDelayed(() -> { if (adCall == call && !adShowing) adUnavailable(); }, AD_WAIT_MS);
        });
    }

    private void showAd() {
        final PluginCall call = adCall;
        final RewardedAd ad = readyAd;
        final Activity a = getActivity();
        if (call == null || ad == null || a == null) return;
        readyAd = null;
        adEarned = false;
        adShowing = true;
        ad.setServerSideVerificationOptions(new ServerSideVerificationOptions.Builder()
            .setUserId(call.getString("uid", ""))
            .setCustomData(call.getString("slot", "") + ":" + call.getString("nonce", ""))
            .build());
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() {
                // The reward event can arrive just after the ad closes: answer a moment later
                main.postDelayed(() -> {
                    adShowing = false;
                    adCall = null;
                    JSObject r = new JSObject();
                    r.put("earned", adEarned);
                    call.setKeepAlive(false);
                    call.resolve(r);
                    preloadAd();
                }, 500);
            }
            @Override public void onAdFailedToShowFullScreenContent(AdError error) {
                adShowing = false;
                adCall = null;
                call.setKeepAlive(false);
                call.reject("The ad could not open");
                preloadAd();
            }
        });
        ad.show(a, reward -> adEarned = true);
    }

    // ---------- Gmail sign-in ----------
    // googleSignIn({clientId, nonce}) -> {idToken} | {cancelled: true}: Google's own account sheet (no browser).
    // clientId is the Web client ID that Supabase's Google sign-in uses; nonce is the SHA-256 (hex) of the page's
    // random nonce. The page signs in to Supabase with the token (js/cloud.js). Needs an Android OAuth client for
    // com.runethread.game and this app's signing key (SHA-1) in the same Google Cloud project.
    @PluginMethod
    public void googleSignIn(final PluginCall call) {
        String clientId = call.getString("clientId", ""), nonce = call.getString("nonce", "");
        if (clientId.isEmpty() || getActivity() == null) { call.reject("missing clientId"); return; }
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).setNonce(nonce).build();
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager.create(getContext()).getCredentialAsync(getActivity(), request, null,
            ContextCompat.getMainExecutor(getContext()),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override public void onResult(GetCredentialResponse response) {
                    Credential c = response.getCredential();
                    if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                        JSObject r = new JSObject();
                        r.put("idToken", GoogleIdTokenCredential.createFrom(c.getData()).getIdToken());
                        call.resolve(r);
                    } else {
                        call.reject("unexpected sign-in result");
                    }
                }
                @Override public void onError(GetCredentialException e) {
                    if (e instanceof GetCredentialCancellationException) {
                        JSObject r = new JSObject();
                        r.put("cancelled", true);
                        if (e.getMessage() != null) r.put("reason", e.getMessage()); // e.g. Google refused this app's key: shown by js/cloud.js
                        call.resolve(r);
                    } else {
                        call.reject(e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
                    }
                }
            });
    }

    // ---------- Google Play Billing ----------

    private interface Ready { void run(BillingClient c); }

    private void withBilling(PluginCall call, Ready then) {
        if (billing == null) {
            billing = BillingClient.newBuilder(getContext())
                .setListener(this)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .enableAutoServiceReconnection()
                .build();
        }
        if (billing.isReady()) { then.run(billing); return; }
        billing.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) then.run(billing);
                else call.reject("Google Play is not available (" + r.getResponseCode() + ")");
            }
            @Override public void onBillingServiceDisconnected() { /* reconnects by itself (enableAutoServiceReconnection) */ }
        });
    }

    private void loadProducts(BillingClient c, List<String> skus, PluginCall call, Runnable then) {
        List<QueryProductDetailsParams.Product> list = new ArrayList<>();
        for (String s : skus) {
            list.add(QueryProductDetailsParams.Product.newBuilder().setProductId(s).setProductType(BillingClient.ProductType.INAPP).build());
        }
        if (list.isEmpty()) { then.run(); return; }
        c.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(list).build(), (r, res) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) { call.reject("prices failed (" + r.getResponseCode() + ")"); return; }
            for (ProductDetails d : res.getProductDetailsList()) products.put(d.getProductId(), d);
            then.run();
        });
    }

    @PluginMethod
    public void billingPrices(PluginCall call) {
        List<String> skus = new ArrayList<>();
        try {
            JSArray arr = call.getArray("skus");
            if (arr != null) for (Object o : arr.toList()) skus.add(String.valueOf(o));
        } catch (Exception e) { call.reject("bad skus"); return; }
        withBilling(call, c -> loadProducts(c, skus, call, () -> {
            JSArray items = new JSArray();
            for (String s : skus) {
                ProductDetails d = products.get(s);
                if (d == null || d.getOneTimePurchaseOfferDetails() == null) continue;
                JSObject o = new JSObject();
                o.put("id", s);
                o.put("price", d.getOneTimePurchaseOfferDetails().getFormattedPrice());
                items.put(o);
            }
            JSObject r = new JSObject();
            r.put("items", items);
            call.resolve(r);
        }));
    }

    @PluginMethod
    public void billingBuy(PluginCall call) {
        String sku = call.getString("sku", "");
        String accountId = call.getString("accountId", "");
        if (sku.isEmpty()) { call.reject("missing sku"); return; }
        if (buyCall != null) { call.reject("a purchase is already open"); return; }
        withBilling(call, c -> loadProducts(c, Collections.singletonList(sku), call, () -> {
            ProductDetails d = products.get(sku);
            if (d == null) { call.reject("product not found: " + sku); return; }
            BillingFlowParams.Builder p = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(Collections.singletonList(
                    BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build()));
            if (!accountId.isEmpty()) p.setObfuscatedAccountId(accountId);
            call.setKeepAlive(true);
            buyCall = call;
            getActivity().runOnUiThread(() -> {
                BillingResult r = c.launchBillingFlow(getActivity(), p.build());
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) {
                    PluginCall bc = buyCall;
                    buyCall = null;
                    if (bc != null) { bc.setKeepAlive(false); bc.reject("purchase could not start (" + r.getResponseCode() + ")"); }
                }
            });
        }));
    }

    @Override
    public void onPurchasesUpdated(BillingResult r, List<Purchase> purchases) {
        PluginCall call = buyCall;
        buyCall = null;
        if (call == null) return; // a purchase finished outside a sheet we opened: billingPurchases picks it up
        call.setKeepAlive(false);
        int code = r.getResponseCode();
        JSObject out = new JSObject();
        if (code == BillingClient.BillingResponseCode.USER_CANCELED) { out.put("cancelled", true); call.resolve(out); return; }
        if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) { out.put("alreadyOwned", true); call.resolve(out); return; }
        if (code != BillingClient.BillingResponseCode.OK || purchases == null || purchases.isEmpty()) {
            call.reject("purchase failed (" + code + ")");
            return;
        }
        Purchase p = purchases.get(0);
        if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) { out.put("pending", true); call.resolve(out); return; }
        out.put("purchaseToken", p.getPurchaseToken());
        out.put("sku", p.getProducts().isEmpty() ? "" : p.getProducts().get(0));
        call.resolve(out);
    }

    @PluginMethod
    public void billingPurchases(PluginCall call) {
        withBilling(call, c -> c.queryPurchasesAsync(
            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (r, list) -> {
                if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) { call.reject("purchases failed (" + r.getResponseCode() + ")"); return; }
                JSArray items = new JSArray();
                for (Purchase p : list) {
                    if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) continue;
                    for (String sku : p.getProducts()) {
                        JSObject o = new JSObject();
                        o.put("sku", sku);
                        o.put("purchaseToken", p.getPurchaseToken());
                        items.put(o);
                    }
                }
                JSObject out = new JSObject();
                out.put("items", items);
                call.resolve(out);
            }));
    }
}

package com.runethread.game;

import android.content.Intent;
import android.net.Uri;

import androidx.activity.result.ActivityResult;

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
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// The game's link to the phone (window.Capacitor.Plugins.RuneThread in the page):
//   showRewarded({slot, nonce, uid}): plays one AdMob rewarded ad (RewardedAdActivity); resolves when the player is back.
//     The reward is credited by the admob-ssv server function, the game claims it (js/rewarded-ad.js).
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

    @PluginMethod
    public void showRewarded(PluginCall call) {
        String slot = call.getString("slot", ""), nonce = call.getString("nonce", ""), uid = call.getString("uid", "");
        if (slot.isEmpty() || nonce.isEmpty() || uid.isEmpty()) { call.reject("missing slot, nonce or uid"); return; }
        Uri data = new Uri.Builder().scheme("runethread").authority("rewarded")
            .appendQueryParameter("slot", slot).appendQueryParameter("nonce", nonce).appendQueryParameter("uid", uid).build();
        Intent intent = new Intent(getContext(), RewardedAdActivity.class).setData(data);
        startActivityForResult(call, intent, "rewardedDone");
    }

    @ActivityCallback
    private void rewardedDone(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        r.put("done", true);
        call.resolve(r);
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

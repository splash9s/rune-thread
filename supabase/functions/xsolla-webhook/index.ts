// Rune Thread: Xsolla webhook. Records paid diamond and gold packs in diamond_topups (once per Xsolla order);
// the game claims them with claim_diamond_topups(), like Stripe and Google Play top-ups.
// Deploy with --no-verify-jwt (Xsolla does not send a Supabase JWT).
// Webhook URL in Xsolla (Settings > Webhooks): https://<project>.supabase.co/functions/v1/xsolla-webhook
// Secrets: XSOLLA_WEBHOOK_SECRET (the secret key from Settings > Webhooks).
//          XSOLLA_SANDBOX = "1" while testing; sandbox orders are only credited while it is "1".
// Handles: user_validation (does this player exist), order_paid (credit), order_canceled (take back).
// Other notification types (payment, refund on older accounts) are acknowledged and ignored.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// Xsolla package SKU -> what it gives. Must match xsolla/catalog.json, playSku in js/ui.js and xsolla-token.
const PACKS: Record<string, { diamonds: number; gold: number }> = {
  diamonds_500: { diamonds: 500, gold: 0 },
  diamonds_4000: { diamonds: 4000, gold: 0 },
  diamonds_8000: { diamonds: 8000, gold: 0 },
  diamonds_18000: { diamonds: 18000, gold: 0 },
  diamonds_30000: { diamonds: 30000, gold: 0 },
  gold_30000: { diamonds: 0, gold: 30000 },
  gold_100000: { diamonds: 0, gold: 100000 },
};

const enc = new TextEncoder();

function fail(code: string, message: string): Response {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status: 400,
    headers: { "content-type": "application/json" },
  });
}
const ok = () => new Response(null, { status: 204 });

async function sha1Hex(text: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-1", enc.encode(text));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });

  const secret = Deno.env.get("XSOLLA_WEBHOOK_SECRET");
  if (!secret) return new Response("webhook secret not set", { status: 500 });

  // Authorization: Signature <sha1(raw body + secret)>
  const body = await req.text();
  const sig = (req.headers.get("authorization") ?? "").replace(/^Signature\s+/i, "").trim().toLowerCase();
  if (!sig || !safeEqual(sig, await sha1Hex(body + secret))) return fail("INVALID_SIGNATURE", "Invalid signature");

  let n: any;
  try { n = JSON.parse(body); } catch { return fail("INVALID_PARAMETER", "Invalid JSON"); }
  const type = String(n.notification_type ?? "");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // The player ID we sent in the payment token is the Supabase user ID
  async function userExists(id: string): Promise<boolean | null> {
    if (!UUID.test(id)) return false;
    const { data, error } = await admin.auth.admin.getUserById(id);
    if (data?.user) return true;
    if (!error || error.status === 404 || /not found/i.test(error.message ?? "")) return false;
    return null; // null = server trouble, Xsolla should retry
  }

  if (type === "user_validation") {
    const exists = await userExists(String(n.user?.id ?? n.user?.external_id ?? ""));
    if (exists === null) return new Response("database error", { status: 500 });
    return exists ? ok() : fail("INVALID_USER", "Invalid user");
  }

  if (type !== "order_paid" && type !== "order_canceled") return ok();

  const orderId = n.order?.id;
  if (!orderId) return fail("INVALID_PARAMETER", "Missing order id");
  const sandbox = n.order?.mode === "sandbox" || Number(n.billing?.transaction?.dry_run) === 1;
  if (sandbox && Deno.env.get("XSOLLA_SANDBOX") !== "1") return ok(); // live mode: test orders give nothing

  if (type === "order_canceled") {
    const { data: orig, error: findErr } = await admin
      .from("diamond_topups").select("user_id, diamonds, gold, amount_total, currency")
      .eq("payment_id", `xs_${orderId}`).maybeSingle();
    if (findErr) return new Response("database error", { status: 500 });
    if (!orig) return ok(); // nothing was credited for this order
    const { error } = await admin.from("diamond_topups").insert({
      payment_id: `xs_cancel_${orderId}`,
      user_id: orig.user_id,
      diamonds: -orig.diamonds,
      gold: -orig.gold,
      amount_total: orig.amount_total == null ? null : -orig.amount_total,
      currency: orig.currency,
      payment_intent: `xsolla_${orderId}`,
      claimed: false,
    });
    // 23505 = already recorded (Xsolla retried)
    if (error && error.code !== "23505") return new Response("database error", { status: 500 });
    return ok();
  }

  // order_paid. A package order lists the package and the currency inside it; only the package SKUs count.
  const uid = String(n.user?.external_id ?? n.user?.id ?? "");
  const exists = await userExists(uid);
  if (exists === null) return new Response("database error", { status: 500 });
  if (!exists) return fail("INVALID_USER", "Invalid user");

  let diamonds = 0, gold = 0;
  for (const it of Array.isArray(n.items) ? n.items : []) {
    const pack = PACKS[String(it?.sku ?? "")];
    if (!pack || it.is_bundle_content) continue;
    const q = Math.max(1, Math.floor(Number(it.quantity) || 1));
    diamonds += pack.diamonds * q;
    gold += pack.gold * q;
  }
  if (!diamonds && !gold) return fail("INVALID_PARAMETER", "No known pack in this order");

  const amount = Number(n.order?.amount);
  const { error } = await admin.from("diamond_topups").insert({
    payment_id: `xs_${orderId}`,
    user_id: uid,
    diamonds,
    gold,
    amount_total: Number.isFinite(amount) ? Math.round(amount * 100) : null, // minor units, like Stripe
    currency: String(n.order?.currency ?? "").toLowerCase() || "xsolla",
    payment_intent: `xsolla_${orderId}`,
  });
  // 23505 = already recorded (Xsolla retried). Acknowledge without crediting again.
  if (error && error.code !== "23505") return new Response("database error", { status: 500 });
  return ok();
});

// Rune Thread: Xsolla checkout. The game calls it with the player's Supabase JWT (deploy normally, JWT check on)
// and { sku, lang }. It asks Xsolla for a payment token for that pack and returns the Pay Station address,
// which the game opens in a new window. After payment, xsolla-webhook records the pack in diamond_topups.
// Secrets: XSOLLA_PROJECT_ID, XSOLLA_API_KEY (Company settings > API keys),
//          XSOLLA_SANDBOX = "1" while testing (test payments, sandbox Pay Station).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// Must match xsolla/catalog.json and xsolla-webhook
const SKUS = new Set(["diamonds_500", "diamonds_4000", "diamonds_8000", "diamonds_18000", "diamonds_30000", "gold_30000", "gold_100000"]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ ok: false, error: "method not allowed" }, 405);

  const projectId = Deno.env.get("XSOLLA_PROJECT_ID") ?? "";
  const apiKey = Deno.env.get("XSOLLA_API_KEY") ?? "";
  if (!projectId || !apiKey) return reply({ ok: false, error: "Xsolla is not set up on the server yet" }, 500);
  const sandbox = Deno.env.get("XSOLLA_SANDBOX") === "1";

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  const user = userData?.user;
  if (userErr || !user) return reply({ ok: false, error: "not signed in" }, 401);
  if (user.is_anonymous) return reply({ ok: false, error: "Link your Gmail in Settings to top up" }, 403);

  let sku = "", lang = "en";
  try {
    const body = await req.json();
    sku = String(body.sku ?? "");
    lang = body.lang === "th" ? "th" : "en";
  } catch { /* checked below */ }
  if (!SKUS.has(sku)) return reply({ ok: false, error: "unknown pack" }, 400);

  // Xsolla needs the player's country or IPv4 address to pick the currency and payment methods
  const headers: Record<string, string> = {
    "content-type": "application/json",
    authorization: "Basic " + btoa(`${projectId}:${apiKey}`),
  };
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) headers["X-User-Ip"] = ip;
  const country = (req.headers.get("cf-ipcountry") ?? "").toUpperCase();

  const payload: Record<string, unknown> = {
    sandbox,
    user: {
      id: { value: user.id },
      ...(user.email ? { email: { value: user.email } } : {}),
      ...(!headers["X-User-Ip"] && /^[A-Z]{2}$/.test(country) && country !== "XX"
        ? { country: { value: country, allow_modify: true } } : {}),
    },
    purchase: { items: [{ sku, quantity: 1 }] },
    settings: {
      language: lang,
      return_url: "https://rune-thread.com/",
      ui: { theme: "6a54b174c01b9c25e5679fa2" }, // dark
    },
  };

  const r = await fetch(`https://store.xsolla.com/api/v3/project/${encodeURIComponent(projectId)}/admin/payment/token`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const text = await r.text();
  if (!r.ok) {
    console.warn(`xsolla token error ${r.status}: ${text.slice(0, 500)}`);
    return reply({ ok: false, error: `Xsolla error ${r.status}` }, 502);
  }
  let token = "";
  try { token = JSON.parse(text).token ?? ""; } catch { /* checked below */ }
  if (!token) return reply({ ok: false, error: "Xsolla gave no token" }, 502);

  const host = sandbox ? "https://sandbox-secure.xsolla.com" : "https://secure.xsolla.com";
  return reply({ ok: true, url: `${host}/paystation4/?token=${encodeURIComponent(token)}`, sandbox });
});

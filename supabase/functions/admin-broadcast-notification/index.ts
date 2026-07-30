// Supabase Edge Function: admin-broadcast-notification
//
// Called by the admin panel's "Broadcast Notification" button. Runs
// server-side so the actual call to Expo's push API happens from Deno,
// not the admin's browser — this avoids the "Failed to fetch" errors that
// direct browser → exp.host calls can hit (CORS / flaky network / ad
// blockers). Also re-verifies the caller is an admin before sending anything.
//
// Expected request body:
//   { "title": "...", "body": "...", "audience": "all" | "customers" | "workers" }
//
// Deploy:
//   npx supabase functions deploy admin-broadcast-notification

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL         = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY    = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const EXPO_PUSH_URL        = "https://exp.host/--/api/v2/push/send";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    // ── 1. Identify + verify the caller is an admin ──────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

    const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: callerData, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !callerData?.user) {
      return json({ error: "Invalid session — please log in again" }, 401);
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const { data: callerProfile, error: profErr } = await admin
      .from("profiles")
      .select("role, is_admin")
      .eq("id", callerData.user.id)
      .single();

    // A2 step 1: accept role='admin' OR is_admin=true — matches the
    // pattern the 5 admin_* RPCs already use. Purely additive: any
    // account that worked before still works, this only widens who
    // else is also allowed.
    if (profErr || (callerProfile?.role !== "admin" && callerProfile?.is_admin !== true)) {
      return json({ error: "Sirf admin yeh action kar sakta hai" }, 403);
    }

    // ── 2. Validate input ─────────────────────────────────────────────────
    const { title, body, audience } = await req.json();
    const cleanTitle = (title ?? "").trim();
    const cleanBody = (body ?? "").trim();
    if (!cleanTitle) return json({ error: "Title required" }, 400);
    if (!cleanBody) return json({ error: "Message required" }, 400);
    const validAudiences = ["all", "customers", "workers"];
    const aud = validAudiences.includes(audience) ? audience : "all";

    // ── 3. Fetch push tokens for the target audience ─────────────────────
    let q = admin.from("profiles").select("push_token, role").not("push_token", "is", null).not("push_token", "eq", "");
    if (aud === "customers") q = q.eq("role", "customer");
    if (aud === "workers") q = q.eq("role", "worker");
    const { data: profiles, error: fetchErr } = await q;
    if (fetchErr) return json({ error: fetchErr.message }, 500);

    const tokens = (profiles ?? [])
      .map((p: { push_token: string | null }) => p.push_token)
      .filter((t: string | null): t is string => !!t && t.startsWith("ExponentPushToken"));

    if (tokens.length === 0) {
      return json({ error: "Koi recipient nahi mila (push tokens missing)" }, 200);
    }

    // ── 4. Batch into groups of 100 (Expo limit per request) and send ────
    let totalSent = 0;
    for (let i = 0; i < tokens.length; i += 100) {
      const batch = tokens.slice(i, i + 100);
      const messages = batch.map((token) => ({
        to: token,
        title: cleanTitle,
        body: cleanBody,
        sound: "default",
        priority: "high",
        data: { type: "broadcast", screen: "Home" },
      }));

      const resp = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Accept-Encoding": "gzip, deflate",
        },
        body: JSON.stringify(messages),
      });

      if (!resp.ok) {
        console.error("Expo push API error:", resp.status, await resp.text());
        continue; // keep trying remaining batches rather than aborting entirely
      }
      totalSent += batch.length;
    }

    // ── 5. Log to notification_logs (best-effort — table may not exist) ──
    try {
      await admin.from("notification_logs").insert({
        title: cleanTitle,
        body: cleanBody,
        audience: aud,
        recipient_count: totalSent,
        sent_at: new Date().toISOString(),
        sent_by: callerData.user.id,
      });
    } catch (logErr) {
      console.error("notification_logs insert failed (non-fatal):", logErr);
    }

    return json({ success: true, sent: totalSent, attempted: tokens.length });
  } catch (e) {
    console.error("admin-broadcast-notification error:", e);
    return json({ error: e?.message ?? "Unknown error" }, 500);
  }
});

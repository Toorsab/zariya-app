// Supabase Edge Function: admin-delete-user
//
// Called by the admin panel's "Delete" button (customers + workers).
// Runs server-side with the service_role key — the browser NEVER sees it.
// Re-verifies the caller is an admin using their own JWT before doing
// anything, so this can't be abused even if someone finds the endpoint.
//
// Expected request body: { "userId": "<uuid>" }
//
// Deploy:
//   npx supabase functions deploy admin-delete-user
// Secrets required (set once per project — usually already set for
// send-push-notification / agora-token, Supabase provides these automatically
// to every Edge Function, no manual setup needed):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL          = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY     = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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
    // ── 1. Identify the caller from their Authorization header ──────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

    const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: callerData, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !callerData?.user) {
      return json({ error: "Invalid session — please log in again" }, 401);
    }

    // ── 2. Re-verify the caller is an admin (server-side, can't be spoofed) ──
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

    // ── 3. Validate input ─────────────────────────────────────────────────
    const { userId } = await req.json();
    if (!userId || typeof userId !== "string") {
      return json({ error: "userId required" }, 400);
    }
    if (userId === callerData.user.id) {
      return json({ error: "Aap apna khud ka admin account delete nahi kar sakte" }, 400);
    }

    // ── 4. Delete the profile row first (in case FK constraints reference it) ──
    const { error: profileDeleteErr } = await admin
      .from("profiles")
      .delete()
      .eq("id", userId);

    if (profileDeleteErr) {
      // Postgres FK violation (code 23503) — this user still has bookings
      // referencing them and the bookings.customer_id/worker_id FK isn't
      // ON DELETE SET NULL. Surface a clear message instead of a raw DB error.
      if (profileDeleteErr.code === "23503") {
        return json({
          error: "Is account ki booking history maujood hai jo delete hone se rok rahi hai. Pehle bookings.customer_id/worker_id FK ko ON DELETE SET NULL set karein.",
        }, 409);
      }
      return json({ error: `Profile delete fail: ${profileDeleteErr.message}` }, 500);
    }

    // ── 5. Delete the auth user (removes their login entirely) ───────────
    // BUG FIX (verified-bugs pass): profile delete happens first (see step 4
    // comment — deliberately, so a still-referenced-by-bookings profile
    // fails cleanly with nothing deleted yet). But that means if THIS step
    // fails, the profile is already gone while Auth access remains —
    // leaving a partial account (visible to nothing in the app, since
    // there's no profile, but still able to log in). Retrying a few times
    // before giving up meaningfully reduces the odds of a transient
    // network/Auth-service hiccup causing that, without changing the
    // deliberate ordering above.
    let authDeleteErr: { message: string } | null = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      authDeleteErr = error;
      if (!authDeleteErr) break;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 500 * attempt));
    }

    if (authDeleteErr) {
      // Profile row is already gone at this point despite 3 attempts —
      // surface this as a distinctly-flagged partial failure (not just a
      // generic error) so the admin panel can show a clear "needs manual
      // follow-up in Supabase Dashboard → Authentication" message instead
      // of a normal failed-delete message that implies nothing happened.
      console.error("Auth user delete failed after profile delete (3 attempts):", authDeleteErr);
      return json({
        error: `Profile delete ho gaya lekin Auth account delete 3 baar try karne ke baad bhi fail hua: ${authDeleteErr.message}. Supabase Dashboard → Authentication mein manually is user (id: ${userId}) ko delete karein.`,
        partial: true,
        orphanedAuthUserId: userId,
      }, 500);
    }

    return json({ success: true });
  } catch (e) {
    console.error("admin-delete-user error:", e);
    return json({ error: e?.message ?? "Unknown error" }, 500);
  }
});

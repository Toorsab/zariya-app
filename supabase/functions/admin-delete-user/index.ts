// Supabase Edge Function: admin-delete-user
//
// Called by the admin panel's "Delete" button (customers + workers).
// Runs server-side with the service_role key — the browser NEVER sees it.
// Re-verifies the caller is an admin using their own JWT before doing
// anything, so this can't be abused even if someone finds the endpoint.
//
// Behaviour:
//   1. If the target user has NO history anywhere (bookings, messages,
//      calls, disputes, booking_offers) → hard delete: profile row + auth
//      user gone completely.
//   2. If the target user HAS booking history → anonymize instead of hard
//      delete: PII (name/phone/email/CNIC/photos/bio/location) is cleared
//      and the row is flagged is_deleted=true, but the row itself stays so
//      the OTHER side of their past bookings (chat, ratings, booking
//      records) doesn't lose its history. Auth user is still deleted either
//      way, so they can never log in again. Same pattern as the user-facing
//      delete-my-account function.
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

    // ── 4. Snapshot the row (needed for a rollback below if the anonymize
    // path succeeds but auth deletion then fails — see step 6) ───────────
    const { data: originalProfile, error: snapshotErr } = await admin
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    if (snapshotErr) {
      return json({ error: `Delete fail: ${snapshotErr.message}` }, 500);
    }

    // ── 5. Try a hard delete first; fall back to anonymize on FK conflict ──
    // Same pattern as delete-my-account (the user-facing self-delete
    // function): attempt the profile row delete before touching Auth, so a
    // failure here leaves nothing deleted yet. Still deliberately
    // profile-first — see delete-my-account's step 4 comment for why
    // reordering to auth-first would break the anonymize path via cascade.
    const { error: hardDeleteErr } = await admin
      .from("profiles")
      .delete()
      .eq("id", userId);

    let mode: "deleted" | "anonymized";

    if (!hardDeleteErr) {
      mode = "deleted";
    } else if (hardDeleteErr.code === "23503") {
      // Postgres FK violation — this user has bookings (or messages/calls/
      // disputes) referencing them and bookings.customer_id/worker_id isn't
      // ON DELETE SET NULL. Hard-deleting would either fail outright or,
      // worse, silently take the other party's booking history with it.
      // Anonymize instead: clear PII, keep the row (and the history) intact.
      const { error: anonymizeErr } = await admin
        .from("profiles")
        .update({
          name: "Deleted User",
          phone: null,
          email: null,
          cnic: null,
          cnic_front_url: null,
          cnic_back_url: null,
          selfie_url: null,
          profile_photo_url: null,
          bio: null,
          push_token: null,
          last_lat: null,
          last_lng: null,
          is_available: false,
          is_deleted: true,
          deleted_at: new Date().toISOString(),
        })
        .eq("id", userId);

      if (anonymizeErr) {
        return json({ error: `Delete fail: ${anonymizeErr.message}` }, 500);
      }
      mode = "anonymized";
    } else {
      return json({ error: `Profile delete fail: ${hardDeleteErr.message}` }, 500);
    }

    // ── 6. Delete the auth user (removes their login entirely either way) ─
    // BUG FIX (verified-bugs pass — same root cause as delete-my-account's
    // step 5, see that function for the full symptom writeup): profile
    // delete/anonymize happens first (see step 5 comment — deliberately,
    // so a still-referenced-by-bookings profile falls back to anonymize
    // cleanly, and so an auth-first delete can't cascade the profile row
    // away before the anonymize path even runs). But that means if THIS
    // step fails after the anonymize path already ran, the profile is left
    // as a live, loggable-into "Deleted User" row — exactly the corrupted
    // state users hit on their next login. Retrying a few times reduces
    // the odds of a transient hiccup causing that; if it still fails, roll
    // the anonymize back below rather than leaving it half-done.
    let authDeleteErr: { message: string } | null = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      authDeleteErr = error;
      if (!authDeleteErr) break;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 500 * attempt));
    }

    if (authDeleteErr) {
      console.error("Auth user delete failed after profile step (3 attempts):", authDeleteErr);

      if (mode === "anonymized" && originalProfile) {
        const { id: _id, ...restoreFields } = originalProfile;
        const { error: rollbackErr } = await admin
          .from("profiles")
          .update(restoreFields)
          .eq("id", userId);

        if (rollbackErr) {
          console.error("Anonymize rollback also failed:", rollbackErr);
          return json({
            error: `Delete fail hua aur profile restore bhi fail ho gaya: ${rollbackErr.message}. Supabase Dashboard → Authentication mein manually is user (id: ${userId}) ko check karein.`,
            partial: true,
            orphanedAuthUserId: userId,
          }, 500);
        }

        return json({
          error: `Delete abhi complete nahi hua (${authDeleteErr.message}). User ka profile waisa hi restore kar diya gaya hai jaisa pehle tha — dobara try karein.`,
        }, 500);
      }

      // Hard-delete path: profile row is already gone, nothing to roll
      // back — surface this as a distinctly-flagged partial failure so the
      // admin panel can show a clear "needs manual follow-up in Supabase
      // Dashboard → Authentication" message.
      return json({
        error: `Profile delete ho gaya lekin Auth account delete 3 baar try karne ke baad bhi fail hua: ${authDeleteErr.message}. Supabase Dashboard → Authentication mein manually is user (id: ${userId}) ko delete karein.`,
        partial: true,
        orphanedAuthUserId: userId,
      }, 500);
    }

    return json({ success: true, mode });
  } catch (e) {
    console.error("admin-delete-user error:", e);
    return json({ error: e?.message ?? "Unknown error" }, 500);
  }
});
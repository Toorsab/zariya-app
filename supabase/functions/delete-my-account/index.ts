// Supabase Edge Function: delete-my-account
//
// Called from inside the app (Customer/Worker Profile screen → Delete
// Account → Continue). Lets a logged-in user delete their OWN account.
// Runs server-side with the service_role key — the browser NEVER sees it.
// Caller is identified from their own JWT, so no one can delete anyone
// else's account through this endpoint.
//
// Behaviour:
//   1. Blocks deletion if the caller has an ACTIVE booking (pending /
//      accepted / on_the_way / arrived / in_progress) — they must finish
//      or cancel it first.
//   2. If the caller has NO history anywhere (bookings, messages, calls,
//      disputes, booking_offers) → hard delete: profile row + auth user
//      gone completely.
//   3. If the caller HAS history → anonymize instead of hard delete: PII
//      (name/phone/email/CNIC/photos/bio/location) is cleared and the row
//      is flagged is_deleted=true, but the row itself stays so the OTHER
//      side of their past bookings doesn't lose their history. Auth user
//      is still deleted either way, so they can never log in again.
//
// Expected request: no body needed — caller is taken from the JWT.
//
// Deploy:
//   npx supabase functions deploy delete-my-account
// Secrets required (Supabase provides these automatically to every Edge
// Function, no manual setup needed):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL          = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY     = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_KEY  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const ACTIVE_STATUSES = ["pending", "accepted", "on_the_way", "arrived", "in_progress"];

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
    // ── 1. Identify the caller from their own Authorization header ───────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

    const callerClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: callerData, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !callerData?.user) {
      return json({ error: "Invalid session — please log in again" }, 401);
    }
    const userId = callerData.user.id;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    // ── 2. Block deletion if there's an active (in-progress) booking ─────
    const { count: activeCount, error: activeErr } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .or(`customer_id.eq.${userId},worker_id.eq.${userId}`)
      .in("status", ACTIVE_STATUSES);

    if (activeErr) {
      return json({ error: `Booking check fail: ${activeErr.message}` }, 500);
    }
    if ((activeCount ?? 0) > 0) {
      return json({
        error: "Aap ki koi booking abhi active hai. Account delete karne se pehle usay complete ya cancel karein.",
      }, 409);
    }

    // ── 3. Try a hard delete first; fall back to anonymize on FK conflict ─
    // Same ordering rationale as admin-delete-user: attempt the profile
    // row delete before touching Auth, so a failure here leaves nothing
    // deleted yet.
    const { error: hardDeleteErr } = await admin
      .from("profiles")
      .delete()
      .eq("id", userId);

    let mode: "deleted" | "anonymized";

    if (!hardDeleteErr) {
      mode = "deleted";
    } else if (hardDeleteErr.code === "23503") {
      // Has booking/message/call/dispute history referencing this profile —
      // anonymize instead of hard-deleting so the other party's history
      // (chat, past bookings, ratings) stays intact.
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
        return json({ error: `Account delete fail: ${anonymizeErr.message}` }, 500);
      }
      mode = "anonymized";
    } else {
      return json({ error: `Account delete fail: ${hardDeleteErr.message}` }, 500);
    }

    // ── 4. Delete the auth user (removes their login entirely either way) ─
    let authDeleteErr: { message: string } | null = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      authDeleteErr = error;
      if (!authDeleteErr) break;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 500 * attempt));
    }

    if (authDeleteErr) {
      // Profile is already deleted/anonymized despite 3 attempts — flag
      // this distinctly so the app can tell the user their data is gone
      // but to contact support so login access gets manually revoked.
      console.error("Auth user delete failed after profile step (3 attempts):", authDeleteErr);
      return json({
        error: `Profile ${mode === "deleted" ? "delete" : "anonymize"} ho gaya lekin login access 3 baar try karne ke baad bhi remove nahi hua: ${authDeleteErr.message}. Support se rabta karein.`,
        partial: true,
        orphanedAuthUserId: userId,
      }, 500);
    }

    return json({ success: true, mode });
  } catch (e) {
    console.error("delete-my-account error:", e);
    return json({ error: e?.message ?? "Unknown error" }, 500);
  }
});

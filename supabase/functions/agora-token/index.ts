// Supabase Edge Function: agora-token
//
// Returns a short-lived Agora RTC token so a client can join a voice channel.
// The Agora App Certificate NEVER leaves the server — only the generated token
// (and the public App ID) are returned to the app.
//
// SECURITY FIX (verified-bugs pass): this used to hand out a valid token for
// ANY channel/uid requested, with no check that the caller was actually a
// party to that booking — meaning anyone who obtained a booking_id (used
// directly as the channel name) could get a token and silently join that
// call. Now the caller's JWT is verified and checked against
// bookings.customer_id/worker_id for the booking matching the requested
// channel before a token is issued.
//
// Secrets to set (Supabase Dashboard → Edge Functions → agora-token → Secrets):
//   AGORA_APP_ID           = your Agora project App ID
//   AGORA_APP_CERTIFICATE  = your Agora project primary certificate
//
// Deploy:
//   npx supabase functions deploy agora-token
//
// Request body: { "channel": "<booking_id>", "uid": <number> }
// Response:     { "appId": "...", "token": "...", "channel": "...", "uid": <number> }

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { RtcTokenBuilder, RtcRole } from "https://esm.sh/agora-token@^2";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const APP_ID = Deno.env.get("AGORA_APP_ID") ?? "";
const APP_CERT = Deno.env.get("AGORA_APP_CERTIFICATE") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  try {
    if (!APP_ID || !APP_CERT) {
      return json({ error: "Agora credentials not configured on server" }, 500);
    }

    const { channel, uid } = await req.json();
    if (!channel || uid === undefined || uid === null) {
      return json({ error: "channel and uid are required" }, 400);
    }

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

    // ── 2. Verify the caller is actually a party to this booking ─────────
    // channel is the booking_id (see comment above) — confirm the caller is
    // either the customer or the worker on that specific booking before
    // minting a token for it.
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
    const { data: booking, error: bookingErr } = await admin
      .from("bookings")
      .select("customer_id, worker_id")
      .eq("id", String(channel))
      .single();

    if (bookingErr || !booking) {
      return json({ error: "Booking not found" }, 404);
    }
    const isParty =
      booking.customer_id === callerData.user.id || booking.worker_id === callerData.user.id;
    if (!isParty) {
      return json({ error: "Aap is call ke party nahi hain" }, 403);
    }

    const expireSeconds = 3600; // token valid for 1 hour (plenty for one call)
    const token = RtcTokenBuilder.buildTokenWithUid(
      APP_ID,
      APP_CERT,
      String(channel),
      Number(uid),
      RtcRole.PUBLISHER,
      expireSeconds,
      expireSeconds
    );

    return json({ appId: APP_ID, token, channel: String(channel), uid: Number(uid) });
  } catch (e) {
    return json({ error: e?.message ?? "token generation failed" }, 500);
  }
});

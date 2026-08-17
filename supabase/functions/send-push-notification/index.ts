// Supabase Edge Function: send-push-notification
//
// Called by a Postgres trigger (see migration below) on:
//   - bookings INSERT  → notify the assigned worker (no-op today: worker_id
//     is always NULL at insert since the worker-matching redesign — kept
//     as a harmless no-op rather than removed, in case a future direct-
//     assign path is reintroduced)
//   - bookings UPDATE  → notify worker (on cancellation) OR customer (on
//     status change, including the new 'unmatched' terminal state)
//   - messages INSERT  → notify whichever party didn't send it
//   - a pg_cron backstop (send_scheduled_booking_reminders) → notify the
//     worker when a scheduled/future booking's time is approaching
//   - a pg_cron batch broadcast (progress_booking_offer_batches) → notify
//     every worker in a freshly-offered batch (type: "booking_offer")
//   (the old 30/60-min "worker didn't move" reminder/auto-reset cron was
//   removed — see migration 20260801120000_remove_worker_movement_auto_reset.sql
//   — customers now cancel + dispute manually instead)
//
// Expected request body (sent by the trigger via pg_net / http extension):
//   {
//     "type":       "INSERT" | "UPDATE" | "scheduled_reminder" | "booking_offer",
//     "table":      "bookings" | "messages",
//     "record":     { ...new row } | { booking_id, worker_ids: [...] },
//     "old_record": { ...previous row }   (only on bookings UPDATE)
//   }
//
// Deploy: npx supabase functions deploy send-push-notification

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

const SUPABASE_URL       = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// SECURITY FIX: this function is only meant to be called by our own
// pg_net trigger (20240630_push_trigger.sql), never directly by a client —
// but the URL itself isn't secret (stored in platform_settings, guessable
// from the project ref), so without this check anyone who found it could
// POST a fake { record: { worker_id: <real uuid>, address: <attacker text> } }
// and trigger a real push notification to a real user with attacker-chosen
// text. The trigger now sends this same secret as a header — see the
// updated 20240630_push_trigger.sql.
const PUSH_WEBHOOK_SECRET = Deno.env.get("PUSH_WEBHOOK_SECRET");

// Status labels shown in push notification body (Urdu/Roman Urdu)
const STATUS_LABELS: Record<string, string> = {
  accepted:    "✅ Worker ne kaam accept kar liya",
  // "on_the_way" used to have its own generic push here ("🚗 Worker aa raha
  // hai"). Per toor: that notification is now a real chat message the
  // worker's acceptance auto-sends (see accept_booking_offer() in
  // supabase/migrations) — it flows through the messages-INSERT branch
  // above instead, showing up with the worker's name + actual message text
  // rather than a generic system label. No entry here means this status
  // change is silently skipped below ("No label for status") rather than
  // double-notifying the customer.
  arrived:     "📍 Worker pahunch gaya",
  in_progress: "🔧 Kaam shuru ho gaya",
  completed:   "🎉 Kaam mukammal! Rating dein",
  cancelled:   "❌ Booking cancel ho gayi",
  // WORKER MATCHING REDESIGN: sent when the batch-progression cron gives
  // up (every candidate worker in range has already been offered and none
  // accepted) — this is a customer-facing terminal state, so it needs a
  // label here same as every other status the customer sees.
  unmatched:   "😔 Filhal koi worker available nahi",
};

async function sendExpoPush(token: string, title: string, body: string, data?: Record<string, string>) {
  if (!token?.startsWith("ExponentPushToken")) {
    console.log("Skipping invalid push token:", token?.slice(0, 20));
    return;
  }

  const payload = {
    to:       token,
    title,
    body,
    sound:    "default",
    priority: "high",
    data:     data ?? {},
    channelId: "default",
  };

  // RELIABILITY: previously a single transient failure (network blip,
  // Expo API momentary 5xx) silently and permanently lost the
  // notification — no retry, no re-queue, nothing. This is a fixed
  // 3-attempt retry with short backoff, purely at the delivery layer —
  // same payload, same Expo API, same response handling on success.
  const MAX_ATTEMPTS = 3;
  let lastResult: any = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Accept": "application/json", "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json();
      lastResult = result;

      // Expo returns 200 with a per-notification error status inside the
      // body for some failure modes (e.g. malformed token) — those aren't
      // transient, retrying won't help, so only retry on a non-2xx HTTP
      // status (network/server-level failure).
      if (res.ok) {
        console.log("Expo push result:", JSON.stringify(result));
        return result;
      }

      console.log(`Expo push attempt ${attempt}/${MAX_ATTEMPTS} failed (HTTP ${res.status}):`, JSON.stringify(result));
    } catch (e) {
      console.log(`Expo push attempt ${attempt}/${MAX_ATTEMPTS} threw:`, e?.message ?? e);
    }

    if (attempt < MAX_ATTEMPTS) {
      await new Promise(r => setTimeout(r, attempt * 500)); // 500ms, then 1000ms
    }
  }

  console.log("Expo push failed after all retries, giving up:", JSON.stringify(lastResult));
  return lastResult;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret",
      },
    });
  }

  // SECURITY FIX: reject anything that doesn't carry our shared secret —
  // see the const declaration above for the full explanation.
  if (!PUSH_WEBHOOK_SECRET || req.headers.get("x-webhook-secret") !== PUSH_WEBHOOK_SECRET) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  try {
    const payload = await req.json();
    const { type, table, record, old_record } = payload;

    // ── New chat message → notify the OTHER party (not the sender) ─────
    if (table === "messages" && type === "INSERT") {
      if (!record?.id || !record?.booking_id || !record?.sender_id) {
        return new Response(JSON.stringify({ skipped: true, reason: "Incomplete message record" }), { status: 200 });
      }

      const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

      const { data: booking } = await sb
        .from("bookings")
        .select("customer_id, worker_id")
        .eq("id", record.booking_id)
        .single();

      if (!booking) {
        return new Response(JSON.stringify({ skipped: true, reason: "Booking not found" }), { status: 200 });
      }

      const recipientId = record.sender_id === booking.worker_id ? booking.customer_id : booking.worker_id;
      if (!recipientId) {
        return new Response(JSON.stringify({ skipped: true, reason: "No recipient" }), { status: 200 });
      }

      const { data: senderProfile } = await sb.from("profiles").select("name").eq("id", record.sender_id).single();
      const { data: recipientProfile } = await sb.from("profiles").select("push_token").eq("id", recipientId).single();

      const senderName = senderProfile?.name ?? "User";
      const recipientToken = recipientProfile?.push_token ?? null;

      if (recipientToken) {
        // UX FIX: this used to hide the message text ("X ne message bheja")
        // for lock-screen privacy — but toor wants the actual message shown
        // in the notification, same as WhatsApp, so the recipient can read
        // it without opening the app. Voice messages have no text to show,
        // so they keep a descriptive label. Expo push payloads have no hard
        // length limit, but a long message would overflow the notification
        // UI on both platforms, so it's clipped at a WhatsApp-preview-like
        // length with an ellipsis.
        const MAX_PREVIEW_LEN = 120;
        const messageText: string = typeof record.text === "string" ? record.text : "";
        const preview = messageText.length > MAX_PREVIEW_LEN
          ? messageText.slice(0, MAX_PREVIEW_LEN).trimEnd() + "…"
          : messageText;
        const body = record.message_type === "voice"
          ? `🎤 Voice message`
          : (preview || "Naya message");

        await sendExpoPush(
          recipientToken,
          senderName,
          body,
          { booking_id: record.booking_id, screen: "Chat" }
        );
      }
      return new Response(JSON.stringify({ sent: !!recipientToken }), { status: 200 });
    }

    // ── Scheduled booking reminder — fired by the pg_cron backstop, not a
    //    direct table trigger (see send_scheduled_booking_reminders()) ────
    if (type === "scheduled_reminder") {
      if (!record?.id || !record?.worker_id) {
        return new Response(JSON.stringify({ skipped: true, reason: "Incomplete booking record" }), { status: 200 });
      }
      const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
      const { data: workerProfile } = await sb.from("profiles").select("push_token").eq("id", record.worker_id).single();
      const workerToken = workerProfile?.push_token ?? null;
      if (workerToken) {
        await sendExpoPush(
          workerToken,
          "⏰ Scheduled Kaam Kareeb Hai",
          `${record.service_type ?? "Kaam"} ka waqt ho raha hai — tayyar ho jayein`,
          { booking_id: record.id, screen: "Requests" }
        );
      }
      return new Response(JSON.stringify({ sent: !!workerToken }), { status: 200 });
    }

    // record = the booking row (new values)
    // ── WORKER MATCHING REDESIGN: a new batch of job offers was just
    //    broadcast (accept_booking_offer/reject_booking_offer don't fire
    //    this — only the batch-progression cron inserting fresh
    //    booking_offers rows does). Notifies every worker in the batch,
    //    not a single worker_id, since there is no single "the" worker
    //    at this point — that's the whole point of the redesign.
    if (type === "booking_offer") {
      const bookingId: string | undefined = record?.booking_id;
      const workerIds: string[] = Array.isArray(record?.worker_ids) ? record.worker_ids : [];
      if (!bookingId || workerIds.length === 0) {
        return new Response(JSON.stringify({ skipped: true, reason: "Incomplete offer batch" }), { status: 200 });
      }

      const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
      const { data: booking } = await sb.from("bookings").select("service_type").eq("id", bookingId).single();
      const { data: workers } = await sb.from("profiles").select("id, push_token").in("id", workerIds);

      let sentCount = 0;
      for (const w of workers ?? []) {
        if (w.push_token) {
          await sendExpoPush(
            w.push_token,
            "🔔 Naya Kaam Offer",
            `${booking?.service_type ?? "Kaam"} ka naya request — jaldi accept karein`,
            { booking_id: bookingId, screen: "Requests" }
          );
          sentCount++;
        }
      }
      return new Response(JSON.stringify({ sent: sentCount, of: workerIds.length }), { status: 200 });
    }

    // NOTE: the "worker accepted but didn't move" reminder (30 min) and
    // auto-reset-to-pending (60 min) notification types used to be handled
    // here. That whole feature (cron job + status auto-reset) was removed
    // per product decision — see migration
    // 20260801120000_remove_worker_movement_auto_reset.sql. If a worker
    // never moves, the customer cancels manually and can file a dispute;
    // nothing pushes those notification types anymore, so the handlers for
    // "movement_reminder" / "worker_removed_no_movement" were deleted along
    // with them rather than left as unreachable dead code.

    if (!record?.id) {
      return new Response(JSON.stringify({ skipped: true, reason: "No booking record" }), { status: 200 });
    }

    const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

    // ── Helper: fetch push token for a user ──────────────────────────
    async function getToken(userId: string): Promise<string | null> {
      const { data } = await sb
        .from("profiles")
        .select("push_token, name")
        .eq("id", userId)
        .single();
      return data?.push_token ?? null;
    }

    async function getName(userId: string): Promise<string> {
      const { data } = await sb
        .from("profiles")
        .select("name")
        .eq("id", userId)
        .single();
      return data?.name ?? "User";
    }

    // ── INSERT: New booking created → notify worker ───────────────────
    if (type === "INSERT") {
      const workerToken = await getToken(record.worker_id);
      const customerName = await getName(record.customer_id);
      if (workerToken) {
        await sendExpoPush(
          workerToken,
          "🔔 Naya Kaam Aaya!",
          // SECURITY FIX (verified-bugs pass): previously included
          // record.address here — push previews show on a locked phone,
          // so this unnecessarily exposed a customer's home address to
          // anyone glancing at the worker's lock screen. Address is still
          // fully visible inside the app after unlocking (job request
          // card) — this only removes it from the notification preview.
          `${customerName} ne request bheji hai`,
          { booking_id: record.id, screen: "Requests" }
        );
      }
      return new Response(JSON.stringify({ sent: !!workerToken }), { status: 200 });
    }

    // ── UPDATE: Status changed ────────────────────────────────────────
    if (type === "UPDATE") {
      const newStatus = record.status;
      const oldStatus = old_record?.status;

      // Only act when status actually changed
      if (newStatus === oldStatus) {
        return new Response(JSON.stringify({ skipped: true, reason: "Status unchanged" }), { status: 200 });
      }

      const label = STATUS_LABELS[newStatus];
      if (!label) {
        return new Response(JSON.stringify({ skipped: true, reason: `No label for status: ${newStatus}` }), { status: 200 });
      }

      // Customer notifications: status changed to any meaningful state
      const customerStatuses = ["accepted", "on_the_way", "arrived", "in_progress", "completed", "cancelled", "unmatched"];
      if (customerStatuses.includes(newStatus) && record.customer_id) {
        const customerToken = await getToken(record.customer_id);
        // "unmatched" has no worker yet, and a "cancelled" pending booking
        // may also have no worker assigned — don't try to look up a worker
        // name for the notification body in either case (BUG FIX:
        // previously this always called getName(record.worker_id), which
        // ran a wasted/invalid lookup and fell back to a generic "User"
        // label when worker_id was null).
        const workerName = (newStatus === "unmatched" || !record.worker_id)
          ? null
          : await getName(record.worker_id);
        if (customerToken) {
          await sendExpoPush(
            customerToken,
            "📋 Booking Update",
            workerName ? `${workerName}: ${label}` : label,
            { booking_id: record.id, screen: "Bookings" }
          );
        }
      }

      // Worker notification: booking cancelled — but only notify if worker didn't cancel themselves.
      // BUG FIX: DeclineReasonModal actually writes "[DECLINE: <reason>]" (bracketed,
      // not a bare "DECLINE:" prefix), and appends it after any existing description
      // text with a "\n" separator when one exists — so it's never at index 0 of the
      // string. `.startsWith("DECLINE:")` therefore matched almost nothing, and
      // workers were getting a "Customer ne cancel ki" push for their own decline.
      // Checking for the bracketed marker anywhere in the string is what actually
      // matches what DeclineReasonModal.js writes.
      if (newStatus === "cancelled" && record.worker_id) {
        const description: string = record.description ?? "";
        const isWorkerDecline = description.includes("[DECLINE:");

        // Worker declined their own booking — they already know, skip notification
        if (!isWorkerDecline) {
          const workerToken = await getToken(record.worker_id);
          if (workerToken) {
            // Detect system auto-expiry: no description + previous status was pending
            const isAutoExpiry = !description.trim() && old_record?.status === "pending";
            const customerName = await getName(record.customer_id);
            await sendExpoPush(
              workerToken,
              isAutoExpiry ? "⏱ Request Expire Ho Gayi" : "❌ Booking Cancel",
              isAutoExpiry
                ? "Request ka waqt khatam ho gaya — koi response nahi tha"
                : `${customerName} ne booking cancel kar di`,
              { booking_id: record.id, screen: "Requests" }
            );
          }
        }
      }

      return new Response(JSON.stringify({ ok: true, newStatus }), { status: 200 });
    }

    return new Response(JSON.stringify({ skipped: true, reason: `Unhandled type: ${type}` }), { status: 200 });

  } catch (e) {
    console.error("Edge function error:", e);
    return new Response(
      JSON.stringify({ error: e?.message ?? "Unknown error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});

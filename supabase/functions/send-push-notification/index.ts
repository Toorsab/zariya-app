// Supabase Edge Function: send-push-notification
//
// Called by a Postgres trigger (see migration below) on:
//   - bookings INSERT  → notify the assigned worker
//   - bookings UPDATE  → notify worker (on cancellation) OR customer (on status change)
//
// Expected request body (sent by the trigger via pg_net / http extension):
//   {
//     "type":       "INSERT" | "UPDATE",
//     "table":      "bookings",
//     "record":     { ...new booking row },
//     "old_record": { ...previous row }   (only on UPDATE)
//   }
//
// Deploy: npx supabase functions deploy send-push-notification

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

const SUPABASE_URL       = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Status labels shown in push notification body (Urdu/Roman Urdu)
const STATUS_LABELS: Record<string, string> = {
  accepted:    "✅ Worker ne kaam accept kar liya",
  on_the_way:  "🚗 Worker aa raha hai",
  arrived:     "📍 Worker pahunch gaya",
  in_progress: "🔧 Kaam shuru ho gaya",
  completed:   "🎉 Kaam mukammal! Rating dein",
  cancelled:   "❌ Booking cancel ho gayi",
};

async function sendExpoPush(token: string, title: string, body: string, data?: Record<string, string>) {
  if (!token?.startsWith("ExponentPushToken")) {
    console.log("Skipping invalid push token:", token?.slice(0, 20));
    return;
  }

  const res = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "Accept": "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to:       token,
      title,
      body,
      sound:    "default",
      priority: "high",
      data:     data ?? {},
      channelId: "default",
    }),
  });

  const result = await res.json();
  console.log("Expo push result:", JSON.stringify(result));
  return result;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  try {
    const payload = await req.json();
    const { type, record, old_record } = payload;

    // record = the booking row (new values)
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
          `${customerName} ne request bheji — ${record.address ?? ""}`,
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
      const customerStatuses = ["accepted", "on_the_way", "arrived", "in_progress", "completed", "cancelled"];
      if (customerStatuses.includes(newStatus) && record.customer_id) {
        const customerToken = await getToken(record.customer_id);
        const workerName = await getName(record.worker_id);
        if (customerToken) {
          await sendExpoPush(
            customerToken,
            "📋 Booking Update",
            `${workerName}: ${label}`,
            { booking_id: record.id, screen: "Bookings" }
          );
        }
      }

      // Worker notification: booking cancelled — but only notify if worker didn't cancel themselves.
      // DeclineReasonModal writes 'DECLINE: ' prefix to description — use that to detect worker-initiated cancels.
      if (newStatus === "cancelled" && record.worker_id) {
        const description: string = record.description ?? "";
        const isWorkerDecline = description.startsWith("DECLINE:");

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

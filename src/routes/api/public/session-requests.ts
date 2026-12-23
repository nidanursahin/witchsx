import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const SessionRequest = z.object({
  id: z.uuid(),
  topic: z.string(),
  note: z.string().nullable(),
  preferredTime: z.string().nullable(),
  status: z.string(),
  // What the owner wrote back: the agreed time, the fee, how to join.
  ownerReply: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});

const toRequest = (row: { id: string; kind: string; note: string | null; preferred_time: string | null; status: string; owner_reply: string | null; created_at: string }) => ({
  id: row.id,
  topic: row.kind,
  note: row.note,
  preferredTime: row.preferred_time,
  status: row.status,
  ownerReply: row.owner_reply,
  createdAt: new Date(row.created_at).toISOString(),
});

export const Route = createFileRoute("/api/public/session-requests")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listSessionRequests",
        output: z.object({ requests: z.array(SessionRequest) }),
        handler: async ({ supabase, userId }) => {
          const { data, error } = await supabase
            .from("session_requests")
            .select("id, kind, note, preferred_time, status, owner_reply, created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(30);
          if (error) throw error;
          return { requests: data.map(toRequest) };
        },
      }),
      apiPost({
        name: "createSessionRequest",
        input: z.object({
          topic: z.string().trim().min(1).max(60),
          note: z.string().trim().max(1000).optional(),
          preferredTime: z.string().trim().min(1).max(120),
        }),
        output: SessionRequest,
        handler: async ({ input, supabase, request }) => {
          const { data, error } = await supabase
            .from("session_requests")
            .insert({ kind: input.topic, note: input.note ?? null, preferred_time: input.preferredTime })
            .select("id, kind, note, preferred_time, status, owner_reply, created_at")
            .single();
          if (error) throw error;

          // Resolve the signed-in requester's email so the owner can reply directly
          // from their email client instead of opening the app's management screen.
          let requesterEmail: string | undefined;
          const authHeader = request.headers.get("Authorization");
          const supabaseUrl = process.env["SUPABASE_URL"];
          const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
          if (authHeader && supabaseUrl && publishableKey) {
            try {
              const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
                headers: { apikey: publishableKey, Authorization: authHeader },
              });
              if (userResponse.ok) {
                const user = (await userResponse.json()) as { email?: unknown };
                if (typeof user.email === "string" && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(user.email)) {
                  requesterEmail = user.email;
                }
              }
            } catch (emailLookupError) {
              console.error("[session-requests] Could not resolve requester email:", emailLookupError);
            }
          }

          // Notify the app owner after the request is safely stored.
          const resendApiKey = process.env["RESEND_API_KEY"];
          if (resendApiKey) {
            const message = [
              "WITCH uygulamasına yeni bir özel seans talebi geldi.",
              "",
              `Konu: ${data.kind}`,
              `Tercih edilen zaman: ${data.preferred_time ?? "Belirtilmedi"}`,
              `Not: ${data.note ?? "Yok"}`,
              `Talep numarası: ${data.id}`,
            ].join("\\\\n");

            try {
              const emailResponse = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${resendApiKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  from: "WITCH <onboarding@resend.dev>",
                  to: ["snidanur02@gmail.com"],
                  ...(requesterEmail ? { reply_to: requesterEmail } : {}),
                  subject: "WITCH - Yeni özel seans talebi",
                  text: message,
                }),
              });
              if (!emailResponse.ok) {
                console.error("[session-requests] Resend notification failed:", emailResponse.status, await emailResponse.text());
              }
            } catch (emailError) {
              console.error("[session-requests] Could not send Resend notification:", emailError);
            }
          } else {
            console.error("[session-requests] RESEND_API_KEY is not configured.");
          }

          return toRequest(data);
        },
      }),
    ),
  },
});

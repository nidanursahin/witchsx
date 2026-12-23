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
        handler: async ({ input, supabase }) => {
          const { data, error } = await supabase
            .from("session_requests")
            .insert({ kind: input.topic, note: input.note ?? null, preferred_time: input.preferredTime })
            .select("id, kind, note, preferred_time, status, owner_reply, created_at")
            .single();
          if (error) throw error;
          return toRequest(data);
        },
      }),
    ),
  },
});

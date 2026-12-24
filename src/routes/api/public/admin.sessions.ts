import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { memberNames, requireAdmin } from "@/lib/admin.server";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";

const AdminSession = z.object({
  id: z.uuid(),
  memberName: z.string(),
  topic: z.string(),
  note: z.string().nullable(),
  preferredTime: z.string().nullable(),
  status: z.string(),
  ownerReply: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});

const COLUMNS = "id, user_id, kind, note, preferred_time, status, owner_reply, created_at";

export const Route = createFileRoute("/api/public/admin/sessions")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "adminListSessions",
        output: z.object({ sessions: z.array(AdminSession) }),
        handler: async ({ supabase, userId }) => {
          await requireAdmin(supabase, userId);
          const { data, error } = await supabase
            .from("session_requests")
            .select(COLUMNS)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(100);
          if (error) throw error;
          const names = await memberNames(supabase, data.map((row) => row.user_id));
          return {
            sessions: data.map((row) => ({
              id: row.id,
              memberName: names.get(row.user_id) ?? "İsimsiz üye",
              topic: row.kind,
              note: row.note,
              preferredTime: row.preferred_time,
              status: row.status,
              ownerReply: row.owner_reply,
              createdAt: new Date(row.created_at).toISOString(),
            })),
          };
        },
      }),
      apiPost({
        name: "adminAnswerSession",
        input: z.object({
          id: z.uuid(),
          status: z.enum(["bekliyor", "onaylandi", "tamamlandi", "iptal"]),
          reply: z.string().trim().max(1000).optional(),
        }),
        output: z.object({ id: z.uuid(), status: z.string(), ownerReply: z.string().nullable() }),
        handler: async ({ input, supabase, userId }) => {
          await requireAdmin(supabase, userId);
          const { data: previous, error: previousError } = await supabase
            .from("session_requests")
            .select("id, user_id, status, kind, preferred_time")
            .eq("id", input.id)
            .maybeSingle();
          if (previousError) throw previousError;
          if (!previous) throw apiError(404, "Seans talebi bulunamadı.");

          const { data, error } = await supabase
            .from("session_requests")
            .update({ status: input.status, ...(input.reply !== undefined ? { owner_reply: input.reply || null } : {}) })
            .eq("id", input.id)
            .select("id, status, owner_reply")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Seans talebi bulunamadı.");

          // The database trigger creates the in-app notification. Preserve email as a second channel.
          if (previous.status !== data.status && (data.status === "onaylandi" || data.status === "iptal")) {
            const resendApiKey = process.env["RESEND_API_KEY"];
            if (resendApiKey) {
              try {
                const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
                const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(previous.user_id);
                if (authError) throw authError;
                const email = authUser.user?.email;
                if (email) {
                  const approved = data.status === "onaylandi";
                  const message = [
                    approved ? "Seans talebiniz onaylandı." : "Seans talebiniz sonuçlandırıldı.",
                    "",
                    `Seans: ${previous.kind}`,
                    `Tercih ettiğiniz zaman: ${previous.preferred_time ?? "Belirtilmedi"}`,
                    `Yönetici notu: ${data.owner_reply ?? "Yok"}`,
                    "",
                    "Ayrıntıları WITCH uygulamasındaki seans taleplerim bölümünden görebilirsiniz.",
                  ].join("\\n");
                  const emailResponse = await fetch("https://api.resend.com/emails", {
                    method: "POST",
                    headers: {
                      Authorization: `Bearer ${resendApiKey}`,
                      "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                      from: "WITCH <onboarding@resend.dev>",
                      to: [email],
                      subject: approved ? "WITCH - Seans talebiniz onaylandı" : "WITCH - Seans talebiniz hakkında",
                      text: message,
                    }),
                  });
                  if (!emailResponse.ok) {
                    console.error("[admin-sessions] Customer email failed:", emailResponse.status, await emailResponse.text());
                  }
                }
              } catch (emailError) {
                console.error("[admin-sessions] Could not notify customer by email:", emailError);
              }
            }
          }

          return { id: data.id, status: data.status, ownerReply: data.owner_reply };
        },
      }),
    ),
  },
});

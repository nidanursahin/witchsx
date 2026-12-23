import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Reading, toReading } from "@/lib/api-schemas/reading";
import { generateReadingFollowup, loadProfile } from "@/lib/witch.server";

const Followup = z.object({
  id: z.uuid(),
  question: z.string(),
  answer: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});

export const Route = createFileRoute("/api/public/readings/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getReading",
        input: z.object({ id: z.uuid() }),
        output: Reading,
        handler: async ({ input, supabase, userId }) => {
          const { data, error } = await supabase
            .from("readings")
            .select("id, kind, question, content, tier, created_at")
            .eq("id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (error) throw error;
          if (!data) throw apiError(404, "Yorum bulunamadı.");

          const { data: rows, error: followupError } = await supabase
            .from("reading_followups")
            .select("id, question, answer, created_at")
            .eq("reading_id", input.id)
            .eq("user_id", userId)
            .order("created_at", { ascending: true });
          if (followupError) throw followupError;
          const followups = (rows ?? []).map((row) => ({
            id: row.id,
            question: row.question,
            answer: row.answer,
            createdAt: new Date(row.created_at).toISOString(),
          }));
          return { ...toReading(data), followups, followupsRemaining: Math.max(0, 3 - followups.length) };
        },
      }),
      apiPost({
        name: "askReadingFollowup",
        input: z.object({ id: z.uuid(), question: z.string().trim().min(1).max(1200) }),
        output: z.object({ id: z.uuid(), question: z.string(), answer: z.string(), createdAt: z.iso.datetime({ offset: true }), remaining: z.number().int().min(0).max(2) }),
        handler: async ({ input, supabase, userId }) => {
          const { data: reading, error: readingError } = await supabase
            .from("readings")
            .select("id, kind, question, content, tier")
            .eq("id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (readingError) throw readingError;
          if (!reading) throw apiError(404, "Yorum bulunamadı.");
          if (reading.tier !== "pro") throw apiError(403, "Ek sorular PRO yorumlarda kullanılabilir.");

          const { data: reservation, error: reservationError } = await supabase.rpc("create_reading_followup", {
            p_reading_id: input.id,
            p_question: input.question,
          });
          if (reservationError) throw reservationError;
          const reserved = reservation as { id: string | null; used: number; remaining: number };
          if (!reserved.id) throw apiError(403, "Bu yorum için 3 ek soru hakkınızı kullandınız.");

          try {
            const profile = await loadProfile(supabase, userId);
            const answer = await generateReadingFollowup(profile, reading.kind, reading.question, reading.content, input.question);
            const { data: saved, error: saveError } = await supabaseAdmin
              .from("reading_followups")
              .update({ answer })
              .eq("id", reserved.id)
              .eq("user_id", userId)
              .select("id, question, answer, created_at")
              .single();
            if (saveError) throw saveError;
            return {
              id: saved.id,
              question: saved.question,
              answer: saved.answer ?? answer,
              createdAt: new Date(saved.created_at).toISOString(),
              remaining: reserved.remaining,
            };
          } catch (error) {
            await supabaseAdmin.from("reading_followups").delete().eq("id", reserved.id).eq("user_id", userId);
            throw error;
          }
        },
      }),
    ),
  },
});

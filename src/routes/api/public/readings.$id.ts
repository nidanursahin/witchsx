import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Reading, toReading } from "@/lib/api-schemas/reading";
import { generateReadingFollowup, loadPlans, loadProfile } from "@/lib/witch.server";

const hasActivePlanFor = (kind: string, plans: { fal: boolean; harita: boolean }) =>
  kind === "dert" ? plans.fal || plans.harita : ["tarot", "kahve", "katina", "iskambil", "ruya"].includes(kind) ? plans.fal : plans.harita;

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
          const { plans } = await loadPlans(supabase, userId);
          return {
            ...toReading(data),
            followups,
            followupsRemaining: Math.max(0, 3 - followups.length),
            canFollowup: data.tier === "pro" && hasActivePlanFor(data.kind, plans),
          };
        },
      }),
      apiPost({
        name: "askReadingFollowup",
        input: z.object({ id: z.uuid(), question: z.string().trim().min(1).max(1200) }),
        output: z.object({ id: z.uuid(), question: z.string(), answer: z.string(), createdAt: z.iso.datetime({ offset: true }), remaining: z.number().int().min(0).max(2) }),
        handler: async ({ input, supabase, userId, request }) => {
          const { data: reading, error: readingError } = await supabase
            .from("readings")
            .select("id, kind, question, content, tier")
            .eq("id", input.id)
            .eq("user_id", userId)
            .maybeSingle();
          if (readingError) throw readingError;
          if (!reading) throw apiError(404, "Yorum bulunamadı.");
          const { plans } = await loadPlans(supabase, userId);
          if (reading.tier !== "pro" || !hasActivePlanFor(reading.kind, plans)) {
            throw apiError(403, "Ek sorular için aktif PRO üyeliğiniz olmalı.");
          }

          const { data: reserved, error: reservationError } = await supabase
            .from("reading_followups")
            .insert({ reading_id: input.id, user_id: userId, question: input.question })
            .select("id")
            .single();
          if (reservationError) {
            if (reservationError.message.includes("FOLLOWUP_LIMIT_REACHED")) {
              throw apiError(403, "Bu yorum için 3 ek soru hakkınızı kullandınız.");
            }
            throw reservationError;
          }

          try {
            const profile = await loadProfile(supabase, userId);
            const answer = await generateReadingFollowup(profile, reading.kind, reading.question, reading.content, input.question, request);
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data: saved, error: saveError } = await supabaseAdmin
              .from("reading_followups")
              .update({ answer })
              .eq("id", reserved.id)
              .eq("user_id", userId)
              .select("id, question, answer, created_at")
              .single();
            if (saveError) throw saveError;
            const { count: followupCount, error: countError } = await supabase
              .from("reading_followups")
              .select("id", { count: "exact", head: true })
              .eq("reading_id", input.id)
              .eq("user_id", userId);
            if (countError) throw countError;
            return {
              id: saved.id,
              question: saved.question,
              answer: saved.answer ?? answer,
              createdAt: new Date(saved.created_at).toISOString(),
              remaining: Math.max(0, 3 - (followupCount ?? 3)),
            };
          } catch (error) {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            await supabaseAdmin.from("reading_followups").delete().eq("id", reserved.id).eq("user_id", userId);
            throw error;
          }
        },
      }),
    ),
  },
});

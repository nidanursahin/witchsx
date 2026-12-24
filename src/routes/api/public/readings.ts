import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Reading, toReading } from "@/lib/api-schemas/reading";
import { accessFor, FREE_LIMITS, PRO_LIMITS, KINDS, usagePeriodStart } from "@/lib/entitlements";
import { countReadings, countReadingsSince, generateReading, loadPlans, loadProfile } from "@/lib/witch.server";

const NEEDS_CARDS = ["tarot", "katina", "iskambil"];
const NEEDS_TEXT = ["tarot", "katina", "ruya", "dert"];

export const Route = createFileRoute("/api/public/readings")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listReadings",
        output: z.object({
          readings: z.array(z.object({ id: z.uuid(), kind: z.string(), preview: z.string(), createdAt: z.iso.datetime({ offset: true }) })),
        }),
        handler: async ({ supabase, userId }) => {
          const { data, error } = await supabase
            .from("readings")
            .select("id, kind, question, content, created_at")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(60);
          if (error) throw error;
          return {
            readings: data.map((row) => ({
              id: row.id,
              kind: row.kind,
              preview: (row.question ?? row.content).replace(/\s+/g, " ").slice(0, 120),
              createdAt: new Date(row.created_at).toISOString(),
            })),
          };
        },
      }),
      apiPost({
        name: "createReading",
        input: z.object({
          kind: z.enum(KINDS),
          question: z.string().trim().max(3000).optional(),
          cards: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
          // A JPEG or PNG data URL of the coffee cup.
          photo: z
            .string()
            .max(7_000_000)
            .regex(/^data:image\/(jpeg|png|webp);base64,/)
            .optional(),
          partner: z.object({ name: z.string().trim().min(1).max(80), birthDate: z.iso.date() }).optional(),
        }),
        output: Reading,
        handler: async ({ input, supabase, userId, request }) => {
          const { kind } = input;
          const [profile, { plans }] = await Promise.all([loadProfile(supabase, userId), loadPlans(supabase, userId)]);
          if (!profile.details_confirmed_at) throw apiError(409, "Önce bilgilerinizi teyit edin.");
          const isPro = plans.fal || (kind === "dert" && plans.harita);
          const used = FREE_LIMITS[kind] !== undefined && !plans.fal
            ? await countReadings(supabase, userId, kind, "free")
            : 0;
          const proUsed = isPro && PRO_LIMITS[kind] !== undefined
            ? await countReadingsSince(supabase, userId, kind, usagePeriodStart(kind), "pro")
            : 0;
          const access = accessFor(kind, plans, used, proUsed);
          if (!access.allowed) throw apiError(403, "Bu yorum PRO üyelere açıktır.");

          if (NEEDS_CARDS.includes(kind) && !input.cards?.length) throw apiError(400, "Kart seçilmedi.");
          if (NEEDS_TEXT.includes(kind) && !input.question) throw apiError(400, "Lütfen yazın.");
          if (kind === "kahve" && !input.photo) throw apiError(400, "Fincan fotoğrafı gerekli.");

          const content = await generateReading(kind, access.tier, profile, input, request);
          const { data, error } = await supabase
            .from("readings")
            .insert({ kind, question: input.question ?? null, content, tier: access.tier })
            .select("id, kind, question, content, tier, created_at")
            .single();
          if (error) throw error;
          return toReading(data);
        },
      }),
    ),
  },
});

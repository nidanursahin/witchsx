import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { dailyHoroscopes, istanbulDay, loadProfile, signOf } from "@/lib/witch.server";

const Day = z.object({ summary: z.string(), advice: z.string() });

export const Route = createFileRoute("/api/public/horoscope")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDailyHoroscope",
        output: z.object({ sign: z.string(), today: Day, tomorrow: Day.nullable() }),
        handler: async ({ supabase, userId, request }) => {
          const sign = signOf(await loadProfile(supabase, userId));
          if (!sign) throw apiError(409, "Doğum tarihiniz eksik.");
          const today = istanbulDay();
          const tomorrow = istanbulDay(1);
          const days = await dailyHoroscopes(supabase, sign, [today, tomorrow], request);
          const now = days[today];
          if (!now) throw apiError(502, "Günlük yorum hazırlanamadı.");
          return { sign, today: now, tomorrow: days[tomorrow] ?? null };
        },
      }),
    ),
  },
});

import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { Reading, toReading } from "@/lib/api-schemas/reading";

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
          return toReading(data);
        },
      }),
    ),
  },
});

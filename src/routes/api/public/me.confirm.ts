import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isComplete, loadProfile } from "@/lib/witch.server";

export const Route = createFileRoute("/api/public/me/confirm")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "confirmDetails",
        output: z.object({ ok: z.boolean() }),
        handler: async ({ supabase, userId }) => {
          const profile = await loadProfile(supabase, userId);
          if (!isComplete(profile)) throw apiError(409, "Önce eksik bilgilerinizi tamamlayın.");
          if (profile.details_confirmed_at) return { ok: true };
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.from("profiles").update({ details_confirmed_at: new Date().toISOString() }).eq("id", userId);
          if (error) throw error;
          return { ok: true };
        },
      }),
    ),
  },
});

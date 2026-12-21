import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiGet, apiPost } from "@/lib/api-route";
import { PLAN_PRICES } from "@/lib/entitlements";

export const Route = createFileRoute("/api/public/payments")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPaymentDetails",
        output: z.object({
          accountHolder: z.string(),
          iban: z.string(),
          prices: z.object({ fal: z.number(), harita: z.number() }),
        }),
        handler: async ({ supabase }) => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data, error } = await supabaseAdmin
            .from("payment_settings")
            .select("account_holder, iban, active")
            .eq("id", 1)
            .maybeSingle();
          if (error) throw error;
          if (!data?.active) throw apiError(503, "Havale ödemesi şu anda aktif değil.");
          return {
            accountHolder: data.account_holder,
            iban: data.iban,
            prices: PLAN_PRICES,
          };
        },
      }),
      apiPost({
        name: "createPaymentRequest",
        input: z.object({
          plan: z.enum(["fal", "harita"]),
          receiptPath: z.string().min(3).max(300),
        }),
        output: z.object({ id: z.string(), status: z.literal("bekliyor") }),
        handler: async ({ input, supabase, userId }) => {
          if (!input.receiptPath.startsWith(`${userId}/`)) {
            throw apiError(400, "Dekont yalnızca kendi hesabınıza yüklenmelidir.");
          }
          const duplicate = await supabase
            .from("payment_requests")
            .select("id")
            .eq("user_id", userId)
            .eq("plan", input.plan)
            .eq("status", "bekliyor")
            .maybeSingle();
          if (duplicate.error) throw duplicate.error;
          if (duplicate.data) throw apiError(409, "Bu plan için bekleyen bir ödeme talebiniz zaten var.");
          const { data, error } = await supabase
            .from("payment_requests")
            .insert({
              user_id: userId,
              plan: input.plan,
              receipt_path: input.receiptPath,
              status: "bekliyor",
            })
            .select("id, status")
            .single();
          if (error) throw error;
          return { id: data.id, status: "bekliyor" };
        },
      }),
    ),
  },
});

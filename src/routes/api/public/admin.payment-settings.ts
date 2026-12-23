import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { requireAdmin } from "@/lib/admin.server";
import { apiGet, apiHandlers, apiPut } from "@/lib/api-route";

const Settings = z.object({ accountHolder: z.string(), iban: z.string(), active: z.boolean() });

export const Route = createFileRoute("/api/public/admin/payment-settings")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "adminGetPaymentSettings",
        // null until the owner enters the bank account for the first time.
        output: z.object({ settings: Settings.nullable() }),
        handler: async ({ supabase, userId }) => {
          await requireAdmin(supabase, userId);
          const { data, error } = await supabase.from("payment_settings").select("account_holder, iban, active").eq("id", 1).maybeSingle();
          if (error) throw error;
          return { settings: data ? { accountHolder: data.account_holder, iban: data.iban, active: data.active } : null };
        },
      }),
      apiPut({
        name: "adminSavePaymentSettings",
        input: z.object({
          accountHolder: z.string().trim().min(2).max(120),
          iban: z
            .string()
            .transform((value) => value.replace(/\s+/g, "").toUpperCase())
            .pipe(z.string().regex(/^TR\d{24}$/, "IBAN, TR ile başlayan 26 karakter olmalı.")),
          active: z.boolean(),
        }),
        output: Settings,
        handler: async ({ input, supabase, userId }) => {
          await requireAdmin(supabase, userId);
          const { data, error } = await supabase
            .from("payment_settings")
            .upsert({ id: 1, account_holder: input.accountHolder, iban: input.iban, active: input.active, updated_at: new Date().toISOString() })
            .select("account_holder, iban, active")
            .single();
          if (error) throw error;
          return { accountHolder: data.account_holder, iban: data.iban, active: data.active };
        },
      }),
    ),
  },
});

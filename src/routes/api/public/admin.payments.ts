import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { memberNames, requireAdmin } from "@/lib/admin.server";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { extendMembership, PLAN_NAMES, PLAN_PRICES } from "@/lib/entitlements";

const AdminPayment = z.object({
  id: z.uuid(),
  memberName: z.string(),
  planId: z.string(),
  planName: z.string(),
  priceTl: z.number(),
  status: z.string(),
  // A link to the receipt photo that works for an hour; null when it could not be made.
  receiptUrl: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});

const COLUMNS = "id, user_id, plan, receipt_path, status, created_at";

export const Route = createFileRoute("/api/public/admin/payments")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "adminListPayments",
        output: z.object({ payments: z.array(AdminPayment) }),
        handler: async ({ supabase, userId }) => {
          await requireAdmin(supabase, userId);
          const [waiting, decided] = await Promise.all([
            supabase.from("payment_requests").select(COLUMNS).eq("status", "bekliyor").order("created_at").order("id").limit(100),
            supabase.from("payment_requests").select(COLUMNS).neq("status", "bekliyor").order("updated_at", { ascending: false }).order("id").limit(20),
          ]);
          if (waiting.error) throw waiting.error;
          if (decided.error) throw decided.error;
          const rows = [...waiting.data, ...decided.data];
          const names = await memberNames(supabase, rows.map((row) => row.user_id));
          const links = new Map<string, string>();
          const paths = waiting.data.map((row) => row.receipt_path);
          if (paths.length > 0) {
            const signed = await supabase.storage.from("payment-receipts").createSignedUrls(paths, 3600);
            for (const item of signed.data ?? []) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
          }
          return {
            payments: rows.map((row) => {
              const plan = row.plan === "harita" ? "harita" : "fal";
              return {
                id: row.id,
                memberName: names.get(row.user_id) ?? "İsimsiz üye",
                planId: plan,
                planName: PLAN_NAMES[plan],
                priceTl: PLAN_PRICES[plan],
                status: row.status,
                receiptUrl: links.get(row.receipt_path) ?? null,
                createdAt: new Date(row.created_at).toISOString(),
              };
            }),
          };
        },
      }),
      apiPost({
        name: "adminDecidePayment",
        input: z.object({ id: z.uuid(), approve: z.boolean() }),
        output: z.object({ id: z.uuid(), status: z.string(), activeUntil: z.iso.datetime({ offset: true }).nullable() }),
        handler: async ({ input, supabase, userId }) => {
          await requireAdmin(supabase, userId);
          const status = input.approve ? "onaylandi" : "iptal";
          // Only a waiting request can be decided, so a second tap never extends a membership twice.
          const decided = await supabase
            .from("payment_requests")
            .update({ status, updated_at: new Date().toISOString() })
            .eq("id", input.id)
            .eq("status", "bekliyor")
            .select("user_id, plan")
            .maybeSingle();
          if (decided.error) throw decided.error;
          if (!decided.data) throw apiError(409, "Bu ödeme talebi daha önce sonuçlandırılmış.");
          if (!input.approve) return { id: input.id, status, activeUntil: null };

          const { user_id: member, plan } = decided.data;
          const current = await supabase.from("subscriptions").select("active_until").eq("user_id", member).eq("plan", plan).maybeSingle();
          const activeUntil = extendMembership(current.data?.active_until ?? null, new Date());
          const saved = current.error
            ? current
            : await supabase.from("subscriptions").upsert({ user_id: member, plan, active_until: activeUntil }, { onConflict: "user_id,plan" });
          if (saved.error) {
            // The membership did not start, so the request goes back to waiting.
            await supabase.from("payment_requests").update({ status: "bekliyor" }).eq("id", input.id);
            throw saved.error;
          }
          return { id: input.id, status, activeUntil };
        },
      }),
    ),
  },
});

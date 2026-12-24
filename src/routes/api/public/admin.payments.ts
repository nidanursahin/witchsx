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
        handler: async ({ input, supabase, userId, request }) => {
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
          if (!input.approve) {
            // A rejection does not trigger a bank refund; tell the member to contact support for the manual refund process.
            const authHeader = request.headers.get("Authorization");
            const supabaseUrl = process.env["SUPABASE_URL"];
            const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
            const resendApiKey = process.env["RESEND_API_KEY"];
            if (authHeader && supabaseUrl && publishableKey && resendApiKey) {
              try {
                const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
                  headers: { apikey: publishableKey, Authorization: authHeader },
                });
                // The admin's auth token identifies the administrator, not the member.
                // Resolve the member email with the service-role client instead.
                if (!userResponse.ok) {
                  console.error("[admin-payments] Could not validate admin session for rejection email:", userResponse.status);
                } else {
                  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
                  const memberUser = await supabaseAdmin.auth.admin.getUserById(decided.data.user_id);
                  if (memberUser.error) {
                    console.error("[admin-payments] Could not resolve member email:", memberUser.error);
                  } else {
                    const email = memberUser.data.user.email;
                    if (email) {
                      const planName = PLAN_NAMES[decided.data.plan === "harita" ? "harita" : "fal"];
                      const emailResponse = await fetch("https://api.resend.com/emails", {
                        method: "POST",
                        headers: {
                          Authorization: `Bearer ${resendApiKey}`,
                          "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                          from: "WITCH <onboarding@resend.dev>",
                          to: [email],
                          subject: "WITCH - Ödeme talebiniz reddedildi",
                          text: [
                            "Merhaba,",
                            "",
                            `${planName} üyeliği için gönderdiğiniz havale dekontu onaylanmadı ve üyeliğiniz başlatılmadı.`,
                            "",
                            "Önemli: Bu bildirim otomatik para iadesi yapıldığı anlamına gelmez. Havale tutarınızın iadesi için snidanur02@gmail.com adresinden destek ekibimizle iletişime geçin.",
                            "",
                            "WITCH",
                          ].join("\\n"),
                        }),
                      });
                      if (!emailResponse.ok) {
                        console.error("[admin-payments] Rejection email failed:", emailResponse.status, await emailResponse.text());
                      }
                    }
                  }
                }
              } catch (emailError) {
                // The payment decision is already saved; an email failure must not undo it.
                console.error("[admin-payments] Could not send rejection email:", emailError);
              }
            } else {
              console.error("[admin-payments] Rejection email skipped: missing auth or Resend configuration.");
            }
            return { id: input.id, status, activeUntil: null };
          }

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

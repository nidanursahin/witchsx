import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPut } from "@/lib/api-route";
import { accessFor, CHART_KINDS, FREE_LIMITS, PRO_LIMITS, KINDS, PLAN_NAMES, PLAN_PRICES, usagePeriodStart, type Kind } from "@/lib/entitlements";
import { countReadings, countReadingsSince, isComplete, loadPlans, loadProfile, signOf } from "@/lib/witch.server";

const Me = z.object({
  profile: z.object({
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
    birthPlace: z.string().nullable(),
    // YYYY-MM-DD
    birthDate: z.string().nullable(),
    // HH:MM, null when the member does not know it.
    birthTime: z.string().nullable(),
    complete: z.boolean(),
    // Once confirmed the birth details are locked: readings are for this person only.
    confirmed: z.boolean(),
  }),
  sign: z.string().nullable(),
  // The owner's account: sees the management screen.
  isAdmin: z.boolean(),
  plans: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      priceTl: z.number(),
      active: z.boolean(),
      activeUntil: z.iso.datetime({ offset: true }).nullable(),
      // A bank transfer for this plan is waiting for the owner's approval.
      pending: z.boolean(),
    }),
  ),
  services: z.array(
    z.object({ kind: z.string(), chart: z.boolean(), locked: z.boolean(), tier: z.enum(["free", "pro"]), freeLeft: z.number().nullable(), planId: z.string(), planName: z.string() }),
  ),
});

export const Route = createFileRoute("/api/public/me")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMe",
        output: Me,
        handler: async ({ supabase, userId }) => {
          const [profile, { plans, until }, admin, waiting] = await Promise.all([
            loadProfile(supabase, userId),
            loadPlans(supabase, userId),
            supabase.rpc("claim_admin"),
            supabase.from("payment_requests").select("plan").eq("user_id", userId).eq("status", "bekliyor"),
          ]);
          if (admin.error) throw admin.error;
          if (waiting.error) throw waiting.error;
          const pending = new Set(waiting.data.map((row) => row.plan));
          const counted = Object.keys(FREE_LIMITS) as Kind[];
          const proCounted = Object.keys(PRO_LIMITS) as Kind[];
          const [freeCounts, proCounts] = await Promise.all([
            Promise.all(counted.map((kind) => (plans.fal ? 0 : countReadings(supabase, userId, kind, "free")))),
            Promise.all(proCounted.map((kind) =>
              (plans.fal || (kind === "dert" && plans.harita))
                ? countReadingsSince(supabase, userId, kind, usagePeriodStart(kind), "pro")
                : 0
            )),
          ]);
          const used = Object.fromEntries(counted.map((kind, i) => [kind, freeCounts[i] ?? 0])) as Partial<Record<Kind, number>>;
          const proUsed = Object.fromEntries(proCounted.map((kind, i) => [kind, proCounts[i] ?? 0])) as Partial<Record<Kind, number>>;
          return {
            profile: {
              firstName: profile.first_name,
              lastName: profile.last_name,
              birthPlace: profile.birth_place,
              birthDate: profile.birth_date,
              birthTime: profile.birth_time ? profile.birth_time.slice(0, 5) : null,
              complete: isComplete(profile),
              confirmed: profile.details_confirmed_at !== null,
            },
            sign: signOf(profile),
            isAdmin: admin.data === true,
            plans: (["fal", "harita"] as const).map((id) => ({
              id,
              name: PLAN_NAMES[id],
              priceTl: PLAN_PRICES[id],
              active: plans[id],
              activeUntil: until[id] ? new Date(until[id]).toISOString() : null,
              pending: pending.has(id),
            })),
            services: KINDS.map((kind) => {
              const access = accessFor(kind, plans, used[kind] ?? 0, proUsed[kind] ?? 0);
              return {
                kind,
                chart: (CHART_KINDS as readonly string[]).includes(kind),
                locked: !access.allowed,
                tier: access.tier,
                freeLeft: access.freeLeft,
                planId: access.plan,
                planName: PLAN_NAMES[access.plan],
              };
            }),
          };
        },
      }),
      apiPut({
        name: "updateProfile",
        input: z.object({
          firstName: z.string().trim().min(1).max(80),
          lastName: z.string().trim().min(1).max(80),
          birthPlace: z.string().trim().min(2).max(120),
          birthDate: z.iso.date(),
          birthTime: z
            .string()
            .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
            .nullable(),
        }),
        output: z.object({ ok: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const profile = await loadProfile(supabase, userId);
          if (profile.details_confirmed_at) throw apiError(409, "Teyit edilen bilgiler değiştirilemez.");
          if (new Date(input.birthDate).getTime() > Date.now()) throw apiError(400, "Doğum tarihi gelecekte olamaz.");
          // Profile writes go through the server so confirmed birth details stay locked.
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin
            .from("profiles")
            .update({
              first_name: input.firstName,
              last_name: input.lastName,
              birth_place: input.birthPlace,
              birth_date: input.birthDate,
              birth_time: input.birthTime,
              birth_lat: null,
              birth_lon: null,
              birth_tz: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", userId);
          if (error) throw error;
          return { ok: true };
        },
      }),
      apiDelete({
        name: "deleteAccount",
        output: z.object({ ok: z.boolean() }),
        handler: async ({ userId }) => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const receipts = await supabaseAdmin.storage.from("payment-receipts").list(userId);
          if (!receipts.error && receipts.data.length > 0) {
            await supabaseAdmin.storage
              .from("payment-receipts")
              .remove(receipts.data.map((item) => `${userId}/${item.name}`));
          }
          for (const table of ["readings", "session_requests", "subscriptions", "payment_requests"] as const) {
            const { error } = await supabaseAdmin.from(table).delete().eq("user_id", userId);
            if (error) throw error;
          }
          const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
          if (error) throw error;
          return { ok: true };
        },
      }),
    ),
  },
});

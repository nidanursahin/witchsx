// Who may open which reading. Pure, so the phone API and the tests share one source of truth.

export const FAL_KINDS = ["tarot", "kahve", "katina", "iskambil", "ruya", "dert"] as const;
export const CHART_KINDS = [
  "yildiz_haritasi",
  "dogum_haritasi",
  "kader_matrisi",
  "sinastri",
  "ay_takvimi",
  "burc_yorumu",
  "solar_arc",
  "solar_return",
  "lunar_return",
  "gezegen_saatleri",
  "transit",
] as const;
export const KINDS = [...FAL_KINDS, ...CHART_KINDS] as const;

export type Kind = (typeof KINDS)[number];
export type PlanId = "fal" | "harita";
export interface Plans {
  fal: boolean;
  harita: boolean;
}

// Monthly prices in TL.
export const PLAN_PRICES: Record<PlanId, number> = { fal: 350, harita: 1500 };
export const PLAN_NAMES: Record<PlanId, string> = { fal: "Fal PRO", harita: "Harita PRO" };

// Readings a member gets without PRO, counted over the account's lifetime.
export const FREE_LIMITS: Partial<Record<Kind, number>> = { tarot: 1, katina: 1, ruya: 5 };

export interface Access {
  allowed: boolean;
  // free: a short answer; pro: the detailed reading.
  tier: "free" | "pro";
  // Free readings left for this kind; null when the kind has no free allowance or the member is PRO.
  freeLeft: number | null;
  // The plan that unlocks this kind.
  plan: PlanId;
}

const isFal = (kind: Kind): boolean => (FAL_KINDS as readonly string[]).includes(kind);

export function accessFor(kind: Kind, plans: Plans, used: number): Access {
  if (kind === "dogum_haritasi") {
    return { allowed: true, tier: plans.harita ? "pro" : "free", freeLeft: null, plan: "harita" };
  }
  if (kind === "dert") {
    const pro = plans.fal || plans.harita;
    return { allowed: pro, tier: pro ? "pro" : "free", freeLeft: null, plan: "fal" };
  }
  if (!isFal(kind)) {
    return { allowed: plans.harita, tier: plans.harita ? "pro" : "free", freeLeft: null, plan: "harita" };
  }
  if (plans.fal) return { allowed: true, tier: "pro", freeLeft: null, plan: "fal" };
  const limit = FREE_LIMITS[kind];
  if (limit === undefined) return { allowed: false, tier: "free", freeLeft: null, plan: "fal" };
  const left = Math.max(0, limit - used);
  return { allowed: left > 0, tier: "free", freeLeft: left, plan: "fal" };
}

// An approved payment buys 30 days, added to whatever is left of the current membership.
export const MEMBERSHIP_DAYS = 30;
export function extendMembership(currentUntil: string | null, now: Date): string {
  const current = currentUntil ? new Date(currentUntil).getTime() : 0;
  const from = Math.max(now.getTime(), Number.isFinite(current) ? current : 0);
  return new Date(from + MEMBERSHIP_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

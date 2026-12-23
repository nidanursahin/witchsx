import { describe, expect, it } from "vitest";

import { accessFor, extendMembership, PLAN_PRICES, PRO_LIMITS, usagePeriodStart } from "@/lib/entitlements";

const none = { fal: false, harita: false };
const fal = { fal: true, harita: false };
const harita = { fal: false, harita: true };

describe("ücretsiz ve PRO kuralları", () => {
  it("tarot ve katinada tek soru ücretsiz, sonrası Fal PRO", () => {
    for (const kind of ["tarot", "katina"] as const) {
      expect(accessFor(kind, none, 0)).toMatchObject({ allowed: true, tier: "free", freeLeft: 1 });
      expect(accessFor(kind, none, 1)).toMatchObject({ allowed: false, plan: "fal" });
      expect(accessFor(kind, fal, 12)).toMatchObject({ allowed: true, tier: "pro" });
    }
  });

  it("ilk 5 rüya yorumu ücretsiz, 5'ten sonrası Fal PRO", () => {
    expect(accessFor("ruya", none, 4)).toMatchObject({ allowed: true, freeLeft: 1 });
    expect(accessFor("ruya", none, 5)).toMatchObject({ allowed: false, plan: "fal" });
    expect(accessFor("ruya", fal, 5).allowed).toBe(true);
  });

  it("dert danışma yalnızca PRO üyelere açık", () => {
    expect(accessFor("dert", none, 0).allowed).toBe(false);
    expect(accessFor("dert", fal, 0).allowed).toBe(true);
    expect(accessFor("dert", harita, 0).allowed).toBe(true);
  });

  it("kahve ve iskambil Fal PRO ister", () => {
    expect(accessFor("kahve", none, 0).allowed).toBe(false);
    expect(accessFor("iskambil", harita, 0).allowed).toBe(false);
    expect(accessFor("kahve", fal, 0).allowed).toBe(true);
  });

  it("Fal PRO aylık ve günlük kotaları uygular", () => {
    expect(PRO_LIMITS).toEqual({ tarot: 3, katina: 3, iskambil: 3, kahve: 10, ruya: 1, dert: 1 });
    for (const [kind, limit] of Object.entries(PRO_LIMITS) as [keyof typeof PRO_LIMITS, number][]) {
      expect(accessFor(kind, fal, 0, limit - 1).allowed).toBe(true);
      expect(accessFor(kind, fal, 0, limit).allowed).toBe(false);
    }
  });

  it("Harita PRO'da dert danışma günde bir kez kullanılabilir", () => {
    expect(accessFor("dert", harita, 0, 0).allowed).toBe(true);
    expect(accessFor("dert", harita, 0, 1).allowed).toBe(false);
  });

  it("PRO kotaları Türkiye takvimine göre ay ve gün başında yenilenir", () => {
    const now = new Date("2026-12-23T10:00:00.000Z");
    expect(usagePeriodStart("tarot", now)).toBe("2026-11-30T21:00:00.000Z");
    expect(usagePeriodStart("ruya", now)).toBe("2026-12-22T21:00:00.000Z");
    expect(usagePeriodStart("dert", now)).toBe("2026-12-22T21:00:00.000Z");
  });

  it("doğum haritası ücretsiz, diğer haritalar Harita PRO ister", () => {
    expect(accessFor("dogum_haritasi", none, 0).allowed).toBe(true);
    for (const kind of ["kader_matrisi", "sinastri", "ay_takvimi", "burc_yorumu", "solar_arc", "solar_return", "lunar_return", "gezegen_saatleri", "transit"] as const) {
      expect(accessFor(kind, none, 0)).toMatchObject({ allowed: false, plan: "harita" });
      expect(accessFor(kind, fal, 0).allowed).toBe(false);
      expect(accessFor(kind, harita, 0).allowed).toBe(true);
    }
  });

  it("aylık fiyatlar: Fal PRO 350 TL, Harita PRO 1500 TL", () => {
    expect(PLAN_PRICES).toEqual({ fal: 350, harita: 1500 });
  });
});

describe("onaylanan ödeme üyeliği bir ay uzatır", () => {
  const now = new Date("2026-12-23T10:00:00.000Z");
  it("üyeliği olmayan ya da süresi dolmuş üye bugünden 30 gün alır", () => {
    expect(extendMembership(null, now)).toBe("2027-01-22T10:00:00.000Z");
    expect(extendMembership("2026-11-01T00:00:00.000Z", now)).toBe("2027-01-22T10:00:00.000Z");
  });
  it("süren üyeliğin üstüne 30 gün eklenir", () => {
    expect(extendMembership("2027-01-10T00:00:00.000Z", now)).toBe("2027-02-09T00:00:00.000Z");
  });
});

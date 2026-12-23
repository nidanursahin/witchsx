import { describe, expect, it } from "vitest";

import { ascendant, destinyMatrix, formatPosition, positionsAt, sunSign, zonedToUtc } from "@/lib/astro";

describe("gökyüzü hesapları", () => {
  it("burç sınırları", () => {
    expect(sunSign(3, 21)).toBe("Koç");
    expect(sunSign(3, 20)).toBe("Balık");
    expect(sunSign(1, 5)).toBe("Oğlak");
    expect(sunSign(12, 25)).toBe("Oğlak");
    expect(sunSign(8, 23)).toBe("Başak");
  });

  it("yerel saati UTC'ye çevirir (İstanbul, 1990 yazı UTC+3)", () => {
    expect(zonedToUtc(1990, 7, 15, 12, 0, "Europe/Istanbul").toISOString()).toBe("1990-07-15T09:00:00.000Z");
  });

  it("farklı saat dilimlerinde yaz ve kış saatini doğru uygular", () => {
    expect(zonedToUtc(1990, 1, 15, 12, 0, "Europe/Istanbul").toISOString()).toBe("1990-01-15T10:00:00.000Z");
    expect(zonedToUtc(2024, 7, 15, 12, 0, "America/New_York").toISOString()).toBe("2024-07-15T16:00:00.000Z");
    expect(zonedToUtc(2024, 1, 15, 12, 0, "America/New_York").toISOString()).toBe("2024-01-15T17:00:00.000Z");
  });

  it("geçersiz saat diliminde İstanbul yedeğini kullanır", () => {
    expect(zonedToUtc(2024, 7, 15, 12, 0, "Invalid/Timezone").toISOString()).toBe("2024-07-15T09:00:00.000Z");
  });

  it("Güneş 1 Ocak 2000'de Oğlak'ta", () => {
    const sun = positionsAt(new Date("2000-01-01T12:00:00Z"))[0];
    expect(sun && formatPosition(sun)).toContain("Oğlak");
  });

  it("yükselen 0-360 arasında", () => {
    const asc = ascendant(new Date("1990-07-15T09:00:00Z"), 41, 29);
    expect(asc).toBeGreaterThanOrEqual(0);
    expect(asc).toBeLessThan(360);
  });

  it("kader matrisi sayıları 22'yi geçmez", () => {
    expect(destinyMatrix(1993, 11, 29)).toEqual({ gun: 11, ay: 11, yil: 22, kader: 8, merkez: 7 });
  });
});

// Sky positions for the chart readings, computed with astronomy-engine (pure JS, runs on the worker).
import {
  Body,
  Ecliptic,
  GeoVector,
  MoonPhase,
  NextMoonQuarter,
  Observer,
  SearchMoonQuarter,
  SearchRiseSet,
  SearchSunLongitude,
  SiderealTime,
} from "astronomy-engine";

export const SIGNS = ["Koç", "Boğa", "İkizler", "Yengeç", "Aslan", "Başak", "Terazi", "Akrep", "Yay", "Oğlak", "Kova", "Balık"] as const;

// The day each month's new sign begins (January: Kova on the 20th).
const SIGN_START_DAY = [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22];

export function sunSign(month: number, day: number): string {
  const start = SIGN_START_DAY[month - 1] ?? 21;
  const index = day >= start ? (month + 9) % 12 : (month + 8) % 12;
  return SIGNS[index] ?? "Koç";
}

const BODIES: [string, Body][] = [
  ["Güneş", Body.Sun],
  ["Ay", Body.Moon],
  ["Merkür", Body.Mercury],
  ["Venüs", Body.Venus],
  ["Mars", Body.Mars],
  ["Jüpiter", Body.Jupiter],
  ["Satürn", Body.Saturn],
  ["Uranüs", Body.Uranus],
  ["Neptün", Body.Neptune],
  ["Plüton", Body.Pluto],
];

export interface Position {
  name: string;
  lon: number;
}

const norm = (deg: number): number => ((deg % 360) + 360) % 360;
const rad = (deg: number): number => (deg * Math.PI) / 180;

function lonOf(body: Body, date: Date): number {
  return norm(Ecliptic(GeoVector(body, date, true)).elon);
}

export function positionsAt(date: Date): Position[] {
  return BODIES.map(([name, body]) => ({ name, lon: lonOf(body, date) }));
}

export function ascendant(date: Date, lat: number, lon: number): number {
  const lst = rad(norm(SiderealTime(date) * 15 + lon));
  const eps = rad(23.4393);
  return norm((Math.atan2(Math.cos(lst), -(Math.sin(lst) * Math.cos(eps) + Math.tan(rad(lat)) * Math.sin(eps))) * 180) / Math.PI);
}

export function formatPosition(p: Position): string {
  const sign = SIGNS[Math.floor(norm(p.lon) / 30)] ?? "Koç";
  return `${p.name}: ${Math.floor(norm(p.lon) % 30)}° ${sign}`;
}

export function formatPositions(list: Position[]): string {
  return list.map(formatPosition).join("\n");
}

const ASPECTS: [string, number, number][] = [
  ["kavuşum", 0, 8],
  ["altmışlık", 60, 4],
  ["kare", 90, 6],
  ["üçgen", 120, 6],
  ["karşıt", 180, 8],
];

export function aspects(a: Position[], b: Position[] = a): string[] {
  const out: string[] = [];
  a.forEach((p, i) => {
    b.forEach((q, j) => {
      if (a === b && j <= i) return;
      const diff = Math.abs(norm(p.lon - q.lon));
      const sep = diff > 180 ? 360 - diff : diff;
      for (const [name, angle, orb] of ASPECTS) {
        if (Math.abs(sep - angle) <= orb) out.push(`${p.name} ${name} ${q.name}`);
      }
    });
  });
  return out;
}

/** The UTC instant of a wall-clock time in an IANA zone; falls back to Europe/Istanbul for an unknown zone. */
export function zonedToUtc(y: number, m: number, d: number, hh: number, mm: number, tz: string): Date {
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (instant: number): number => {
    let fmt: Intl.DateTimeFormat;
    try {
      fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    } catch {
      fmt = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Istanbul", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
    }
    const parts: Record<string, number> = {};
    for (const part of fmt.formatToParts(new Date(instant))) {
      if (part.type !== "literal") parts[part.type] = Number(part.value);
    }
    const asUtc = Date.UTC(parts["year"] ?? y, (parts["month"] ?? m) - 1, parts["day"] ?? d, parts["hour"] ?? 0, parts["minute"] ?? 0);
    return asUtc - instant;
  };
  let utc = wall - offsetAt(wall);
  utc = wall - offsetAt(utc);
  return new Date(utc);
}

/** The latest moment at or before `now` when the Sun stood at `natalSunLon`. */
export function solarReturn(natalSunLon: number, now: Date): Date | null {
  const year = now.getUTCFullYear();
  for (const y of [year, year - 1]) {
    const hit = SearchSunLongitude(natalSunLon, new Date(Date.UTC(y, 0, 1)), 370);
    if (hit && hit.date.getTime() <= now.getTime()) return hit.date;
  }
  return null;
}

/** The latest moment at or before `now` when the Moon stood at `natalMoonLon`. */
export function lunarReturn(natalMoonLon: number, now: Date): Date | null {
  const hour = 3_600_000;
  const delta = (t: number): number => {
    const d = norm(lonOf(Body.Moon, new Date(t)) - natalMoonLon);
    return d > 180 ? d - 360 : d;
  };
  let t = now.getTime();
  for (let i = 0; i < 29 * 24; i++) {
    const before = delta(t - hour);
    const after = delta(t);
    if (before < 0 && after >= 0 && after - before < 5) {
      let lo = t - hour;
      let hi = t;
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2;
        if (delta(mid) < 0) lo = mid;
        else hi = mid;
      }
      return new Date(hi);
    }
    t -= hour;
  }
  return null;
}

/** Degrees every natal point moves under solar arc direction at `now`. */
export function solarArc(birth: Date, now: Date): number {
  const ageYears = (now.getTime() - birth.getTime()) / (365.2422 * 86_400_000);
  const progressed = new Date(birth.getTime() + ageYears * 86_400_000);
  return norm(lonOf(Body.Sun, progressed) - lonOf(Body.Sun, birth));
}

const reduce22 = (n: number): number => {
  let v = n;
  while (v > 22) v = String(v).split("").reduce((sum, digit) => sum + Number(digit), 0);
  return v;
};

/** The five core numbers of the destiny matrix for a birth date. */
export function destinyMatrix(y: number, m: number, d: number): { gun: number; ay: number; yil: number; kader: number; merkez: number } {
  const gun = reduce22(d);
  const ay = m;
  const yil = reduce22(String(y).split("").reduce((sum, digit) => sum + Number(digit), 0));
  const kader = reduce22(gun + ay + yil);
  const merkez = reduce22(gun + ay + yil + kader);
  return { gun, ay, yil, kader, merkez };
}

const PHASES = ["Yeni Ay", "Hilal (büyüyen)", "İlk Dördün", "Şişkin Ay (büyüyen)", "Dolunay", "Şişkin Ay (küçülen)", "Son Dördün", "Hilal (küçülen)"];
const QUARTERS = ["Yeni Ay", "İlk Dördün", "Dolunay", "Son Dördün"];

const trDate = (date: Date, tz: string, withTime = false): string =>
  new Intl.DateTimeFormat("tr-TR", { timeZone: tz, day: "numeric", month: "long", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) }).format(date);

export function moonCalendar(now: Date, tz = "Europe/Istanbul"): string {
  const phase = PHASES[Math.floor(norm(MoonPhase(now) + 22.5) / 45) % 8] ?? "Yeni Ay";
  const lines = [`Bugünkü Ay evresi: ${phase}`, formatPosition({ name: "Ay", lon: lonOf(Body.Moon, now) })];
  let quarter = SearchMoonQuarter(now);
  for (let i = 0; i < 4; i++) {
    lines.push(`${QUARTERS[quarter.quarter] ?? "Ay evresi"}: ${trDate(quarter.time.date, tz, true)}`);
    quarter = NextMoonQuarter(quarter);
  }
  return lines.join("\n");
}

const CHALDEAN = ["Satürn", "Jüpiter", "Mars", "Güneş", "Venüs", "Merkür", "Ay"];
const DAY_RULERS = ["Güneş", "Ay", "Mars", "Merkür", "Jüpiter", "Venüs", "Satürn"];

/** Today's twelve daytime planetary hours at a place. */
export function planetaryHours(now: Date, lat: number, lon: number, tz = "Europe/Istanbul"): string {
  const parts: Record<string, number> = {};
  for (const part of new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(now)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  const midnight = zonedToUtc(parts["year"] ?? 2000, parts["month"] ?? 1, parts["day"] ?? 1, 0, 0, tz);
  const observer = new Observer(lat, lon, 0);
  const rise = SearchRiseSet(Body.Sun, observer, +1, midnight, 1);
  const set = rise ? SearchRiseSet(Body.Sun, observer, -1, rise.date, 1) : null;
  if (!rise || !set) return "Bugün için gün doğumu ve batımı hesaplanamadı.";
  const weekday = new Date(midnight.getTime() + 12 * 3_600_000).getUTCDay();
  const ruler = DAY_RULERS[weekday] ?? "Güneş";
  const first = CHALDEAN.indexOf(ruler);
  const length = (set.date.getTime() - rise.date.getTime()) / 12;
  const time = (date: Date): string => new Intl.DateTimeFormat("tr-TR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(date);
  const lines = [`Günün yöneticisi: ${ruler}`, `Gün doğumu ${time(rise.date)}, gün batımı ${time(set.date)}`];
  for (let i = 0; i < 12; i++) {
    const start = new Date(rise.date.getTime() + i * length);
    const end = new Date(start.getTime() + length);
    lines.push(`${time(start)}–${time(end)}: ${CHALDEAN[(first + i) % 7] ?? ruler} saati`);
  }
  return lines.join("\n");
}

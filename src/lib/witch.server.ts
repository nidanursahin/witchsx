// Server-only: member loading, AI calls and the text of every reading.
import type { SupabaseClient } from "@supabase/supabase-js";


import type { Database } from "@/integrations/supabase/types";

import { ApiRouteError, apiError } from "./api-route";
import {
  ascendant,
  aspects,
  destinyMatrix,
  formatPositions,
  lunarReturn,
  moonCalendar,
  planetaryHours,
  positionsAt,
  solarArc,
  solarReturn,
  sunSign,
  zonedToUtc,
  type Position,
} from "./astro";
import type { Kind, Plans } from "./entitlements";

type Db = SupabaseClient<Database>;
export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export async function loadProfile(supabase: Db, userId: string): Promise<ProfileRow> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (data) return data;
  // An account from before the signup trigger: create its empty profile.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const created = await supabaseAdmin.from("profiles").upsert({ id: userId }).select("*").single();
  if (created.error) throw created.error;
  return created.data;
}

export async function loadPlans(supabase: Db, userId: string): Promise<{ plans: Plans; until: { fal: string | null; harita: string | null } }> {
  const { data, error } = await supabase.from("subscriptions").select("plan, active_until").eq("user_id", userId);
  if (error) throw error;
  const until = { fal: null as string | null, harita: null as string | null };
  for (const row of data) {
    if (new Date(row.active_until).getTime() <= Date.now()) continue;
    if (row.plan === "fal") until.fal = row.active_until;
    if (row.plan === "harita") until.harita = row.active_until;
  }
  return { plans: { fal: until.fal !== null, harita: until.harita !== null }, until };
}

export async function countReadings(supabase: Db, userId: string, kind: string, tier?: "free" | "pro"): Promise<number> {
  let query = supabase.from("readings").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("kind", kind);
  if (tier) query = query.eq("tier", tier);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

export async function countReadingsSince(
  supabase: Db,
  userId: string,
  kind: string,
  since: string,
  tier: "free" | "pro",
): Promise<number> {
  const { count, error } = await supabase
    .from("readings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("kind", kind)
    .eq("tier", tier)
    .gte("created_at", since);
  if (error) throw error;
  return count ?? 0;
}

export function isComplete(p: ProfileRow): boolean {
  return Boolean(p.first_name && p.last_name && p.birth_place && p.birth_date);
}

export function signOf(p: ProfileRow): string | null {
  if (!p.birth_date) return null;
  const [, m, d] = p.birth_date.split("-").map(Number);
  return m && d ? sunSign(m, d) : null;
}

// --- AI -----------------------------------------------------------------------------------------------------------

const VOICE =
  "Sen WITCH uygulamasının deneyimli, sıcak ve şefkatli falcısı ve astroloğusun. Türkçe yaz, kişiye 'siz' diye hitap et ve adıyla seslen. " +
  "Düz metin yaz: başlık işareti, yıldız, madde imi veya emoji kullanma; paragrafları boş satırla ayır. " +
  "Korkutucu ya da kesin hüküm veren ifadelerden kaçın; sağlık, hukuk ve para konularında kesin tavsiye verme. " +
  "Yalnızca bu kişi için yorum yap; başka biri adına fal ya da harita isteği gelirse nazikçe yalnızca kayıtlı kişi için bakabildiğini söyle.";

type WorkersAIMessageContent = string | Array<
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
>;

interface WorkersAIBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

interface CloudflareRequest extends Request {
  runtime?: { cloudflare?: { env?: { AI?: WorkersAIBinding } } };
}

async function workersAiGenerate(
  instructions: string,
  text: string,
  options: { schema?: Record<string, unknown>; image?: string } = {},
  request?: Request,
): Promise<string> {
  const ai = (request as CloudflareRequest | undefined)?.runtime?.cloudflare?.env?.AI;
  if (!ai) {
    throw apiError(503, "Yapay zekâ servisi şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.");
  }

  let userContent: WorkersAIMessageContent = text;
  if (options.image) {
    let imageDataUrl = options.image;
    if (!imageDataUrl.startsWith("data:")) {
      let parsed: URL;
      try {
        parsed = new URL(imageDataUrl);
      } catch {
        throw apiError(400, "Fotoğraf adresi geçersiz.");
      }
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw apiError(400, "Fotoğraf adresi geçersiz.");
      }
      const imageResponse = await fetch(parsed.toString());
      if (!imageResponse.ok) throw apiError(400, "Fotoğraf yüklenemedi.");
      const mimeType = imageResponse.headers.get("content-type")?.split(";")[0] ?? "image/jpeg";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        throw apiError(400, "Yalnızca JPEG, PNG veya WebP fotoğraf yükleyebilirsiniz.");
      }
      const bytes = new Uint8Array(await imageResponse.arrayBuffer());
      if (bytes.byteLength > 10 * 1024 * 1024) throw apiError(413, "Fotoğraf boyutu çok büyük.");
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      imageDataUrl = `data:${mimeType};base64,${btoa(binary)}`;
    } else if (!/^data:image\/(jpeg|png|webp);base64,/.test(imageDataUrl)) {
      throw apiError(400, "Fotoğraf biçimi desteklenmiyor.");
    }
    userContent = [
      { type: "text", text },
      { type: "image_url", image_url: { url: imageDataUrl } },
    ];
  }

  const schemaInstruction = options.schema
    ? `\n\nYanıtını yalnızca geçerli JSON olarak ver. Markdown kod bloğu veya açıklama ekleme. Şu JSON Schema yapısına eksiksiz uy: ${JSON.stringify(options.schema)}`
    : "";
  try {
    const result = await ai.run("@cf/google/gemma-4-26b-a4b-it", {
      messages: [
        { role: "system", content: instructions + schemaInstruction },
        { role: "user", content: userContent },
      ],
      max_completion_tokens: 8192,
      temperature: 0.75,
      chat_template_kwargs: { enable_thinking: false },
    }) as { response?: string; result?: { response?: string }; choices?: Array<{ message?: { content?: string } }> };

    const output =
      result.response ??
      result.result?.response ??
      result.choices?.[0]?.message?.content ??
      "";
    if (!output.trim()) {
      console.error("Workers AI returned an empty response.");
      throw apiError(502, "Yorum şu anda hazırlanamadı.");
    }
    return output.trim();
  } catch (error) {
    if (error instanceof ApiRouteError) throw error;
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 0;
    const detail = error instanceof Error ? error.message : String(error);
    console.error("Cloudflare Workers AI request failed:", detail);
    if (status === 429 || /daily.*allocation|neurons/i.test(detail)) {
      throw apiError(503, "Günlük ücretsiz yapay zekâ kullanım sınırına ulaşıldı. Yarın tekrar deneyin.");
    }
    throw apiError(502, "Yapay zekâ servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.");
  }
}

async function ask(instructions: string, text: string, image?: string, request?: Request): Promise<string> {
  return workersAiGenerate(instructions, text, image ? { image } : {}, request);
}

async function askJson<T>(instructions: string, text: string, _name: string, schema: Record<string, unknown>, request?: Request): Promise<T> {
  const output = await workersAiGenerate(instructions, text, { schema }, request);
  try {
    return JSON.parse(output) as T;
  } catch {
    // Models occasionally wrap otherwise-valid JSON in Markdown fences.
    const first = output.indexOf("{");
    const last = output.lastIndexOf("}");
    if (first >= 0 && last > first) {
      try {
        return JSON.parse(output.slice(first, last + 1)) as T;
      } catch {
        // Fall through to the normal generation error.
      }
    }
    console.error("Workers AI returned invalid JSON.");
    throw apiError(502, "Yorum şu anda hazırlanamadı.");
  }
}

// --- Daily horoscope ----------------------------------------------------------------------------------------------

export interface DayReading {
  summary: string;
  advice: string;
}

export function istanbulDay(offsetDays = 0): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export async function dailyHoroscopes(supabase: Db, sign: string, days: string[], request?: Request): Promise<Record<string, DayReading>> {
  const { data, error } = await supabase.from("daily_horoscopes").select("day, summary, advice").eq("sign", sign).in("day", days);
  if (error) throw error;
  const found: Record<string, DayReading> = {};
  for (const row of data) found[row.day] = { summary: row.summary, advice: row.advice };
  const missing = days.filter((day) => !found[day]);
  if (missing.length === 0) return found;

  const sky = missing.map((day) => `${day} gökyüzü:\n${formatPositions(positionsAt(new Date(`${day}T09:00:00Z`)))}`).join("\n\n");
  const result = await askJson<{ days: { day: string; summary: string; advice: string }[] }>(
    VOICE + " Burada tek bir kişiye değil, burcun tamamına sesleniyorsun; isim kullanma.",
    `${sign} burcu için şu günlerin günlük burç yorumunu yaz: ${missing.join(", ")}. Her gün için 'summary' 3-4 cümlelik günlük yorum, 'advice' tek cümlelik günün tavsiyesi olsun.\n\n${sky}`,
    "gunluk_burc",
    {
      type: "object",
      additionalProperties: false,
      required: ["days"],
      properties: {
        days: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["day", "summary", "advice"],
            properties: { day: { type: "string" }, summary: { type: "string" }, advice: { type: "string" } },
          },
        },
      },
    },
    request,
  ).catch((error: unknown) => {
    // A cached today's horoscope must remain visible even if tomorrow's generation fails.
    console.error("Daily horoscope generation failed; keeping cached days:", error instanceof Error ? error.message : String(error));
    return { days: [] };
  });
  const rows = result.days.filter((d) => missing.includes(d.day) && d.summary && d.advice).map((d) => ({ sign, day: d.day, summary: d.summary, advice: d.advice }));
  if (rows.length > 0) {
    // The shared daily text is written by the server only; members can read it but not change it.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const saved = await supabaseAdmin.from("daily_horoscopes").upsert(rows, { onConflict: "sign,day", ignoreDuplicates: true });
    if (saved.error) console.error("daily_horoscopes upsert failed", saved.error.message);
    for (const row of rows) found[row.day] = { summary: row.summary, advice: row.advice };
  }
  return found;
}

// --- Birth data ---------------------------------------------------------------------------------------------------

interface Place {
  lat: number;
  lon: number;
  tz: string;
}

async function resolvePlace(profile: ProfileRow, request?: Request): Promise<Place | null> {
  if (profile.birth_lat !== null && profile.birth_lon !== null && profile.birth_tz) {
    return { lat: profile.birth_lat, lon: profile.birth_lon, tz: profile.birth_tz };
  }
  if (!profile.birth_place) return null;
  let place: { found: boolean; lat: number; lon: number; tz: string };
  try {
    place = await askJson<{ found: boolean; lat: number; lon: number; tz: string }>(
    "Verilen yer adının coğrafi konumunu ver. Yer adı tek başına bir Türkiye ili ya da ilçesi olabilir. Bulamazsan found=false döndür.",
    `Yer: ${profile.birth_place}. Enlem (lat), boylam (lon) ve IANA saat dilimi (tz, örn. Europe/Istanbul).`,
    "yer",
    {
      type: "object",
      additionalProperties: false,
      required: ["found", "lat", "lon", "tz"],
      properties: { found: { type: "boolean" }, lat: { type: "number" }, lon: { type: "number" }, tz: { type: "string" } },
    },
    request,
    );
  } catch (error) {
    // Missing geocoding must not block a usable planetary chart; omit only the ascendant.
    console.error("Birth-place geocoding failed; continuing without ascendant:", error instanceof Error ? error.message : String(error));
    return null;
  }
  if (!place.found || Math.abs(place.lat) > 90 || Math.abs(place.lon) > 180) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("profiles").update({ birth_lat: place.lat, birth_lon: place.lon, birth_tz: place.tz }).eq("id", profile.id);
  return { lat: place.lat, lon: place.lon, tz: place.tz };
}

interface Natal {
  birth: Date;
  positions: Position[];
  place: Place | null;
  timeKnown: boolean;
  ymd: [number, number, number];
}

async function natalOf(profile: ProfileRow, request?: Request): Promise<Natal> {
  if (!profile.birth_date) throw apiError(409, "Doğum tarihiniz eksik.");
  const [y = 2000, m = 1, d = 1] = profile.birth_date.split("-").map(Number);
  const [hh = 12, mm = 0] = profile.birth_time ? profile.birth_time.split(":").map(Number) : [12, 0];
  const place = await resolvePlace(profile, request);
  const birth = zonedToUtc(y, m, d, hh, mm, place?.tz ?? "Europe/Istanbul");
  const positions = positionsAt(birth);
  const timeKnown = profile.birth_time !== null;
  if (timeKnown && place) positions.push({ name: "Yükselen", lon: ascendant(birth, place.lat, place.lon) });
  return { birth, positions, place, timeKnown, ymd: [y, m, d] };
}

// --- Readings -----------------------------------------------------------------------------------------------------

export interface ReadingInput {
  question?: string | undefined;
  cards?: string[] | undefined;
  photo?: string | undefined;
  partner?: { name: string; birthDate: string } | undefined;
}

const who = (p: ProfileRow): string =>
  `Kişi: ${p.first_name ?? ""} ${p.last_name ?? ""}. Doğum: ${p.birth_date ?? "bilinmiyor"}${p.birth_time ? ` ${p.birth_time.slice(0, 5)}` : " (saat bilinmiyor)"}, ${p.birth_place ?? "yer bilinmiyor"}. Güneş burcu: ${signOf(p) ?? "bilinmiyor"}.`;

const SHORT = " Bu ücretsiz tek soru hakkıdır: soruya 4-5 cümlelik kısa ve net bir cevap ver; ayrıntıya girme.";
const LONG = " Ayrıntılı yaz: 5-7 paragraf; geçmiş, şimdi ve yakın gelecek, duygusal yaşam, iş ve para, son olarak bir tavsiye.";

const FAL_PROMPTS: Record<string, string> = {
  tarot: "Tarot falı bakıyorsun. Çekilen üç kart sırasıyla geçmiş, şimdi ve geleceği gösterir. Her kartın anlamını soruyla ilişkilendir.",
  katina: "Katina aşk falı bakıyorsun. Çekilen kartları sırasıyla yorumla ve ilişkiler, duygular ve karşı tarafın niyeti üzerine odaklan.",
  iskambil: "İskambil falı bakıyorsun. Çekilen kartları geleneksel iskambil falı anlamlarıyla (kupa: duygular, karo: para ve haber, sinek: iş, maça: engeller) yorumla.",
  kahve: "Türk kahvesi falı bakıyorsun. Fotoğraftaki fincanda gördüğün şekilleri adlandır ve her birini yorumla. Fotoğrafta kahve fincanı ya da telve yoksa bunu nazikçe söyle ve yeni bir fotoğraf iste.",
  ruya: "Rüya yorumu yapıyorsun. Rüyadaki simgeleri tek tek ele al, sonra rüyanın bütününün ne anlattığını söyle. 3-5 paragraf yaz.",
  dert:
    "Dert danışma: kişi derdini anlatıyor. Önce duygusunu anladığını göster, yargılama; sonra şefkatli ve uygulanabilir birkaç öneri ver. " +
    "Kişi kendine zarar vermekten söz ederse yalnız olmadığını söyle ve hemen 112'yi araması ya da bir uzmana başvurması için yönlendir.",
};

const CHART_PROMPTS: Record<string, string> = {
  dogum_haritasi: "Doğum haritası yorumu: Güneş, Ay ve varsa Yükselen burcu üzerinden karakteri, duygusal dünyayı ve dışa yansıyan hâli anlat. 4-5 paragraf.",
  yildiz_haritasi: "Ayrıntılı yıldız haritası yorumu: tüm gezegenlerin burçlarını ve verilen açıları tek tek ele al; aşk, kariyer, para ve yaşam amacı başlıklarını paragraflar hâlinde anlat. 7-9 paragraf.",
  kader_matrisi: "Kader matrisi yorumu: verilen beş sayıyı (gün, ay, yıl, kader, merkez) 22 arkana enerjisiyle açıkla; güçlü yanlar, dersler ve yaşam amacı. 5-7 paragraf.",
  sinastri: "Sinastri (ilişki uyumu) yorumu: iki haritanın arasındaki açıları yorumla; çekim, iletişim, duygusal uyum ve zorlanılan alanlar. 5-7 paragraf.",
  ay_takvimi: "Ay takvimi yorumu: verilen Ay evreleri ve tarihleri için bu kişiye özel öneriler yaz; hangi günlerde ne başlatılmalı, neyi bırakmalı. 4-6 paragraf.",
  burc_yorumu: "Burç yorumlaması: kişinin Güneş, Ay ve Yükselen burcunun birleşimini anlat ve önümüzdeki ay için genel bir yorum yap. 4-6 paragraf.",
  solar_arc: "Solar arc yorumu: yay ile ilerletilmiş konumların doğum haritasına yaptığı açıları yorumla; bu yılın ana temaları. 4-6 paragraf.",
  solar_return: "Solar return (güneş dönüşü) yorumu: verilen dönüş haritasına göre bu doğum günü yılının temalarını anlat. 5-7 paragraf.",
  lunar_return: "Lunar return (ay dönüşü) yorumu: verilen dönüş haritasına göre önümüzdeki bir aylık duygusal dönemi anlat. 4-5 paragraf.",
  gezegen_saatleri: "Gezegen saatleri: verilen bugünkü gezegen saatlerine göre hangi saatin hangi iş için uygun olduğunu bu kişiye göre öner. 3-5 paragraf.",
  transit: "Transit harita yorumu: bugünkü gökyüzünün doğum haritasına yaptığı açıları yorumla; bu günlerin fırsatları ve dikkat edilecekler. 5-7 paragraf.",
};

export async function generateReadingFollowup(
  profile: ProfileRow,
  kind: string,
  originalQuestion: string | null,
  originalContent: string,
  followupQuestion: string,
  request?: Request,
): Promise<string> {
  const instructions =
    `${VOICE} Tamamlanmış bir fal/yorum hakkındaki ek soruyu yanıtlıyorsun. Usa il contesto della lettura originale, rispondi solo alla nuova domanda in modo chiaro e concreto in 2-4 paragrafi. Non contraddire il contenuto originale senza spiegare la sfumatura. Non inventare fatti certi sul futuro.`;
  const prompt = [
    who(profile),
    `Tipo di lettura: ${kind}`,
    `Domanda originale: ${originalQuestion ?? "Belirtilmedi"}`,
    `Lettura originale:\n${originalContent}`,
    `Yeni ek soru: ${followupQuestion}`,
  ].join("\n\n");
  return ask(instructions, prompt, undefined, request);
}

export async function generateReading(kind: Kind, tier: "free" | "pro", profile: ProfileRow, input: ReadingInput, request?: Request): Promise<string> {
  const person = who(profile);
  const fal = FAL_PROMPTS[kind];
  if (fal) {
    const length = kind === "tarot" || kind === "katina" || kind === "iskambil" || kind === "kahve" ? (tier === "pro" ? LONG : SHORT) : "";
    const lines = [person];
    if (input.cards?.length) lines.push(`Çekilen kartlar (sırasıyla): ${input.cards.join(", ")}.`);
    if (input.question) lines.push(`${kind === "ruya" ? "Rüya" : kind === "dert" ? "Anlattıkları" : "Soru"}: ${input.question}`);
    const text = await ask(`${VOICE} ${fal}${length}`, lines.join("\n"), kind === "kahve" ? input.photo : undefined, request);
    return input.cards?.length ? `Kartlarınız: ${input.cards.join(", ")}\n\n${text}` : text;
  }

  const prompt = CHART_PROMPTS[kind];
  if (!prompt) throw apiError(400, "Bilinmeyen yorum türü.");
  const natal = await natalOf(profile, request);
  const now = new Date();
  const natalText = formatPositions(natal.positions);
  let facts = `Doğum haritası:\n${natalText}`;
  let shown = natalText;
  const note = natal.timeKnown && natal.place ? "" : "\n(Doğum saati ya da yeri kesin bilinmediği için Yükselen burç hesaplanmadı.)";

  if (kind === "yildiz_haritasi") {
    facts += `\n\nAçılar:\n${aspects(natal.positions).join("\n")}`;
  } else if (kind === "kader_matrisi") {
    const m = destinyMatrix(...natal.ymd);
    shown = `Gün: ${m.gun}\nAy: ${m.ay}\nYıl: ${m.yil}\nKader sayısı: ${m.kader}\nMerkez: ${m.merkez}`;
    facts = `Kader matrisi sayıları:\n${shown}`;
  } else if (kind === "sinastri") {
    if (!input.partner) throw apiError(400, "Sinastri için karşı tarafın adı ve doğum tarihi gerekir.");
    const [py = 2000, pm = 1, pd = 1] = input.partner.birthDate.split("-").map(Number);
    const partner = positionsAt(zonedToUtc(py, pm, pd, 12, 0, "Europe/Istanbul"));
    shown = `${natalText}\n\n${input.partner.name}:\n${formatPositions(partner)}`;
    facts += `\n\n${input.partner.name} (doğum ${input.partner.birthDate}, saat bilinmiyor):\n${formatPositions(partner)}\n\nİki harita arasındaki açılar:\n${aspects(natal.positions, partner).join("\n")}`;
  } else if (kind === "ay_takvimi") {
    shown = moonCalendar(now, natal.place?.tz);
    facts += `\n\n${shown}`;
  } else if (kind === "solar_arc") {
    const arc = solarArc(natal.birth, now);
    const directed = natal.positions.map((p) => ({ name: p.name, lon: (p.lon + arc) % 360 }));
    shown = `Yay: ${arc.toFixed(1)}°\n${formatPositions(directed)}`;
    facts += `\n\nSolar arc ile ilerletilmiş konumlar (yay ${arc.toFixed(1)}°):\n${formatPositions(directed)}\n\nDoğum haritasına açıları:\n${aspects(directed, natal.positions).join("\n")}`;
  } else if (kind === "solar_return" || kind === "lunar_return") {
    const natalBody = natal.positions[kind === "solar_return" ? 0 : 1];
    const moment = natalBody ? (kind === "solar_return" ? solarReturn(natalBody.lon, now) : lunarReturn(natalBody.lon, now)) : null;
    if (!moment) throw apiError(502, "Dönüş anı hesaplanamadı.");
    const chart = positionsAt(moment);
    if (natal.place) chart.push({ name: "Yükselen", lon: ascendant(moment, natal.place.lat, natal.place.lon) });
    const when = new Intl.DateTimeFormat("tr-TR", { timeZone: natal.place?.tz ?? "Europe/Istanbul", dateStyle: "long", timeStyle: "short" }).format(moment);
    shown = `Dönüş anı: ${when}\n${formatPositions(chart)}`;
    facts += `\n\nDönüş haritası (${when}):\n${formatPositions(chart)}`;
  } else if (kind === "gezegen_saatleri") {
    const place = natal.place ?? { lat: 41.01, lon: 28.98, tz: "Europe/Istanbul" };
    shown = `${profile.birth_place && natal.place ? profile.birth_place : "İstanbul"} için bugün:\n${planetaryHours(now, place.lat, place.lon, place.tz)}`;
    facts += `\n\n${shown}`;
  } else if (kind === "transit") {
    const sky = positionsAt(now);
    shown = `Bugünkü gökyüzü:\n${formatPositions(sky)}`;
    facts += `\n\n${shown}\n\nTransit açıları (gökyüzü → doğum haritası):\n${aspects(sky, natal.positions).join("\n")}`;
  }

  const text = await ask(`${VOICE} ${prompt} Yalnızca verilen hesaplanmış konumları kullan; yeni konum uydurma.`, `${person}\nBugün: ${istanbulDay()}\n\n${facts}${note}`, undefined, request);
  return `${shown}${note}\n\n${text}`;
}

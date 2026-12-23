// What each reading is called, how it is asked for and what it shows while it is being prepared.
import type { SFSymbol } from "expo-symbols";

export type InputKind = "cards" | "photo" | "text" | "none" | "partner";

export interface KindMeta {
  title: string;
  line: string;
  symbol: SFSymbol;
  input: InputKind;
  deck?: readonly string[];
  pick?: number;
  ask?: string;
  placeholder?: string;
  action: string;
  waiting: string;
}

const TAROT = ["Deli", "Büyücü", "Azize", "İmparatoriçe", "İmparator", "Aziz", "Âşıklar", "Savaş Arabası", "Güç", "Ermiş", "Kader Çarkı", "Adalet", "Asılan Adam", "Ölüm", "Denge", "Şeytan", "Yıkılan Kule", "Yıldız", "Ay", "Güneş", "Mahkeme", "Dünya"] as const;

const KATINA = ["Kalp", "Mektup", "Yüzük", "Anahtar", "Yol", "Ev", "Güneş", "Ay", "Yıldız", "Çiçek", "Kuş", "Gemi", "Köprü", "Ayna", "Taç", "Gül", "Bulut", "Çapa", "Kule", "Kelebek", "Mum", "Kitap"] as const;

const ISKAMBIL = ["Kupa", "Karo", "Sinek", "Maça"].flatMap((suit) => ["As", "Papaz", "Kız", "Vale", "10", "9", "8", "7"].map((rank) => `${suit} ${rank}`));

export const KIND_META: Record<string, KindMeta> = {
  tarot: { title: "Tarot", line: "Üç kart: geçmiş, şimdi, gelecek", symbol: "sparkles", input: "cards", deck: TAROT, pick: 3, ask: "Sorunuz", placeholder: "Kartlara ne sormak istersiniz?", action: "Kartları aç ve yorumla", waiting: "Kartlarınız açılıyor ve yorumlanıyor" },
  kahve: { title: "Kahve falı", line: "Fincanınızın fotoğrafından", symbol: "cup.and.saucer", input: "photo", ask: "Aklınızdaki konu", placeholder: "İsterseniz niyetinizi yazın", action: "Fincanımı yorumla", waiting: "Fincanınızdaki şekillere bakılıyor" },
  katina: { title: "Katina", line: "Yedi kartla aşk falı", symbol: "heart", input: "cards", deck: KATINA, pick: 7, ask: "Sorunuz", placeholder: "Gönlünüzdeki soru nedir?", action: "Kartları aç ve yorumla", waiting: "Kartlarınız açılıyor ve yorumlanıyor" },
  iskambil: { title: "İskambil", line: "Yedi kartla iskambil falı", symbol: "suit.club", input: "cards", deck: ISKAMBIL, pick: 7, ask: "Niyetiniz", placeholder: "İsterseniz niyetinizi yazın", action: "Kartları aç ve yorumla", waiting: "Kartlarınız açılıyor ve yorumlanıyor" },
  ruya: { title: "Rüya yorumu", line: "Rüyanızı anlatın", symbol: "moon.zzz", input: "text", ask: "Rüyanız", placeholder: "Rüyanızda neler gördünüz? Hatırladığınız kadarını yazın.", action: "Rüyamı yorumla", waiting: "Rüyanızdaki simgeler yorumlanıyor" },
  dert: { title: "Dert danışma", line: "İçinizi dökün", symbol: "bubble", input: "text", ask: "Derdiniz", placeholder: "Sizi üzen, düşündüren ne varsa yazın.", action: "Gönder", waiting: "Yazdıklarınız okunuyor" },
  yildiz_haritasi: { title: "Yıldız haritası", line: "Tüm gezegenler ve açılarıyla", symbol: "star", input: "none", action: "Yıldız haritamı çıkar", waiting: "Doğduğunuz andaki gökyüzü hesaplanıyor" },
  dogum_haritasi: { title: "Doğum haritası", line: "Güneş, Ay ve yükselen burcunuz", symbol: "sun.max", input: "none", action: "Doğum haritamı çıkar", waiting: "Doğduğunuz andaki gökyüzü hesaplanıyor" },
  kader_matrisi: { title: "Kader matrisi", line: "Doğum tarihinizin sayıları", symbol: "square.grid.2x2", input: "none", action: "Kader matrisimi çıkar", waiting: "Sayılarınız hesaplanıyor" },
  sinastri: { title: "Sinastri haritası", line: "İlişkinizin uyumu", symbol: "person.2", input: "partner", action: "Uyumumuza bak", waiting: "İki harita karşılaştırılıyor" },
  ay_takvimi: { title: "Ay takvimi", line: "Ay evreleri ve size önerileri", symbol: "calendar", input: "none", action: "Ay takvimimi göster", waiting: "Ay'ın evreleri hesaplanıyor" },
  burc_yorumu: { title: "Burç yorumlaması", line: "Güneş, Ay, yükselen birlikte", symbol: "globe", input: "none", action: "Burcumu yorumla", waiting: "Burçlarınız yorumlanıyor" },
  solar_arc: { title: "Solar arc", line: "İlerletilmiş haritanız", symbol: "arrow.triangle.2.circlepath", input: "none", action: "Solar arc haritamı çıkar", waiting: "Haritanız ilerletiliyor" },
  solar_return: { title: "Solar return", line: "Bu doğum günü yılınız", symbol: "sun.max", input: "none", action: "Güneş dönüşüme bak", waiting: "Güneş dönüşü anınız hesaplanıyor" },
  lunar_return: { title: "Lunar return", line: "Önünüzdeki bir ay", symbol: "moon", input: "none", action: "Ay dönüşüme bak", waiting: "Ay dönüşü anınız hesaplanıyor" },
  gezegen_saatleri: { title: "Gezegen saatleri", line: "Bugünün uygun saatleri", symbol: "clock", input: "none", action: "Bugünün saatlerini göster", waiting: "Gün doğumu ve gezegen saatleri hesaplanıyor" },
  transit: { title: "Transit harita", line: "Bugünkü gökyüzünün size etkisi", symbol: "arrow.up.arrow.down", input: "none", action: "Transitlerime bak", waiting: "Bugünkü gökyüzü haritanızla karşılaştırılıyor" },
};

const OTHER: KindMeta = { title: "Yorum", line: "", symbol: "sparkles", input: "none", action: "Yorumla", waiting: "Yorumunuz hazırlanıyor" };

export function metaOf(kind: string): KindMeta {
  return KIND_META[kind] ?? OTHER;
}

export interface ServiceState {
  kind: string;
  locked: boolean;
  freeLeft: number | null;
  tier: "free" | "pro";
  planName: string;
}

/** The few words under a reading's name: what is free, or which membership opens it. */
export function statusOf(s: ServiceState): string {
  if (s.locked) return s.planName;
  if (s.freeLeft !== null) {
    if (s.tier === "pro") return `${s.freeLeft} ${s.kind === "ruya" || s.kind === "dert" ? "günlük" : "aylık"} hakkınız kaldı`;
    return s.kind === "ruya" ? `${s.freeLeft} ücretsiz yorum` : "1 soru ücretsiz";
  }
  return s.kind === "dogum_haritasi" ? "Ücretsiz" : "";
}

export function formatBirthDate(iso: string | null): string {
  if (!iso) return "Belirtilmedi";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

export const toIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const toClock = (date: Date): string => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

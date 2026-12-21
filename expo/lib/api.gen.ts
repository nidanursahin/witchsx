// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface ConfirmDetailsOutput {
  ok: boolean;
}
export function confirmDetails(): Promise<ConfirmDetailsOutput> {
  return api.post<ConfirmDetailsOutput>(`/api/public/me/confirm`);
}

export interface CreatePaymentRequestInput {
  plan: "fal" | "harita";
  receiptPath: string;
}
export interface CreatePaymentRequestOutput {
  id: string;
  status: "bekliyor" | "__unknown__";
}
export function createPaymentRequest(input: CreatePaymentRequestInput): Promise<CreatePaymentRequestOutput> {
  return api.post<CreatePaymentRequestOutput>(`/api/public/payments`, input).then((data) => _knownEnums(data, {"props":{"status":{"enum":["bekliyor"]}}}) as CreatePaymentRequestOutput);
}

export interface CreateReadingInput {
  kind:
    | "tarot"
    | "kahve"
    | "katina"
    | "iskambil"
    | "ruya"
    | "dert"
    | "yildiz_haritasi"
    | "dogum_haritasi"
    | "kader_matrisi"
    | "sinastri"
    | "ay_takvimi"
    | "burc_yorumu"
    | "solar_arc"
    | "solar_return"
    | "lunar_return"
    | "gezegen_saatleri"
    | "transit";
  question?: string;
  /**
   * @maxItems 10
   */
  cards?: string[];
  photo?: string;
  partner?: {
    name: string;
    birthDate: string;
  };
}
export interface CreateReadingOutput {
  id: string;
  kind: string;
  question: string | null;
  content: string;
  short: boolean;
  createdAt: string;
}
export function createReading(input: CreateReadingInput): Promise<CreateReadingOutput> {
  return api.post<CreateReadingOutput>(`/api/public/readings`, input);
}

export interface CreateSessionRequestInput {
  topic: string;
  note?: string;
  preferredTime: string;
}
export interface CreateSessionRequestOutput {
  id: string;
  topic: string;
  note: string | null;
  preferredTime: string | null;
  status: string;
  createdAt: string;
}
export function createSessionRequest(input: CreateSessionRequestInput): Promise<CreateSessionRequestOutput> {
  return api.post<CreateSessionRequestOutput>(`/api/public/session-requests`, input);
}

export interface DeleteAccountOutput {
  ok: boolean;
}
export function deleteAccount(): Promise<DeleteAccountOutput> {
  return api.delete<DeleteAccountOutput>(`/api/public/me`);
}

export interface GetDailyHoroscopeOutput {
  sign: string;
  today: {
    summary: string;
    advice: string;
  };
  tomorrow: {
    summary: string;
    advice: string;
  } | null;
}
export function getDailyHoroscope(): Promise<GetDailyHoroscopeOutput> {
  return api.get<GetDailyHoroscopeOutput>(`/api/public/horoscope`);
}

export interface GetMeOutput {
  profile: {
    firstName: string | null;
    lastName: string | null;
    birthPlace: string | null;
    birthDate: string | null;
    birthTime: string | null;
    complete: boolean;
    confirmed: boolean;
  };
  sign: string | null;
  plans: {
    id: string;
    name: string;
    priceTl: number;
    active: boolean;
    activeUntil: string | null;
  }[];
  services: {
    kind: string;
    chart: boolean;
    locked: boolean;
    freeLeft: number | null;
    planId: string;
    planName: string;
  }[];
}
export function getMe(): Promise<GetMeOutput> {
  return api.get<GetMeOutput>(`/api/public/me`);
}

export interface GetPaymentDetailsOutput {
  accountHolder: string;
  iban: string;
  prices: {
    fal: number;
    harita: number;
  };
}
export function getPaymentDetails(): Promise<GetPaymentDetailsOutput> {
  return api.get<GetPaymentDetailsOutput>(`/api/public/payments`);
}

export interface GetReadingInput {
  id: string;
}
export interface GetReadingOutput {
  id: string;
  kind: string;
  question: string | null;
  content: string;
  short: boolean;
  createdAt: string;
}
export function getReading(input: GetReadingInput): Promise<GetReadingOutput> {
  const { id, ...rest } = input;
  return api.get<GetReadingOutput>(`/api/public/readings/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface ListReadingsOutput {
  readings: {
    id: string;
    kind: string;
    preview: string;
    createdAt: string;
  }[];
}
export function listReadings(): Promise<ListReadingsOutput> {
  return api.get<ListReadingsOutput>(`/api/public/readings`);
}

export interface ListSessionRequestsOutput {
  requests: {
    id: string;
    topic: string;
    note: string | null;
    preferredTime: string | null;
    status: string;
    createdAt: string;
  }[];
}
export function listSessionRequests(): Promise<ListSessionRequestsOutput> {
  return api.get<ListSessionRequestsOutput>(`/api/public/session-requests`);
}

export interface UpdateProfileInput {
  firstName: string;
  lastName: string;
  birthPlace: string;
  birthDate: string;
  birthTime: string | null;
}
export interface UpdateProfileOutput {
  ok: boolean;
}
export function updateProfile(input: UpdateProfileInput): Promise<UpdateProfileOutput> {
  return api.put<UpdateProfileOutput>(`/api/public/me`, input);
}

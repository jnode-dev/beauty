/**
 * 後端串接層：網站所有對外請求都集中在這個檔案。
 *
 * 設定環境變數 PUBLIC_API_BASE_URL 後就會改打真正的後端，頁面不需要修改。
 * 沒有設定時為「示範模式」：時段使用範例資料，表單不會送出任何內容。
 * 端點格式見 docs/api.md。
 */
import { slotTimes } from '../data/plans';
import { beforeOpening, locations } from '../data/locations';

const BASE = (import.meta.env.PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const TIMEOUT_MS = 10_000;

export const isDemo = BASE === '';

/**
 * 還沒開幕也沒有真的空檔可查時，時段表只列「開幕後的一週」，用星期幾來挑，不顯示日期。
 * 接上後端或開幕後，就改成從明天起的實際日期。
 */
export const showsSampleWeek = isDemo && beforeOpening;

export type SlotStatus = 'open' | 'booked';

export interface Availability {
  location: string;
  date: string;
  spaces: { id: string; slots: { start: string; end: string; status: SlotStatus }[] }[];
}

export interface BookingRequest {
  mode: 'slots' | 'month';
  location: string;
  /** slots：使用日期；month：希望開始日期。YYYY-MM-DD */
  date: string;
  /** mode = slots 時必填 */
  spaceId?: string;
  slots?: string[];
  /** mode = month 時必填 */
  spaceType?: 'nail' | 'room';
  preferredSlot?: string;
  service: string;
  name: string;
  phone: string;
  email: string;
  note?: string;
  consent: true;
}

export interface EnrollmentRequest {
  course: string;
  experience: string;
  name: string;
  phone: string;
  email: string;
  note?: string;
  consent: true;
}

export interface GuestRequest {
  name: string;
  email: string;
  phone?: string;
  interests: string[];
  consent: true;
}

export interface InquiryRequest {
  topic: string;
  name: string;
  email: string;
  phone?: string;
  message: string;
  consent: true;
}

export interface Endpoints {
  bookings: BookingRequest;
  enrollments: EnrollmentRequest;
  guests: GuestRequest;
  inquiries: InquiryRequest;
}

export type EndpointName = keyof Endpoints;

export interface SubmitResult {
  /** 後端產生的編號；示範模式為 null */
  reference: string | null;
  demo: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** 欄位名稱 → 錯誤訊息，會顯示在對應欄位下方 */
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/v1${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ApiError('連不上伺服器，請確認網路後再試一次。', 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      body?.message ?? '伺服器暫時無法處理，請稍後再試一次。',
      res.status,
      body?.fields ?? {},
    );
  }
  return body as T;
}

export function getAvailability(location: string, date: string): Promise<Availability> {
  if (isDemo) return Promise.resolve(sampleAvailability(location, date));
  const query = new URLSearchParams({ location, date });
  return request<Availability>(`/availability?${query}`);
}

export async function submit<K extends EndpointName>(
  endpoint: K,
  payload: Endpoints[K],
): Promise<SubmitResult> {
  if (isDemo) return { reference: null, demo: true };
  const body = await request<{ reference?: string } | null>(`/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { reference: body?.reference ?? null, demo: false };
}

/** 範例時段：同一天、同一據點每次產生的結果都相同，且每天至少有一個位置整天可用。 */
function sampleAvailability(location: string, date: string): Availability {
  const spaces = locations.find((l) => l.slug === location)?.spaces ?? [];
  const freeAllDay = hash(`${location}${date}`) % Math.max(spaces.length, 1);
  return {
    location,
    date,
    spaces: spaces.map((space, i) => ({
      id: space.id,
      slots: slotTimes.map((t) => ({
        ...t,
        status:
          i !== freeAllDay && hash(`${date}${space.id}${t.start}`) % 100 < 65 ? 'booked' : 'open',
      })),
    })),
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

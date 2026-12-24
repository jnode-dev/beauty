export type PlanId = 'trial' | 'day' | 'month';

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  unit: string;
  /** 價格下方的說明 */
  per: string;
  fit: string;
  summary: string;
  includes: string[];
  note: string;
}

export const plans: Plan[] = [
  {
    id: 'trial',
    name: '體驗時租',
    price: 500,
    unit: '3 小時',
    per: '每 3 小時',
    fit: '剛考到證照、想先試試看的新手',
    summary: '先租一個時段，接一位客人試試看。',
    includes: ['美甲座位或獨立包廂擇一', '基本照明、洗手與消毒設備', '等候區與休息區共用'],
    note: '示範價格，實際費用依時段調整',
  },
  {
    id: 'day',
    name: '單日租用',
    price: 1200,
    unit: '1 天',
    per: '每天',
    fit: '週末接案或跨縣市出差的美業師',
    summary: '同一個位置用一整天，把客人集中排在一起。',
    includes: ['同一座位或包廂全日使用', '開放後可跨據點預約', '等候區與休息區共用'],
    note: '時數、延時費和取消規則，預約時確認',
  },
  {
    id: 'month',
    name: '全台會員月租',
    price: 12000,
    unit: '1 個月',
    per: '每月',
    fit: '客源穩定、在不同城市接案的美業師',
    summary: '固定時段都是你的，就像有了自己的工作室。',
    includes: ['固定時段使用權', '全台據點跨區預約', '免費進修課優先報名', '顧客每月保養禮支援'],
    note: '裝潢費用由基地負擔',
  },
];

export const addon = {
  name: '耗材與加值服務',
  price: 100,
  unit: '次，或依專案計價',
  summary: '儀器、耗材、櫃檯接待、清潔和攝影空間，需要時再加購。',
};

/** 每日時段，與時租單位（3 小時）一致。營業時間為暫定。 */
export const slotTimes = [
  { start: '10:00', end: '13:00' },
  { start: '13:00', end: '16:00' },
  { start: '16:00', end: '19:00' },
  { start: '19:00', end: '22:00' },
];

export const planById = (id: PlanId) => plans.find((p) => p.id === id)!;

export const ntd = (n: number) => `NT$${Math.round(n).toLocaleString('en-US')}`;

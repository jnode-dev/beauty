const TZ = 'Asia/Taipei';

/** 台灣時間的今天起算，往後 offset 天，格式 YYYY-MM-DD */
export function dayFromToday(offset: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** 從明天起第一個週一，是今天之後的第幾天 */
export function daysToMonday(): number {
  const day = new Date(`${dayFromToday(0)}T00:00:00Z`).getUTCDay();
  return ((8 - day) % 7) || 7;
}

const weekday = new Intl.DateTimeFormat('zh-TW', { weekday: 'short', timeZone: 'UTC' });

export function describeDay(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  const md = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  const wd = weekday.format(d);
  return { md, weekday: wd, full: `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日（${wd.replace(/^週/, '')}）` };
}

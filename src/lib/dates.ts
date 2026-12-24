const TZ = 'Asia/Taipei';

/** 台灣時間的今天起算，往後 offset 天，格式 YYYY-MM-DD */
export function dayFromToday(offset: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

const weekday = new Intl.DateTimeFormat('zh-TW', { weekday: 'short', timeZone: 'UTC' });

export function describeDay(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  const md = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  const wd = weekday.format(d);
  return { md, weekday: wd, full: `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日（${wd.replace(/^週/, '')}）` };
}

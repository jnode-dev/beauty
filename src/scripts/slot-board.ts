import { getAvailability, type Availability } from '../lib/api';
import { dayFromToday, daysToMonday, describeDay } from '../lib/dates';
import { setPrice } from '../lib/price';
import { quoteSlots } from '../lib/quote';
import { ntd, planById } from '../data/plans';

/** 已預約時段的甲油色，對應 src/assets/nails/ 的檔名。rouge 保留給「已選」 */
const SHADES = ['oxblood', 'rose', 'chrome', 'cherry', 'nude', 'mauve', 'pearl'];

export interface SlotSelection {
  date: string;
  spaceId: string;
  spaceName: string;
  slots: string[];
  price: number;
}

/** 單一個空時段，給首頁主視覺顯示與預選 */
export interface NearestSlot {
  date: string;
  /** 要顯示的日子：「明天」「後天」「12/29」，還沒開幕時是「搶先約」 */
  when: string;
  spaceId: string;
  spaceName: string;
  start: string;
}

const isOpen = (button: HTMLButtonElement) => button.dataset.state === 'open';

class SlotBoard extends HTMLElement {
  #dates: string[] = [];
  #date = '';
  #spaceId = '';
  #slots = new Set<string>();
  #request = 0;
  #loading: Promise<void> = Promise.resolve();
  /** 各日期最近一次的請求，找最近空檔時沿用，不必再問一次 */
  #known = new Map<string, Promise<Availability>>();
  #inView = false;
  #ctaInView = false;

  connectedCallback() {
    const params = new URLSearchParams(location.search);
    const isForm = this.dataset.variant === 'form';
    const dayButtons = this.#all<HTMLButtonElement>('[data-day]');
    const firstDay = this.#sampleWeek ? daysToMonday() : 1;
    this.#dates = dayButtons.map((_, i) => dayFromToday(firstDay + i));

    dayButtons.forEach((button, i) => {
      button.addEventListener('click', () => this.#load(this.#dates[i]));
      if (this.#sampleWeek) return; // 只有星期幾，建置時就寫好了
      const { md, weekday } = describeDay(this.#dates[i]);
      button.querySelector('[data-day-week]')!.textContent = weekday.replace(/^週/, '');
      const [month, day] = md.split('/');
      button.querySelector('[data-day-month]')!.textContent = `${month} 月 `;
      button.querySelector('[data-day-date]')!.textContent = day;
    });

    // 上色動畫等時段表捲進畫面才播，不然載入時就播完了
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        this.dataset.seen = '';
        seen.disconnect();
      },
      { threshold: 0.3 },
    );
    seen.observe(this.querySelector('table')!);

    // 底部的條只在看得到時段表、又還沒捲到原本的按鈕時出現
    const watch = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === this) this.#inView = e.isIntersecting;
        else this.#ctaInView = e.isIntersecting;
      }
      this.#updateBar();
    });
    watch.observe(this);
    const inlineCta = this.querySelector('[data-cta]');
    if (inlineCta) watch.observe(inlineCta);
    this.querySelector('[data-edit]')?.addEventListener('click', () => {
      this.collapsed = false;
      this.scrollIntoView({ block: 'start' });
      this.querySelector<HTMLElement>('.slot[aria-pressed="true"]')?.focus({ preventScroll: true });
    });

    const dateInput = this.querySelector<HTMLInputElement>('[data-date-input]');
    if (dateInput) {
      dateInput.min = this.#dates[0];
      dateInput.addEventListener('change', () => {
        if (dateInput.value && dateInput.validity.valid) this.#load(dateInput.value);
      });
    }

    this.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const slot = target.closest<HTMLButtonElement>('.slot');
      if (slot) return this.#toggle(slot);
      const allDay = target.closest<HTMLElement>('[data-all-day]');
      if (allDay) this.#selectAllDay(allDay.dataset.space!);
    });

    const requested = params.get('date');
    const start = isForm && requested && requested >= this.#dates[0] ? requested : this.#dates[0];
    this.#loading = this.#load(start);

    // 已經在首頁選好了，就直接填資料。小卡先寫上網址帶來的內容，不等時段載入
    const space = params.get('space') ?? '';
    const wanted = this.#slotsOf(space).map((b) => b.dataset.start!).filter((s) => params.get('slots')?.split(',').includes(s));
    if (isForm && wanted.length > 0) {
      this.#writeSelection(this.#selectionOf(space, wanted));
      this.collapsed = true;
    }
    this.#loading.then(() => {
      if (!isForm) return;
      this.#restore(space, params.get('slots'));
      // 載入後發現那格已經沒了，就展開讓人重選
      if (!this.selection) this.collapsed = false;
    });
  }

  /** 手機上把時段表收成一張小卡；寬螢幕樣式不受影響 */
  get collapsed() {
    return this.hasAttribute('data-collapsed');
  }
  set collapsed(on: boolean) {
    this.toggleAttribute('data-collapsed', on);
    this.#updateBar();
  }

  #updateBar() {
    const shown = this.#slots.size > 0 && this.#inView && !this.#ctaInView && !this.collapsed;
    this.toggleAttribute('data-bar-shown', shown);
    this.querySelector<HTMLElement>('[data-bar]')!.inert = !shown;
  }

  /** 連著的時段寫成一段時間，不連著就逐一列出 */
  #timeText(spaceId: string, slots: string[]) {
    const picked = this.#slotsOf(spaceId).filter((b) => slots.includes(b.dataset.start!));
    const joined = picked.every((b, i) => i === 0 || picked[i - 1].dataset.end === b.dataset.start);
    return joined ? `${picked[0].dataset.start}–${picked.at(-1)!.dataset.end}` : slots.join('、');
  }

  get selection(): SlotSelection | null {
    if (this.#slots.size === 0) return null;
    return this.#selectionOf(this.#spaceId, [...this.#slots].sort());
  }

  get #sampleWeek() {
    return 'sampleWeek' in this.dataset;
  }

  /** 選好的時段寫成文字，給畫面和送出後的明細用 */
  describe({ date, spaceId, slots }: SlotSelection) {
    const day = describeDay(date);
    return { day: this.#sampleWeek ? `開幕後的${day.weekday}` : day.full, time: this.#timeText(spaceId, slots) };
  }

  #selectionOf(spaceId: string, slots: string[]): SlotSelection {
    return {
      date: this.#date,
      spaceId,
      spaceName: this.#slotsOf(spaceId)[0].dataset.spaceName!,
      slots,
      price: quoteSlots(slots.length).price,
    };
  }

  /** 把選好的時段寫到小卡和底部的條 */
  #writeSelection(selection: SlotSelection) {
    const { spaceName, price } = selection;
    const { day, time } = this.describe(selection);
    const fill = (key: string, text: string) => this.#all(`[data-${key}-text]`).forEach((el) => (el.textContent = text));
    fill('day', day);
    fill('time', time);
    fill('space', spaceName);
    this.#all('[data-price-text]').forEach((el) => setPrice(el, price));
  }

  /** 這週最近的一個空時段；那天全滿就往後一天找，同時間以美甲座優先 */
  async nearest(): Promise<NearestSlot | null> {
    for (const [daysAhead, date] of this.#dates.entries()) {
      const { spaces } = await (this.#known.get(date) ?? this.#fetch(date));
      const open = spaces.flatMap(({ id, slots }) =>
        slots.filter((s) => s.status === 'open').map((s) => ({ spaceId: id, start: s.start })),
      );
      const rank = (s: { spaceId: string; start: string }) => `${s.start} ${s.spaceId.startsWith('nail') ? 0 : 1} ${s.spaceId}`;
      const first = open.sort((a, b) => (rank(a) < rank(b) ? -1 : 1))[0];
      if (!first) continue;
      const when = this.#sampleWeek ? '搶先約' : (['明天', '後天'][daysAhead] ?? describeDay(date).md);
      return { date, when, ...first, spaceName: this.#slotsOf(first.spaceId)[0]?.dataset.spaceName ?? '' };
    }
    return null;
  }

  /** 切到那一天並選好那一格 */
  async pick({ date, spaceId, start }: NearestSlot) {
    if (date !== this.#date) this.#loading = this.#load(date);
    await this.#loading;
    this.#clear();
    this.#restore(spaceId, start);
  }

  #fetch(date: string) {
    const request = getAvailability(this.dataset.location!, date);
    this.#known.set(date, request);
    return request;
  }

  async #load(date: string) {
    const id = ++this.#request;
    this.#date = date;
    this.#clear();
    this.#all('[data-day]').forEach((b, i) =>
      b.setAttribute('aria-pressed', String(this.#dates[i] === date)),
    );
    const { full, weekday } = describeDay(date);
    this.querySelector('[data-date-label]')!.textContent = this.#sampleWeek ? `開幕後的${weekday}` : full;
    const dateInput = this.querySelector<HTMLInputElement>('[data-date-input]');
    if (dateInput) dateInput.value = date;
    this.#all<HTMLButtonElement>('.slot').forEach((s) => this.#paint(s, 'loading'));

    const error = this.querySelector<HTMLElement>('[data-error]')!;
    error.hidden = true;
    try {
      const data = await this.#fetch(date);
      if (id === this.#request) this.#render(data);
    } catch (e) {
      if (id !== this.#request) return;
      error.textContent = `時段載入失敗。${(e as Error).message}`;
      error.hidden = false;
    }
  }

  #render(data: Availability) {
    let shade = [...data.date].reduce((sum, c) => sum + c.charCodeAt(0), 0);
    for (const space of data.spaces) {
      const buttons = this.#slotsOf(space.id);
      for (const slot of space.slots) {
        const button = buttons.find((b) => b.dataset.start === slot.start);
        if (!button) continue;
        // 每次換 3 色，讓相鄰的甲片不會同色
        button.style.setProperty('--shade', `var(--nail-${SHADES[(shade += 3) % SHADES.length]})`);
        this.#paint(button, slot.status);
      }
      const allDay = this.querySelector<HTMLButtonElement>(`[data-all-day][data-space="${space.id}"]`);
      if (allDay) allDay.disabled = space.slots.some((s) => s.status !== 'open');
    }
  }

  #paint(button: HTMLButtonElement, state: 'loading' | 'open' | 'booked') {
    const pressed = button.getAttribute('aria-pressed') === 'true';
    const space = button.dataset.spaceName;
    const status = { loading: '載入中', open: pressed ? '已選' : '可預約', booked: '已被預約' }[state];
    button.dataset.state = state;
    button.disabled = state !== 'open';
    button.setAttribute('aria-label', `${space} ${button.dataset.start} 到 ${button.dataset.end}，${status}`);
    button.querySelector('[data-slot-label]')!.textContent = state === 'open' && pressed ? '已選' : '';
  }

  #toggle(button: HTMLButtonElement) {
    const spaceId = button.dataset.space!;
    // 一筆預約只對應一個位置，換位置就重新選
    if (spaceId !== this.#spaceId) this.#clear();
    this.#spaceId = spaceId;
    this.#set(button, !this.#slots.has(button.dataset.start!));
    this.#update();
  }

  #selectAllDay(spaceId: string) {
    this.#clear();
    this.#spaceId = spaceId;
    this.#slotsOf(spaceId).filter(isOpen).forEach((b) => this.#set(b, true));
    this.#update();
  }

  #restore(spaceId: string | null, slots: string | null) {
    const wanted = slots?.split(',') ?? [];
    const buttons = this.#slotsOf(spaceId ?? '').filter((b) => isOpen(b) && wanted.includes(b.dataset.start!));
    if (buttons.length === 0) return;
    this.#spaceId = spaceId!;
    buttons.forEach((b) => this.#set(b, true));
    this.#update();
  }

  #set(button: HTMLButtonElement, on: boolean) {
    if (on) this.#slots.add(button.dataset.start!);
    else this.#slots.delete(button.dataset.start!);
    button.setAttribute('aria-pressed', String(on));
    this.#paint(button, 'open');
  }

  #clear() {
    this.#all<HTMLButtonElement>('.slot[aria-pressed="true"]').forEach((b) => this.#set(b, false));
    this.#slots.clear();
    this.#update();
  }

  #update() {
    const summary = this.querySelector<HTMLElement>('[data-summary]')!;
    const cta = this.querySelector<HTMLAnchorElement>('[data-cta]');
    const selection = this.selection;

    if (!selection) {
      summary.textContent = '點一個空的時段，馬上看到價格。';
    } else {
      const { plan, saved } = quoteSlots(selection.slots.length);
      const price = document.createElement('span');
      price.className = 'price num-lg text-[3.25rem] text-ink';
      setPrice(price, selection.price);
      const detail = document.createElement('span');
      detail.className = 'mt-3 block';
      detail.textContent =
        `${this.describe(selection).day}，${selection.spaceName}，${selection.slots.length} 個時段` +
        (saved > 0 ? `。改用${planById(plan).name}計價，省 ${ntd(saved)}` : '');
      summary.replaceChildren(price, detail);
    }
    if (selection) this.#writeSelection(selection);
    this.#updateBar();
    if (cta) {
      cta.hidden = !selection;
      if (selection) {
        const query = new URLSearchParams({
          date: selection.date,
          space: selection.spaceId,
          slots: selection.slots.join(','),
        });
        cta.href = `${this.dataset.bookingUrl}?${query}`;
        this.querySelector<HTMLAnchorElement>('a[data-bar-go]')!.href = cta.href;
      }
    }
    this.dispatchEvent(new CustomEvent('slotchange', { bubbles: true, detail: selection }));
  }

  #slotsOf(spaceId: string) {
    return this.#all<HTMLButtonElement>('.slot').filter((b) => b.dataset.space === spaceId);
  }

  #all<T extends HTMLElement = HTMLElement>(selector: string) {
    return [...this.querySelectorAll<T>(selector)];
  }
}

customElements.define('slot-board', SlotBoard);

export type { SlotBoard };

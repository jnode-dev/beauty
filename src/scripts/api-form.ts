import { ApiError, submit, type EndpointName, type Endpoints } from '../lib/api';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * 頁面可以監聽 form 的兩個事件：
 * "collect"：補上額外欄位、錯誤或明細（例如預約頁的時段）。
 * "reject"：有欄位沒過，detail 是各欄錯誤；在捲到第一個錯誤之前觸發，可先展開收起來的區塊。
 */
export interface CollectDetail {
  payload: Record<string, unknown>;
  errors: Record<string, string>;
  /** 送出後顯示的明細。typed 是使用者自己打的字 */
  recap: { label: string; value: string; typed?: boolean }[];
}

function messageFor(control: Control): string {
  const { validity } = control;
  const label = control.dataset.label ?? '這個欄位';
  if (validity.valueMissing) {
    if (control.dataset.missing) return control.dataset.missing;
    const verb = control instanceof HTMLSelectElement || control.type === 'date' ? '選擇' : '填寫';
    return `請${verb}${/^[A-Za-z]/.test(label) ? ' ' : ''}${label}。`;
  }
  if (validity.typeMismatch) return 'Email 格式不正確，例如 name@example.com。';
  if (validity.patternMismatch) return '電話格式不正確，例如 0912-345-678。';
  if (validity.rangeUnderflow) return '日期要在明天以後。';
  return control.validationMessage;
}

function controlsOf(form: HTMLFormElement): Control[] {
  return [...form.elements].filter(
    (el): el is Control =>
      (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) &&
      el.name !== '' &&
      !el.matches(':disabled'),
  );
}

function showError(form: HTMLFormElement, name: string, message: string) {
  const field = form.querySelector<HTMLElement>(`[data-field="${name}"]`);
  const slot = field?.querySelector<HTMLElement>('[data-field-error]');
  if (!field || !slot) return;
  slot.textContent = message;
  slot.hidden = message === '';
  field
    .querySelectorAll(`[name="${name}"]`)
    .forEach((c) => (message ? c.setAttribute('aria-invalid', 'true') : c.removeAttribute('aria-invalid')));
}

/** 欄位在明細裡的內容；沒有標籤或沒填就不列 */
function recapOf(controls: Control[]): CollectDetail['recap'] {
  const rows = new Map<string, CollectDetail['recap'][number]>();
  for (const control of controls) {
    const { label, text } = control.dataset;
    if (!label || control.name === 'consent') continue;
    const option = control instanceof HTMLSelectElement ? control.selectedOptions[0]?.text : undefined;
    const isCheckbox = control instanceof HTMLInputElement && control.type === 'checkbox';
    if (isCheckbox ? !control.checked : control.value.trim() === '') continue;
    const [year, month, day] = control.type === 'date' ? control.value.split('-').map(Number) : [];
    const date = year ? `${year} 年 ${month} 月 ${day} 日` : undefined;
    const value = text ?? option ?? date ?? (isCheckbox ? control.closest('label')!.textContent!.trim() : control.value.trim());
    const row = rows.get(control.name);
    if (row) row.value += `、${value}`;
    else rows.set(control.name, { label, value, typed: !text && !option && !date && !isCheckbox });
  }
  return [...rows.values()];
}

function showRecap(list: HTMLElement, recap: CollectDetail['recap']) {
  list.replaceChildren(
    ...recap.map(({ label, value, typed }) => {
      const row = document.createElement('div');
      row.className = 'grid grid-cols-[6rem_1fr] gap-x-4 py-3.5';
      const term = document.createElement('dt');
      term.className = 'text-soft';
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      if (typed) detail.className = 'typed whitespace-pre-line';
      row.append(term, detail);
      return row;
    }),
  );
}

/** 比畫面高的區塊對齊上緣，其他的置中 */
const scrollToBlock = (el: HTMLElement) =>
  el.scrollIntoView({ block: el.offsetHeight > innerHeight * 0.8 ? 'start' : 'center' });

function collect(form: HTMLFormElement): CollectDetail {
  const payload: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  for (const control of controlsOf(form)) {
    const { name } = control;
    if (!control.validity.valid) errors[name] ??= messageFor(control);

    if (control instanceof HTMLInputElement && control.type === 'checkbox') {
      if (name === 'consent') payload.consent = control.checked;
      else {
        const list = (payload[name] ??= []) as string[];
        if (control.checked) list.push(control.value);
      }
    } else if (control instanceof HTMLInputElement && control.type === 'radio') {
      if (control.checked) payload[name] = control.value;
    } else if (control.value.trim() !== '') {
      payload[name] = control.value.trim();
    }
  }
  const detail = { payload, errors, recap: recapOf(controlsOf(form)) };
  form.dispatchEvent(new CustomEvent<CollectDetail>('collect', { detail }));
  return detail;
}

function focusFirstError(form: HTMLFormElement, errors: Record<string, string>) {
  form.dispatchEvent(new CustomEvent<Record<string, string>>('reject', { detail: errors }));
  const fields = [...form.querySelectorAll<HTMLElement>('[data-field]')];
  const first = fields.find((f) => errors[f.dataset.field!]);
  if (!first) return;
  const control = first.querySelector<HTMLElement>('input:enabled, select:enabled, textarea:enabled, button:enabled');
  control?.focus({ preventScroll: true });
  scrollToBlock(first); // 時段表比畫面高，錯誤寫在最上面
}

document.querySelectorAll<HTMLFormElement>('form[data-endpoint]').forEach((form) => {
  const shell = form.closest<HTMLElement>('[data-form-shell]')!;
  const done = shell.querySelector<HTMLElement>('[data-form-done]')!;
  const formError = form.querySelector<HTMLElement>('[data-form-error]')!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const buttonLabel = button.textContent;

  // 改正欄位後立刻清掉該欄的錯誤
  form.addEventListener('input', (e) => {
    const control = e.target as Control;
    if (control.name && control.getAttribute('aria-invalid') && control.validity.valid) {
      showError(form, control.name, '');
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    formError.hidden = true;
    const { payload, errors, recap } = collect(form);
    form.querySelectorAll<HTMLElement>('[data-field]').forEach((f) => {
      showError(form, f.dataset.field!, errors[f.dataset.field!] ?? '');
    });
    if (Object.keys(errors).length > 0) return focusFirstError(form, errors);

    button.disabled = true;
    button.textContent = '送出中…';
    try {
      const endpoint = form.dataset.endpoint as EndpointName;
      const result = await submit(endpoint, payload as unknown as Endpoints[typeof endpoint]);
      const reference = done.querySelector<HTMLElement>('[data-reference]')!;
      reference.hidden = result.reference === null;
      reference.querySelector('strong')!.textContent = result.reference;
      showRecap(done.querySelector<HTMLElement>('[data-recap]')!, recap);
      form.hidden = true;
      done.hidden = false;
      done.querySelector<HTMLElement>('h3')!.focus({ preventScroll: true });
      scrollToBlock(done);
    } catch (err) {
      const fields = err instanceof ApiError ? err.fields : {};
      Object.entries(fields).forEach(([name, message]) => showError(form, name, message));
      formError.textContent = err instanceof ApiError ? err.message : '送出失敗，請稍後再試一次。';
      formError.hidden = false;
      focusFirstError(form, fields);
    } finally {
      button.disabled = false;
      button.textContent = buttonLabel;
    }
  });

  done.querySelector('[data-form-again]')!.addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    form.querySelector<HTMLElement>('input, select, textarea')?.focus();
  });
});

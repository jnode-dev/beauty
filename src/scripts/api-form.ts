import { ApiError, submit, type EndpointName, type Endpoints } from '../lib/api';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/**
 * 頁面可以監聽 form 的兩個事件：
 * "collect"：補上額外欄位或錯誤（例如預約頁的時段）。
 * "reject"：有欄位沒過，detail 是各欄錯誤；在捲到第一個錯誤之前觸發，可先展開收起來的區塊。
 */
export interface CollectDetail {
  payload: Record<string, unknown>;
  errors: Record<string, string>;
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
  const detail = { payload, errors };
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
  // 比畫面高的欄位（例如時段表）對齊上緣，才看得到寫在最上面的錯誤
  first.scrollIntoView({ block: first.offsetHeight > innerHeight * 0.8 ? 'start' : 'center' });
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
    const { payload, errors } = collect(form);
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
      form.hidden = true;
      done.hidden = false;
      done.querySelector<HTMLElement>('h3')!.focus({ preventScroll: true });
      done.scrollIntoView({ block: 'center' });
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

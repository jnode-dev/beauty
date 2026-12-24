/** 更新 .price 元素：小字 NT$ 加上數字。標記與 Price.astro 相同 */
export function setPrice(el: Element, value: number) {
  const unit = document.createElement('small');
  unit.textContent = 'NT$';
  const number = document.createElement('b');
  number.textContent = (value < 0 ? '−' : '') + Math.abs(Math.round(value)).toLocaleString('en-US');
  el.replaceChildren(unit, number);
}

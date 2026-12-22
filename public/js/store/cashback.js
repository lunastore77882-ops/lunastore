import { $, money } from './utils.js';
import { state } from './state.js';
import { cartTotals, roundMoney } from './pricing.js';

export function renderCashback({ balance, maxCashback, cashbackUsed }) {
  const box = $('#cashbackBox');
  box.hidden = !(state.store.settings.cashbackEnabled && state.user);
  if (box.hidden) return;

  $('#cashbackBalance').textContent = money(balance);
  const toggle = $('#useCashback');
  toggle.disabled = maxCashback <= 0;
  toggle.checked = state.useCashback && !toggle.disabled;
  $('#cashbackFields').hidden = !toggle.checked;

  const input = $('#cashbackAmount');
  input.max = maxCashback.toFixed(2);
  // Yazı zamanı istifadəçinin daxil etdiyi mətnə toxunulmur.
  if (document.activeElement !== input) input.value = cashbackUsed.toFixed(2);
  $('#cashbackHint').textContent = `Maksimum ${money(maxCashback)} istifadə edə bilərsiniz`;
}

export function initCashback(onChange) {
  $('#useCashback').addEventListener('change', event => {
    state.useCashback = event.target.checked;
    state.cashbackAmount = null;
    onChange();
  });
  const input = $('#cashbackAmount');
  input.addEventListener('input', () => {
    state.cashbackAmount = roundMoney(Math.max(Number(input.value) || 0, 0));
    onChange();
  });
  input.addEventListener('blur', () => {
    const { cashbackUsed, maxCashback } = cartTotals();
    if (state.cashbackAmount !== null && state.cashbackAmount >= maxCashback) state.cashbackAmount = null;
    input.value = cashbackUsed.toFixed(2);
  });
}

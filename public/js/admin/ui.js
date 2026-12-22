import { state, refresh } from './state.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ENTITIES[char]);
export const money = value => `${Number(value || 0).toFixed(2)} ${state.data?.settings.currencySymbol || '₼'}`;
export const renderIcons = () => window.lucide?.createIcons();
export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const formatDate = value => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = number => String(number).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
};

export const emptyState = message => `<div class="empty">${esc(message)}</div>`;

export function toast(message, type = 'success') {
  const box = $('#toasts');
  const item = document.createElement('div');
  item.className = `toast toast-${type}`;
  item.innerHTML = `<i data-lucide="${type === 'error' ? 'circle-alert' : 'circle-check'}"></i><span></span>`;
  item.lastElementChild.textContent = message;
  box.append(item);
  // Popover yenidən açılır ki, bildiriş açıq dialoqun da üstündə görünsün.
  if (box.showPopover) {
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
  }
  renderIcons();
  setTimeout(() => {
    item.classList.add('is-leaving');
    setTimeout(() => {
      item.remove();
      if (!box.children.length && box.matches(':popover-open')) box.hidePopover();
    }, 300);
  }, type === 'error' ? 5000 : 3000);
}

export function confirmDialog({ title, message, confirmText = 'Sil' }) {
  const dialog = $('#confirmDialog');
  $('#confirmTitle').textContent = title;
  $('#confirmMessage').textContent = message;
  $('#confirmOk').textContent = confirmText;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

export function setFormError(form, message = '') {
  const label = $('.form-error', form);
  label.textContent = message;
  label.hidden = !message;
  if (message) label.scrollIntoView({ block: 'nearest' });
}

export async function withBusy(button, task) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await task();
  } finally {
    button.disabled = false;
  }
}

// Serverdə dəyişiklik edir, siyahıları yeniləyir və nəticəni bildirir.
export async function mutate(task, success) {
  try {
    await task();
    await refresh();
    if (success) toast(success);
    return true;
  } catch (error) {
    toast(error.message, 'error');
    await refresh().catch(() => {});
    return false;
  }
}

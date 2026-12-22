import { api, uploadImage } from '../api.js';
import { refresh, state } from '../state.js';
import { $, $$, esc, reducedMotion, renderIcons, toast, withBusy } from '../ui.js';

const DEFAULTS = { logo: '/logo-web.png', favicon: '/logo-web.png', primaryColor: '#1c1917', accentColor: '#e11d48' };

let dirty = false;
let paymentMethods = [];

const form = () => $('#settingsForm');
const controls = () => [...form().elements].filter(el => el.name);

function setDirty(value) {
  dirty = value;
  $('.save-bar').classList.toggle('is-dirty', value);
  $('#dirtyLabel').textContent = value ? 'Yadda saxlanılmamış dəyişiklik var' : 'Dəyişiklik yoxdur';
  $('#settingsReset').disabled = !value;
}

function syncPreviews() {
  $$('[data-image-field]').forEach(box => {
    $('img', box).src = form().elements[box.dataset.imageField].value;
  });
  $$('.color-field').forEach(label => { $('code', label).textContent = $('input', label).value; });
  form().elements.cashbackPercent.disabled = !form().elements.cashbackEnabled.checked;
}

function renderPayments() {
  $('#paymentList').innerHTML = paymentMethods.map((method, index) => `
    <li class="payment-chip">${esc(method)}
      <button type="button" data-remove-payment="${index}" aria-label="${esc(method)} sil"><i data-lucide="x"></i></button>
    </li>`).join('');
  renderIcons();
}

function addPayment() {
  const input = $('#paymentInput');
  const value = input.value.trim();
  if (!value) return;
  if (!paymentMethods.includes(value)) {
    paymentMethods.push(value);
    renderPayments();
    setDirty(true);
  }
  input.value = '';
}

function fill(settings) {
  for (const control of controls()) {
    if (control.type === 'checkbox') control.checked = !!settings[control.name];
    else control.value = settings[control.name] ?? '';
  }
  paymentMethods = [...settings.paymentMethods];
  renderPayments();
  syncPreviews();
  setDirty(false);
}

function applyBrand(settings) {
  $$('[data-brand-name]').forEach(el => { el.textContent = settings.storeName; });
  $$('[data-brand-logo]').forEach(el => { el.src = settings.logo; });
  $('link[rel="icon"]').href = settings.favicon;
  $('#themeCss').href = `/theme.css?v=${Date.now()}`;
  document.title = `${settings.storeName} — Admin Panel`;
}

export function render({ settings, currencies }) {
  const select = form().elements.currency;
  if (!select.options.length) {
    select.innerHTML = Object.entries(currencies).map(([code, symbol]) => `<option value="${code}">${code} (${symbol})</option>`).join('');
  }
  $('#maintenanceChip').hidden = !settings.maintenanceMode;
  // Yazılan, amma saxlanmamış mətn arxa fonda yenilənmə ilə silinməməlidir.
  if (!dirty) fill(settings);
}

async function save(event) {
  event.preventDefault();
  addPayment();
  const invalid = controls().find(control => !control.checkValidity());
  if (invalid) {
    invalid.reportValidity();
    return;
  }
  await withBusy($('#settingsSave'), async () => {
    const body = Object.fromEntries(controls().map(control =>
      [control.name, control.type === 'checkbox' ? control.checked : control.value]));
    body.paymentMethods = paymentMethods;
    try {
      const saved = await api('/api/admin/settings', { method: 'PUT', body });
      setDirty(false);
      applyBrand(saved);
      toast('Parametrlər yadda saxlanıldı');
      await refresh();
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

function initImageField(box) {
  const name = box.dataset.imageField;
  const input = $('input[type="file"]', box);
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      form().elements[name].value = await uploadImage(file);
      syncPreviews();
      setDirty(true);
      toast('Şəkil yükləndi. Tətbiq etmək üçün yadda saxlayın.');
    } catch (error) {
      toast(error.message, 'error');
    }
    input.value = '';
  });
  $('[data-reset-image]', box).addEventListener('click', () => {
    form().elements[name].value = DEFAULTS[name];
    syncPreviews();
    setDirty(true);
  });
}

export function init() {
  form().addEventListener('submit', save);
  form().addEventListener('input', event => {
    if (!event.target.name) return;
    syncPreviews();
    setDirty(true);
  });
  window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });
  $('#settingsReset').addEventListener('click', () => fill(state.data.settings));
  $$('[data-image-field]').forEach(initImageField);

  $('#paymentAdd').addEventListener('click', addPayment);
  $('#paymentInput').addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    addPayment();
  });
  $('#paymentList').addEventListener('click', event => {
    const button = event.target.closest('[data-remove-payment]');
    if (!button) return;
    paymentMethods.splice(Number(button.dataset.removePayment), 1);
    renderPayments();
    setDirty(true);
  });

  $('#resetColors').addEventListener('click', () => {
    form().elements.primaryColor.value = DEFAULTS.primaryColor;
    form().elements.accentColor.value = DEFAULTS.accentColor;
    syncPreviews();
    setDirty(true);
  });

  $('#settingsChips').addEventListener('click', event => {
    const section = event.target.closest('[data-section]')?.dataset.section;
    if (section) document.getElementById(section).scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
  });
}

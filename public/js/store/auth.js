import { $, $$, displayName, postJSON } from './utils.js';
import { state } from './state.js';
import { closeLayer, openLayer } from './layers.js';
import { showToast } from './toast.js';
import { fadeIn, shake } from './animations.js';
import { renderAuthArea } from './header.js';
import { renderSummary } from './cart.js';

let mode = 'login';

export const openAuth = () => openLayer('authLayer');

export function setAuthMode(next) {
  mode = next;
  const register = mode === 'register';
  $('#authSwitch').dataset.index = register ? 1 : 0;
  $$('#authSwitch button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  $('#authNames').hidden = !register;
  $('#authEmail').hidden = !register;
  const phone = $('#authPhone');
  const label = register ? 'Telefon nömrəsi' : 'Telefon və ya e-poçt';
  phone.type = register ? 'tel' : 'text';
  phone.autocomplete = register ? 'tel' : 'username';
  phone.placeholder = label;
  phone.setAttribute('aria-label', label);
  $('#authPass').autocomplete = register ? 'new-password' : 'current-password';
  $('#authError').hidden = true;
  if (register) fadeIn('#authNames > *');
}

function showError(message) {
  const label = $('#authError');
  label.textContent = message;
  label.hidden = false;
  shake($('#authLayer form'));
}

async function handleSubmit(event) {
  event.preventDefault();
  $('#authError').hidden = true;
  const button = $('button[type="submit"]', event.target);
  button.disabled = true;
  try {
    const { ok, data } = await postJSON(mode === 'login' ? '/api/login' : '/api/register', {
      name: $('#authName').value,
      surname: $('#authSurname').value,
      login: $('#authPhone').value,
      phone: $('#authPhone').value,
      email: mode === 'register' ? $('#authEmail').value : '',
      password: $('#authPass').value
    });
    if (!ok) return showError(data.error);
    state.user = data.user;
    renderAuthArea();
    renderSummary();
    closeLayer('authLayer');
    showToast(`Xoş gəldiniz, ${displayName(state.user)}!`);
  } catch {
    showError('Server ilə əlaqə qurulmadı');
  } finally {
    button.disabled = false;
  }
}

export function initAuth() {
  $('#authLayer form').addEventListener('submit', handleSubmit);
}

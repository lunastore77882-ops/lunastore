import { api, setUnauthorizedHandler } from './api.js';
import { onData, refresh } from './state.js';
import { $, $$, renderIcons, setFormError, toast, withBusy } from './ui.js';
import { initShell } from './shell.js';
import * as dashboard from './views/dashboard.js';
import * as products from './views/products.js';
import * as orders from './views/orders.js';
import * as categories from './views/categories.js';
import * as banners from './views/banners.js';
import * as users from './views/users.js';
import * as settings from './views/settings.js';

const views = [dashboard, products, orders, categories, banners, users, settings];
const actions = Object.assign({}, ...views.map(view => view.actions));
let started = false;

function showLogin() {
  $$('dialog[open]').forEach(dialog => dialog.close());
  $('#app').hidden = true;
  $('#loginBox').hidden = false;
  renderIcons();
}

async function startPanel() {
  $('#loginBox').hidden = true;
  $('#app').hidden = false;
  if (!started) {
    started = true;
    views.forEach(view => {
      view.init?.();
      if (view.render) onData(view.render);
    });
    onData(renderIcons);
    initShell(() => refresh().catch(error => toast(error.message, 'error')));
  }
  try {
    await refresh();
  } catch (error) {
    toast(error.message, 'error');
  }
  renderIcons();
}

async function login(event) {
  event.preventDefault();
  const form = event.target;
  setFormError(form);
  await withBusy($('button[type="submit"]', form), async () => {
    try {
      await api('/api/admin/login', {
        method: 'POST',
        body: { login: form.elements.login.value, password: form.elements.password.value }
      });
      form.reset();
      await startPanel();
    } catch (error) {
      setFormError(form, error.message);
    }
  });
}

async function init() {
  setUnauthorizedHandler(showLogin);
  $('#loginForm').addEventListener('submit', login);
  $('#logoutButton').addEventListener('click', async () => {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
    location.reload();
  });
  document.addEventListener('click', event => {
    if (event.target.closest('[data-dialog-close]')) {
      event.target.closest('dialog').close();
      return;
    }
    const target = event.target.closest('[data-action]');
    if (target) actions[target.dataset.action]?.(target);
  });

  const status = await api('/api/admin/status').catch(() => ({ isAdmin: false }));
  if (status.isAdmin) await startPanel();
  else showLogin();
}

init();

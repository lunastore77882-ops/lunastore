import { api, setUnauthorizedHandler } from './api.js';
import { onData, refresh } from './state.js';
import { $, $$, esc, money, renderIcons, setFormError, toast, withBusy } from './ui.js';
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
const READ_KEY = 'luna-admin-read-orders';
let storedReadOrders = [];
try {
  storedReadOrders = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
  if (!Array.isArray(storedReadOrders)) storedReadOrders = [];
} catch {
  storedReadOrders = [];
}
const readOrders = new Set(storedReadOrders.map(Number).filter(Number.isFinite));
const knownOrderIds = new Set();
let notificationsInitialized = false;
let audioUnlocked = false;

function saveReadOrders() {
  localStorage.setItem(READ_KEY, JSON.stringify([...readOrders]));
}

function unlockNotificationAudio() {
  audioUnlocked = true;
  if (!window.__lunaAudioContext) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) window.__lunaAudioContext = new AudioContext();
  }
  window.__lunaAudioContext?.resume();
}

async function playNotificationSound() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const context = window.__lunaAudioContext || new AudioContext();
  window.__lunaAudioContext = context;
  if (context.state === 'suspended') await context.resume();

  const tones = [659.25, 783.99, 659.25, 987.77];
  const start = context.currentTime + 0.05;
  tones.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const toneStart = start + index * 0.55;
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, toneStart);
    gain.gain.setValueAtTime(0.0001, toneStart);
    gain.gain.exponentialRampToValueAtTime(0.32, toneStart + 0.04);
    gain.gain.setValueAtTime(0.32, toneStart + 0.38);
    gain.gain.exponentialRampToValueAtTime(0.0001, toneStart + 0.48);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(toneStart);
    oscillator.stop(toneStart + 0.5);
  });
}

function closeNotifications() {
  $('#notificationDropdown').hidden = true;
  $('#notificationButton').setAttribute('aria-expanded', 'false');
}

function markOrderRead(id) {
  readOrders.add(Number(id));
  saveReadOrders();
  renderNotifications(state.data);
}

function openOrderFromNotification(id) {
  markOrderRead(id);
  closeNotifications();
  $('#orderSearch').value = '';
  $('#orderFilter').value = '';
  location.hash = 'orders';
  setTimeout(() => {
    const card = document.getElementById(`order-${String(id).replace(/[^a-zA-Z0-9_-]/g, '')}`);
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (card) {
      card.animate([{ boxShadow: '0 0 0 4px rgb(var(--accent-300))' }, { boxShadow: '0 0 0 0 rgb(var(--accent-300))' }],
        { duration: 1800 });
    }
  }, 180);
}

function renderNotifications(data) {
  if (!data) return;
  const unread = data.orders
    .filter(order => order.status === 'Sifariş alındı' && !readOrders.has(Number(order.id)))
    .sort((a, b) => Number(b.id) - Number(a.id));
  const badgeCount = unread.length;

  const headerBadge = $('#notificationBadge');
  headerBadge.textContent = badgeCount > 99 ? '99+' : badgeCount;
  headerBadge.hidden = !badgeCount;

  const sidebarBadge = $('#pendingBadge');
  sidebarBadge.textContent = badgeCount;
  sidebarBadge.hidden = !badgeCount;

  $('#notificationList').innerHTML = unread.length ? unread.map(order => `
    <button type="button" class="notification-item" data-notification-order="${esc(order.id)}">
      <span class="flex items-center justify-between gap-3">
        <b>#${esc(order.id)} · ${esc(order.customerName || 'Müştəri')}</b>
        <b>${money(order.total)}</b>
      </span>
      <span class="block mt-1 text-xs text-stone-500">${esc(order.createdAt || '')}</span>
    </button>`).join('') : '<div class="p-4 text-sm text-stone-500">Yeni sifariş yoxdur.</div>';
  renderIcons();
}

function handleNotifications(data) {
  if (!notificationsInitialized) {
    notificationsInitialized = true;
    data.orders.forEach(order => knownOrderIds.add(Number(order.id)));
  } else {
    const newOrders = data.orders.filter(order =>
      order.status === 'Sifariş alındı' &&
      !knownOrderIds.has(Number(order.id))
    );
    newOrders.forEach(order => knownOrderIds.add(Number(order.id)));
    if (newOrders.length) {
      newOrders.forEach(order => readOrders.delete(Number(order.id)));
      saveReadOrders();
      if (audioUnlocked) playNotificationSound();
    }
  }
  data.orders.forEach(order => knownOrderIds.add(Number(order.id)));
  renderNotifications(data);
}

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
    onData(handleNotifications);
    onData(renderIcons);
    initShell(() => refresh().catch(error => toast(error.message, 'error')));
    if (!window.__lunaAdminPoll) {
      window.__lunaAdminPoll = window.setInterval(() => {
        if (!document.hidden) refresh().catch(() => {});
      }, 7000);
    }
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
  document.addEventListener('pointerdown', unlockNotificationAudio, { once: true });
  document.addEventListener('keydown', unlockNotificationAudio, { once: true });
  $('#notificationButton').addEventListener('click', () => {
    const dropdown = $('#notificationDropdown');
    const open = dropdown.hidden;
    dropdown.hidden = !open;
    $('#notificationButton').setAttribute('aria-expanded', String(open));
  });
  $('#notificationClose').addEventListener('click', closeNotifications);
  $('#logoutButton').addEventListener('click', async () => {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
    location.reload();
  });
  document.addEventListener('click', event => {
    const notificationOrder = event.target.closest('[data-notification-order]');
    if (notificationOrder) {
      openOrderFromNotification(notificationOrder.dataset.notificationOrder);
      return;
    }
    if (!event.target.closest('.notification-center')) closeNotifications();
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

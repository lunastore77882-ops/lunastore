import { esc, playTrackers, trackerTemplate } from './tracker.js';

const POLL_MS = 10000;
const { store: storeName, currency } = document.body.dataset;
const money = value => `${Number(value || 0).toFixed(2)} ${esc(currency)}`;
const content = document.getElementById('content');

// Hər sifarişdə avtomobilin ekranda göstərilən son mövqeyi.
const shownSteps = new Map();
let snapshot = '';
let firstRender = true;
let loading = false;

const reveal = () => (firstRender ? 'data-aos="fade-up"' : '');

const formatDate = value => {
  const date = new Date(value);
  const pad = number => String(number).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

function orderTemplate(order, cashbackEnabled) {
  const from = shownSteps.get(order.id) ?? 0;
  shownSteps.set(order.id, order.tracking.index);
  return `
    <article class="border border-stone-200 rounded-2xl p-3 sm:p-4 space-y-3">
      <div class="flex justify-between items-center gap-2">
        <span class="font-bold">Sifariş #${esc(order.id)}</span>
        <span class="px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700">${esc(order.tracking.steps[order.tracking.index].label)}</span>
      </div>
      ${trackerTemplate(order.tracking, from)}
      <div class="text-xs text-stone-500 break-words">${esc(order.createdAt)} • <b>${esc(order.deliveryType)}</b> — ${esc(order.address)}
        ${order.paymentMethod ? ` • ${esc(order.paymentMethod)}` : ''}</div>
      <ul class="text-sm space-y-1 pt-2 border-t text-stone-700">
        ${order.items.map(item => {
          const meta = [item.color, item.size].filter(Boolean).map(esc).join(', ');
          return `<li>${esc(item.name)} ${meta ? `(${meta})` : ''} — ${esc(item.qty)} ədəd × ${money(item.price)}</li>`;
        }).join('')}
      </ul>
      ${order.deliveryFee ? `<div class="text-xs text-stone-500">Çatdırılma haqqı: ${money(order.deliveryFee)}</div>` : ''}
      ${order.cashbackUsed ? `<div class="text-xs font-semibold text-emerald-600">Keşbeklə ödənilib: −${money(order.cashbackUsed)}</div>` : ''}
      <div class="flex flex-wrap justify-between gap-2 text-sm pt-2 border-t font-bold">
        <span>Cəmi: ${money(order.total)}</span>
        ${cashbackEnabled && order.cashbackEarned > 0
          ? `<span class="text-emerald-600">Keşbek: +${money(order.cashbackEarned)} ${order.cashbackCredited ? '(köçürüldü)' : '(gözlənilir)'}</span>`
          : ''}
      </div>
    </article>`;
}

function historyTemplate(history) {
  return `
    <section ${reveal()} class="bg-white rounded-3xl border p-3 sm:p-6 space-y-3 shadow-sm">
      <h2 class="text-lg font-bold flex items-center gap-2"><i data-lucide="history" class="w-5 h-5 text-rose-600"></i> Keşbek tarixçəsi</h2>
      <ul class="divide-y divide-stone-100 max-h-72 overflow-y-auto">
        ${history.map(entry => `
          <li class="flex items-center justify-between gap-3 py-2.5 text-sm">
            <div class="min-w-0">
              <div class="font-semibold">${entry.type === 'spend' ? 'Xərcləndi' : 'Qazanıldı'} — Sifariş #${esc(entry.orderId)}</div>
              <div class="text-xs text-stone-500">${formatDate(entry.createdAt)} • Balans: ${money(entry.balanceAfter)}</div>
            </div>
            <b class="whitespace-nowrap ${entry.type === 'spend' ? 'text-rose-600' : 'text-emerald-600'}">${entry.type === 'spend' ? '−' : '+'}${money(entry.amount)}</b>
          </li>`).join('')}
      </ul>
    </section>`;
}

function render({ user, orders, cashbackEnabled, cashbackHistory = [] }) {
  if (!user) {
    content.innerHTML = `<div class="bg-white rounded-3xl border p-10 text-center space-y-4 shadow-sm">
      <h2 class="text-xl font-bold">Şəxsi kabinetə daxil olmamısınız</h2>
      <a href="/" class="inline-block bg-rose-600 text-white px-6 py-2.5 rounded-full font-semibold">${esc(storeName)} Mağazasına keç</a>
    </div>`;
    return;
  }

  content.innerHTML = `
    <div ${reveal()} class="bg-gradient-to-br from-stone-900 via-stone-800 to-rose-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl">
      <div class="flex justify-between items-start">
        <div class="min-w-0">
          <div class="text-xs uppercase tracking-widest opacity-70 font-semibold">${esc(storeName)} ${cashbackEnabled ? 'Loyallıq' : 'Müştəri'} Kartı</div>
          <div class="text-2xl font-extrabold mt-2 break-words">${esc(user.fullName || user.name)}</div>
          <div class="font-mono tracking-widest mt-1 text-rose-300">${esc(user.cardNumber)}</div>
        </div>
        <i data-lucide="moon" class="w-8 h-8 shrink-0 text-rose-400"></i>
      </div>
      <div class="mt-8 flex flex-wrap justify-between items-end gap-3">
        <div class="text-sm opacity-90 min-w-0 break-words">${esc(user.phone)}${user.email ? `<br>${esc(user.email)}` : ''}</div>
        ${cashbackEnabled ? `<div class="text-right">
          <div class="text-xs opacity-70">Keşbek Balansı</div>
          <div class="text-3xl font-extrabold text-emerald-400">${money(user.cashbackBalance)}</div>
        </div>` : ''}
      </div>
    </div>

    <section ${reveal()} class="bg-white rounded-3xl border p-3 sm:p-6 space-y-4 shadow-sm">
      <h2 class="text-lg font-bold flex items-center gap-2"><i data-lucide="package" class="w-5 h-5 text-rose-600"></i> Sifarişlərim</h2>
      ${orders.length ? orders.map(order => orderTemplate(order, cashbackEnabled)).join('') : '<p class="text-sm text-stone-400">Hələ sifarişiniz yoxdur.</p>'}
    </section>

    ${cashbackEnabled && cashbackHistory.length ? historyTemplate(cashbackHistory) : ''}
  `;
}

async function load() {
  if (loading) return;
  loading = true;
  try {
    const res = await fetch('/api/me');
    if (!res.ok) throw new Error('Request failed');
    const data = await res.json();
    const next = JSON.stringify(data);
    if (next === snapshot) return;
    snapshot = next;
    render(data);
    window.lucide?.createIcons();
    if (firstRender) window.AOS?.init({ duration: 500, once: true });
    // İlk açılışda bölmənin görünmə animasiyası bitsin, sonra avtomobil yola düşsün.
    playTrackers(content, firstRender ? 450 : 0);
    firstRender = false;
  } catch {
    if (firstRender) content.innerHTML = '<p class="text-center text-red-600">Məlumatlar yüklənmədi. Səhifəni yeniləyin.</p>';
  } finally {
    loading = false;
  }
}

document.getElementById('logoutButton').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/';
});

// Status dəyişikliyi səhifə yenilənmədən görünsün: eyni brauzerdə dərhal, digər cihazlardan sorğu ilə.
if ('BroadcastChannel' in window) new BroadcastChannel('luna-store').addEventListener('message', load);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
setInterval(() => { if (!document.hidden) load(); }, POLL_MS);

load();

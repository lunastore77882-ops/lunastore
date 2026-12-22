import { $, emptyState, esc, money } from '../ui.js';

const LOW_STOCK = 5;

// Köhnə sifarişlərdə yalnız "gg.aa.iiii, ss:dd:ss" formatlı tarix var.
export function orderDate(order) {
  if (order.createdAtISO) return new Date(order.createdAtISO);
  const match = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(order.createdAt || '');
  return match ? new Date(match[3], match[2] - 1, match[1]) : null;
}

function statCard(icon, label, value) {
  return `
    <div class="card stat">
      <span class="stat-icon"><i data-lucide="${icon}"></i></span>
      <span class="text-xs font-semibold text-stone-500">${label}</span>
      <span class="stat-value">${value}</span>
    </div>`;
}

function renderChart(orders) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    return { key: date.toDateString(), label: `${date.getDate()}.${String(date.getMonth() + 1).padStart(2, '0')}`, total: 0 };
  });
  orders.forEach(order => {
    const day = days.find(d => d.key === orderDate(order)?.toDateString());
    if (day) day.total += order.total;
  });
  const max = Math.max(...days.map(d => d.total), 1);
  $('#salesChart').innerHTML = days.map(d => `
    <div class="chart-col" title="${d.label}: ${money(d.total)}">
      <span class="chart-value">${d.total ? Math.round(d.total) : ''}</span>
      <div class="chart-bar" style="height:${Math.round(d.total / max * 75)}%"></div>
      <span class="chart-label">${d.label}</span>
    </div>`).join('');
}

export function render({ orders, products, users }) {
  const completed = orders.filter(o => o.status === 'Çatdırıldı').reduce((sum, o) => sum + o.total, 0);
  const pending = orders.filter(o => o.status === 'Sifariş alındı').length;
  const lowStock = products.filter(p => p.stock <= LOW_STOCK).sort((a, b) => a.stock - b.stock);

  $('#statCards').innerHTML = [
    statCard('wallet', 'Tamamlanmış satış', money(completed)),
    statCard('shopping-bag', 'Cəmi sifariş', orders.length),
    statCard('clock', 'Gözləyən sifariş', pending),
    statCard('users', 'İstifadəçi', users.length)
  ].join('');

  const badge = $('#pendingBadge');
  badge.textContent = pending;
  badge.hidden = !pending;

  renderChart(orders);

  $('#lowStock').innerHTML = lowStock.length ? lowStock.slice(0, 6).map(p => `
    <li class="flex items-center justify-between gap-2 text-sm">
      <span class="truncate">${esc(p.name)}</span>
      <span class="chip ${p.stock > 0 ? 'chip-warn' : 'chip-off'}">${esc(p.stock)} ədəd</span>
    </li>`).join('') : '<li class="text-sm text-stone-400">Bütün məhsullarda kifayət qədər stok var.</li>';

  $('#recentOrders').innerHTML = orders.length ? orders.slice(-5).reverse().map(o => `
    <li class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
      <span><b>#${esc(o.id)}</b> ${esc(o.customerName)}</span>
      <span class="flex items-center gap-2"><span class="chip chip-muted">${esc(o.status)}</span><b>${money(o.total)}</b></span>
    </li>`).join('') : `<li>${emptyState('Hələ sifariş yoxdur.')}</li>`;
}

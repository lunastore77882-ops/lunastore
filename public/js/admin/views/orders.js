import { api } from '../api.js';
import { state } from '../state.js';
import { $, confirmDialog, emptyState, esc, money, mutate, renderIcons } from '../ui.js';

function itemTemplate(item) {
  const product = state.data.products.find(p => p.id === item.productId);
  const variant = product?.colorVariants?.find(v => v.color === item.color);
  const image = item.image || variant?.image || product?.image;
  return `
    <div class="flex items-center gap-3">
      ${image ? `<img src="${esc(image)}" alt="" loading="lazy" class="w-16 h-16 shrink-0 rounded-lg object-cover bg-stone-100" />`
        : '<div class="w-16 h-16 shrink-0 rounded-lg bg-stone-100 flex items-center justify-center text-center text-xs text-stone-500">Şəkil yoxdur</div>'}
      <div class="min-w-0">
        <div class="font-semibold break-words">${esc(item.name)}</div>
        ${item.color ? `<div class="text-xs text-stone-500">Rəng: ${esc(item.color)}</div>` : ''}
        ${item.size ? `<div class="text-xs text-stone-500">Ölçü: ${esc(item.size)}</div>` : ''}
        <div class="text-xs text-stone-600">${esc(item.qty)} ədəd × ${money(item.price)} = ${money(item.qty * item.price)}</div>
      </div>
    </div>`;
}

function orderTemplate(order) {
  const coords = order.mapCoords;
  return `
    <article id="order-${esc(order.id)}" class="card !p-4 space-y-2 text-sm" data-order-card="${esc(order.id)}">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div class="min-w-0">
          <b>#${esc(order.id)}</b> — ${esc(order.customerName)}
          <a href="tel:${esc(order.customerPhone)}" class="link !min-h-0 ml-1">${esc(order.customerPhone)}</a>
        </div>
        <div class="flex items-center justify-between gap-3">
          <b class="text-base">${money(order.total)}</b>
          <select data-order="${order.id}" class="field !w-44" aria-label="Sifariş #${esc(order.id)} statusu">
            ${order.tracking.steps.map(s => `<option value="${esc(s.value)}" ${order.status === s.value ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
          </select>
          <button type="button" class="icon-btn btn-delete" data-action="order-delete" data-id="${esc(order.id)}" aria-label="Sifariş #${esc(order.id)} sil"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
      <div class="text-xs text-stone-600 break-words">
        <b>${esc(order.deliveryType)}</b>: ${esc(order.address)}
        ${coords ? `<a href="https://maps.google.com/?q=${encodeURIComponent(coords.lat)},${encodeURIComponent(coords.lng)}" target="_blank" rel="noopener" class="link !min-h-0 ml-2">Xəritədə bax ↗</a>` : ''}
      </div>
      <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500">
        ${order.createdAt ? `<span>${esc(order.createdAt)}</span>` : ''}
        ${order.paymentMethod ? `<span>Ödəniş: <b>${esc(order.paymentMethod)}</b></span>` : ''}
        ${order.deliveryFee ? `<span>Çatdırılma haqqı: ${money(order.deliveryFee)}</span>` : ''}
        ${order.cashbackUsed ? `<span>Keşbeklə ödənilib: <b>${money(order.cashbackUsed)}</b></span>` : ''}
      </div>
      ${order.note ? `<div class="text-xs text-stone-600 break-words">Qeyd: ${esc(order.note)}</div>` : ''}
      <details class="border-t border-stone-100 pt-2" open>
        <summary class="cursor-pointer min-h-[32px] text-xs font-bold text-stone-500">Məhsullar (${order.items.length})</summary>
        <div class="space-y-2 pt-1">${order.items.map(itemTemplate).join('')}</div>
      </details>
    </article>`;
}

function renderList() {
  const query = $('#orderSearch').value.trim().toLowerCase();
  const status = $('#orderFilter').value;
  const list = state.data.orders.filter(o =>
    (!status || o.status === status) &&
    `${o.id} ${o.customerName} ${o.customerPhone}`.toLowerCase().includes(query)).reverse();

  $('#orderCount').textContent = `${list.length} sifariş`;
  $('#ordersList').innerHTML = list.length ? list.map(orderTemplate).join('') : emptyState('Sifariş tapılmadı.');
  renderIcons();
}

export function render({ orderStatuses }) {
  const filter = $('#orderFilter');
  if (filter.options.length <= 1) filter.insertAdjacentHTML('beforeend', orderStatuses.map(s => `<option>${esc(s)}</option>`).join(''));
  renderList();
}

export function init() {
  $('#orderFilter').innerHTML = '<option value="">Bütün statuslar</option>';
  $('#orderSearch').addEventListener('input', renderList);
  $('#orderFilter').addEventListener('change', renderList);
  $('#ordersList').addEventListener('change', event => {
    const id = event.target.dataset.order;
    if (!id) return;
    mutate(() => api(`/api/admin/orders/${id}/status`, { method: 'PATCH', body: { status: event.target.value } }), 'Sifariş statusu yeniləndi');
  });
}

export const actions = {
  'order-delete': async ({ dataset }) => {
    const order = state.data.orders.find(item => item.id === Number(dataset.id));
    if (!order) return;
    if (!await confirmDialog({
      title: 'Sifariş silinsin?',
      message: `Bu sifarişi silmək istədiyinizə əminsiniz? #${order.id}`
    })) return;
    await mutate(() => api(`/api/admin/orders/${order.id}`, { method: 'DELETE' }), 'Sifariş silindi');
  }
};

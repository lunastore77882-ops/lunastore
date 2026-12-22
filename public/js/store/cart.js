import { $, $$, esc, finalPrice, money, renderIcons } from './utils.js';
import { state, findProduct } from './state.js';
import { bump, fadeIn } from './animations.js';
import { duration, reducedMotion } from './motion.js';
import { openLayer } from './layers.js';
import { showToast } from './toast.js';
import { refreshMap } from './checkout.js';
import { cartTotals } from './pricing.js';
import { renderCashback } from './cashback.js';

const { gsap } = window;

function itemImage(item) {
  const product = findProduct(item.productId);
  return product?.colorVariants?.find(v => v.color === item.color)?.image || product?.image || '';
}

// Stok məhsul üzrədir: eyni məhsulun bütün rəng/ölçü sətirləri birlikdə sayılır.
const quantityInCart = productId => state.cart.reduce((sum, item) => sum + (item.productId === productId ? item.qty : 0), 0);
const stockOf = productId => Math.max(findProduct(productId)?.stock ?? 0, 0);
const atStockLimit = item => quantityInCart(item.productId) >= stockOf(item.productId);
const stockMessage = productId => `Stokda cəmi ${stockOf(productId)} ədəd var`;

const CART_KEY = 'luna-cart';

// Səbət səhifə yeniləndikdə (məs. parametrlər dəyişəndə) itməsin.
export function restoreCart() {
  let saved = [];
  try {
    saved = JSON.parse(sessionStorage.getItem(CART_KEY)) || [];
  } catch {
    sessionStorage.removeItem(CART_KEY);
  }
  state.cart = [];
  for (const item of saved) {
    const product = findProduct(item.productId);
    if (!product) continue;
    const qty = Math.min(item.qty, stockOf(product.id) - quantityInCart(product.id));
    if (qty > 0) state.cart.push({ ...item, qty, price: finalPrice(product) });
  }
}

export const clearSavedCart = () => sessionStorage.removeItem(CART_KEY);

export function renderSummary() {
  const { deliveryFee = 0, freeDeliveryThreshold = 0 } = state.store.settings;
  const totals = cartTotals();
  const { subtotal, delivering, free, fee } = totals;

  $('#cartSubtotal').textContent = money(subtotal);
  $('#cartDelivery').textContent = delivering && fee === 0 ? 'Pulsuz' : money(fee);
  $('#cartCashbackRow').hidden = totals.cashbackUsed <= 0;
  $('#cartCashbackUsed').textContent = `−${money(totals.cashbackUsed)}`;
  $('#cartTotal').textContent = money(totals.total);
  $('#cartEarnRow').hidden = totals.earned <= 0;
  $('#cartEarn').textContent = `+${money(totals.earned)}`;
  renderCashback(totals);

  const hint = $('#freeDeliveryHint');
  hint.hidden = !(delivering && deliveryFee > 0 && freeDeliveryThreshold > 0);
  hint.textContent = free
    ? 'Pulsuz çatdırılma qazandınız!'
    : `Pulsuz çatdırılmaya ${money(freeDeliveryThreshold - subtotal)} qaldı`;
}

export function renderPaymentOptions() {
  const methods = state.store.settings.paymentMethods ?? [];
  if (!methods.includes(state.payment)) state.payment = methods[0] ?? '';
  $('#paymentOptions').innerHTML = methods.map(method => `
    <label class="pay-option">
      <input type="radio" name="payment" value="${esc(method)}" ${method === state.payment ? 'checked' : ''} />
      <span>${esc(method)}</span>
    </label>`).join('');
}

// Sətirlər yenidən çəkilmir ki, +/- düymələrində fokus itməsin.
function syncRows() {
  $$('#cartItems .cart-item').forEach((row, index) => {
    const item = state.cart[index];
    $('.qty-value', row).textContent = item.qty;
    $('.line-total', row).textContent = money(item.price * item.qty);
    $('[data-delta="1"]', row).setAttribute('aria-disabled', atStockLimit(item));
    $('[data-delta="-1"]', row).setAttribute('aria-label', item.qty > 1 ? 'Sayı azalt' : 'Səbətdən sil');
    $('.stock-note', row).hidden = !atStockLimit(item);
  });
}

function refreshTotals() {
  $('#cartCount').textContent = state.cart.reduce((sum, item) => sum + item.qty, 0);
  renderSummary();
  if (state.store.products.length) sessionStorage.setItem(CART_KEY, JSON.stringify(state.cart));
}

export function renderCart() {
  $('#cartItems').innerHTML = state.cart.length ? state.cart.map((item, index) => {
    const meta = [item.color, item.size].filter(Boolean).join(' • ');
    return `
      <div class="cart-item flex gap-3 rounded-2xl border border-stone-200 p-2.5 text-sm">
        <img src="${esc(itemImage(item))}" alt="" class="w-16 h-20 shrink-0 rounded-xl object-cover bg-stone-100" />
        <div class="min-w-0 flex-1">
          <div class="flex items-start gap-1">
            <div class="min-w-0 flex-1">
              <div class="font-bold leading-snug">${esc(item.name)}</div>
              ${meta ? `<div class="text-xs text-rose-600 font-semibold">${esc(meta)}</div>` : ''}
              <div class="text-stone-500 text-xs mt-0.5">${money(item.price)} / ədəd</div>
            </div>
            <button type="button" data-action="remove-item" data-index="${index}" class="icon-btn !w-9 !h-9 !bg-transparent hover:!bg-red-50 text-red-500" aria-label="Sil">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </div>
          <div class="mt-2 flex items-center justify-between gap-2">
            <div class="qty-stepper" role="group" aria-label="${esc(item.name)} sayı">
              <button type="button" data-action="change-qty" data-index="${index}" data-delta="-1">−</button>
              <span class="qty-value" aria-live="polite"></span>
              <button type="button" data-action="change-qty" data-index="${index}" data-delta="1" aria-label="Sayı artır">+</button>
            </div>
            <strong class="line-total whitespace-nowrap"></strong>
          </div>
          <div class="stock-note mt-1 text-[11px] font-semibold text-amber-600">Stok limiti: ${stockOf(item.productId)} ədəd</div>
        </div>
      </div>`;
  }).join('') : `
    <div class="flex flex-col items-center gap-3 py-8 text-center">
      <span class="perk-icon"><i data-lucide="shopping-bag" class="w-5 h-5"></i></span>
      <p class="text-sm text-stone-400">Səbətiniz boşdur</p>
    </div>`;
  syncRows();
  refreshTotals();
  renderIcons();
}

export function changeQty(index, delta) {
  const item = state.cart[index];
  if (!item) return;
  if (item.qty + delta < 1) return removeItem(index);
  if (delta > 0 && atStockLimit(item)) return showToast(stockMessage(item.productId));
  item.qty += delta;
  syncRows();
  refreshTotals();
  bump($$('#cartItems .qty-value')[index]);
}

export function addToCart(product, color, size) {
  if (quantityInCart(product.id) >= stockOf(product.id)) {
    showToast(stockMessage(product.id), { cartLink: true });
    return false;
  }
  const existing = state.cart.find(i => i.productId === product.id && i.size === size && i.color === color);
  if (existing) existing.qty++;
  else state.cart.push({ productId: product.id, name: product.name, price: finalPrice(product), size, color, qty: 1 });
  renderCart();
  bump($('#cartCount'));
  showToast(`${product.name} səbətə əlavə edildi`, { cartLink: true });
  return true;
}

export function removeItem(index) {
  const row = $$('#cartItems .cart-item')[index];
  const item = state.cart[index];
  const finish = () => {
    const position = state.cart.indexOf(item);
    if (position === -1) return;
    state.cart.splice(position, 1);
    renderCart();
  };
  if (!row || reducedMotion) return finish();
  row.style.pointerEvents = 'none';
  gsap.to(row, { x: 60, autoAlpha: 0, duration: duration(0.3), ease: 'power2.in', onComplete: finish });
}

export function openCart() {
  openLayer('cartLayer', refreshMap);
  fadeIn('#cartItems > *', { delay: 0.2 });
}

import { $, $$, renderIcons, setCurrency } from './utils.js';
import { state } from './state.js';
import { initSmoothScroll, scrollToSection } from './motion.js';
import { hidePreloader, initMagnetic, initParallax, playPageIntro, reveal } from './animations.js';
import { closeLayer, initLayers } from './layers.js';
import { hideToast } from './toast.js';
import { animateActiveSlide, renderHero } from './hero.js';
import { initCatalog, renderCategoryTabs, renderProducts, renderShowcase, selectCategory, selectSubcategory, setQuery } from './catalog.js';
import { closeMenu, initHeader, openMenu, renderHeader, toggleMobileSearch, toggleSubmenu } from './header.js';
import { addSelectionToCart, openProduct, pickColor, pickSize } from './product-modal.js';
import { changeQty, openCart, removeItem, renderCart, renderPaymentOptions, renderSummary, restoreCart } from './cart.js';
import { selectCurrentLocation, setDeliveryType, submitOrder } from './checkout.js';
import { initAuth, openAuth, setAuthMode } from './auth.js';
import { initCashback } from './cashback.js';

const actions = {
  'open-menu': openMenu,
  'open-cart': () => { hideToast(); openCart(); },
  'open-auth': () => { closeMenu(); openAuth(); },
  'toggle-search': toggleMobileSearch,
  'toggle-submenu': toggleSubmenu,
  'select-category': ({ dataset }) => {
    closeMenu();
    selectCategory(dataset.category, { subcategory: dataset.subcategory, scroll: !('stay' in dataset) });
  },
  'select-subcategory': ({ dataset }) => selectSubcategory(dataset.subcategory),
  'open-product': ({ dataset }) => openProduct(dataset.id),
  'pick-color': ({ dataset }) => pickColor(Number(dataset.index)),
  'pick-size': ({ dataset }) => pickSize(Number(dataset.index)),
  'add-to-cart': addSelectionToCart,
  'remove-item': ({ dataset }) => removeItem(Number(dataset.index)),
  'change-qty': ({ dataset }) => changeQty(Number(dataset.index), Number(dataset.delta)),
  'cashback-max': () => { state.cashbackAmount = null; renderSummary(); },
  'delivery-type': ({ dataset }) => setDeliveryType(dataset.type),
  'locate': selectCurrentLocation,
  'submit-order': submitOrder,
  'auth-mode': ({ dataset }) => setAuthMode(dataset.mode),
  'loyalty': () => {
    if (state.user) window.location.href = '/cabinet';
    else openAuth();
  }
};

function bindEvents() {
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor) {
      event.preventDefault();
      closeLayer('menuLayer');
      scrollToSection(anchor.getAttribute('href'));
      return;
    }
    const target = event.target.closest('[data-action]');
    if (target) actions[target.dataset.action]?.(target);
  });

  $('#paymentOptions').addEventListener('change', event => { state.payment = event.target.value; });

  // Admin paneldə yadda saxlanan dəyişikliklər açıq səhifəyə dərhal gəlir.
  if ('BroadcastChannel' in window) {
    new BroadcastChannel('luna-store').addEventListener('message', () => window.location.reload());
  }

  $$('.js-search').forEach(input => input.addEventListener('input', () => {
    $$('.js-search').filter(other => other !== input).forEach(other => { other.value = input.value; });
    setQuery(input.value);
  }));
}

async function loadData() {
  const [storeRes, meRes] = await Promise.all([fetch('/api/store'), fetch('/api/me')]);
  if (!storeRes.ok || !meRes.ok) throw new Error('Store request failed');
  state.store = await storeRes.json();
  state.user = (await meRes.json()).user;
}

async function init() {
  const startedAt = performance.now();
  initSmoothScroll();
  initHeader();
  initLayers();
  initAuth();
  initCatalog();
  initCashback(renderSummary);
  initMagnetic();
  bindEvents();

  let failed = false;
  try {
    await loadData();
  } catch {
    failed = true;
  }

  setCurrency(state.store.settings.currencySymbol);
  restoreCart();
  renderHero();
  renderHeader();
  renderShowcase();
  renderCategoryTabs();
  renderPaymentOptions();
  renderCart();
  renderIcons();

  hidePreloader(startedAt, () => {
    playPageIntro();
    animateActiveSlide(0.15);
    renderProducts();
    if (failed) $('#productsGrid').innerHTML = '<p class="col-span-full py-14 text-center text-red-600">Məlumatlar yüklənmədi. Səhifəni yeniləyin.</p>';
    reveal();
    initParallax();
  });
}

init();

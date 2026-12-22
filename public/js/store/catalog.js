import { $, $$, currency, esc, finalPrice, money, renderIcons } from './utils.js';
import { state, findCategory } from './state.js';
import { duration, reducedMotion, scrollToSection } from './motion.js';
import { fadeIn, reveal } from './animations.js';
import { cashbackFor } from './pricing.js';

const { gsap } = window;

export function renderShowcase() {
  const { categories, products } = state.store;
  $('#kateqoriyalar').hidden = !categories.length;
  $('#categoryShowcase').innerHTML = categories.map(category => {
    const items = products.filter(p => p.categoryId === category.id);
    const cover = items.find(p => p.image)?.image;
    return `
      <div data-reveal="clip" class="reveal-clip">
        <button type="button" class="cat-card" data-action="select-category" data-category="${category.id}">
          ${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" />` : ''}
          <span class="cat-info">
            <span class="min-w-0">
              <span class="block font-extrabold leading-tight" style="font-size:clamp(.95rem,.8rem + .7vw,1.35rem)">${esc(category.name)}</span>
              <span class="block text-xs text-stone-300 mt-1">${items.length} məhsul</span>
            </span>
            <span class="cat-arrow"><i data-lucide="arrow-up-right" class="w-4 h-4"></i></span>
          </span>
        </button>
      </div>`;
  }).join('');
}

export function renderCategoryTabs() {
  const tabs = [{ id: 'all', name: 'Hamısı' }, ...state.store.categories];
  $('#categoryTabs').innerHTML = `<span class="tab-indicator" aria-hidden="true"></span>` + tabs.map(c => `
    <button type="button" class="tab" data-action="select-category" data-category="${c.id}" data-stay>${esc(c.name)}</button>
  `).join('');
  syncTabs(false);
}

export function syncTabs(animate = true) {
  const container = $('#categoryTabs');
  let active = null;
  $$('.tab', container).forEach(tab => {
    const selected = tab.dataset.category === String(state.category);
    tab.classList.toggle('is-active', selected);
    tab.setAttribute('aria-pressed', selected);
    if (selected) active = tab;
  });
  if (!active) return;
  gsap.to($('.tab-indicator', container), {
    x: active.offsetLeft,
    width: active.offsetWidth,
    duration: animate ? duration(0.5) : 0,
    ease: 'power4.out',
    overwrite: true
  });
  const left = active.offsetLeft - (container.clientWidth - active.offsetWidth) / 2;
  container.scrollTo({ left, behavior: animate && !reducedMotion ? 'smooth' : 'auto' });
}

function renderSubTabs(animate) {
  const container = $('#subcategoryTabs');
  const category = findCategory(state.category);
  const subs = category?.subcategories ?? [];
  container.hidden = !subs.length;
  if (!subs.length) {
    container.innerHTML = '';
    return;
  }
  const items = [{ id: 'all', name: `Bütün ${category.name}` }, ...subs];
  container.innerHTML = items.map(s => {
    const selected = String(s.id) === String(state.subcategory);
    return `<button type="button" class="subtab ${selected ? 'is-active' : ''}" aria-pressed="${selected}"
      data-action="select-subcategory" data-subcategory="${s.id}">${esc(s.name)}</button>`;
  }).join('');
  const active = $('.subtab.is-active', container);
  container.scrollLeft = active ? active.offsetLeft - (container.clientWidth - active.offsetWidth) / 2 : 0;
  if (animate) fadeIn(container.children);
}

function productTemplate(p) {
  const price = finalPrice(p);
  const earned = cashbackFor(price);
  const colors = p.colorVariants ?? [];
  return `
    <div data-reveal="fade-up">
      <article class="product-card" tabindex="0" role="button" aria-label="${esc(p.name)}" data-action="open-product" data-id="${p.id}">
        <div class="card-media">
          <img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" />
          ${p.isNew ? '<span class="tag left-2.5 bg-emerald-600">Yeni</span>' : ''}
          ${p.discount > 0 ? `<span class="tag right-2.5 bg-rose-600">-${p.discount}%</span>` : ''}
        </div>
        <div class="flex flex-1 flex-col gap-1.5 p-2.5 sm:p-4">
          <h3 class="font-bold text-[13px] sm:text-base leading-snug text-stone-900 line-clamp-2">${esc(p.name)}</h3>
          <p class="hidden sm:block text-xs text-stone-500 line-clamp-2">${esc(p.about)}</p>
          ${colors.length ? `<div class="flex flex-wrap gap-1.5 pt-1">${colors.map(v => `<span class="w-3.5 h-3.5 rounded-full border border-stone-300" style="background:${esc(v.hex || '#333')}" title="${esc(v.color)}"></span>`).join('')}</div>` : ''}
          <div class="mt-auto flex flex-wrap items-baseline gap-x-2 pt-2">
            <span class="text-base sm:text-lg font-extrabold text-rose-600 whitespace-nowrap">${money(price)}</span>
            ${p.discount > 0 ? `<span class="text-[11px] sm:text-xs text-stone-400 line-through">${esc(p.price)} ${esc(currency())}</span>` : ''}
            <span class="w-full sm:w-auto sm:ml-auto text-[11px] font-semibold ${p.stock > 0 ? 'text-emerald-600' : 'text-red-500'}">Stok: ${esc(p.stock)}</span>
          </div>
          ${earned > 0 ? `<span class="earn-badge"><i data-lucide="gem" class="w-3 h-3"></i> +${money(earned)} keşbek</span>` : ''}
          <span class="btn btn-dark shine mt-1.5 w-full !min-h-[44px] !px-2 !py-2 !rounded-2xl !text-xs">Ətraflı / Seç</span>
        </div>
      </article>
    </div>`;
}

export function renderProducts() {
  const query = state.query.toLowerCase();
  const list = state.store.products.filter(p =>
    (state.category === 'all' || String(p.categoryId) === String(state.category)) &&
    (state.subcategory === 'all' || String(p.subcategoryId) === String(state.subcategory)) &&
    (p.name.toLowerCase().includes(query) || (p.about || '').toLowerCase().includes(query))
  );

  $('#resultCount').textContent = `${list.length} məhsul`;
  $('#productsGrid').innerHTML = list.length
    ? list.map(productTemplate).join('')
    : `<div class="col-span-full rounded-3xl border border-dashed border-stone-300 px-4 py-14 text-center text-stone-400">
        ${query ? 'Axtarışa uyğun məhsul tapılmadı.' : 'Bu kateqoriyada hələ məhsul yoxdur.'}
      </div>`;
  renderIcons();
  reveal($('#productsGrid'));
}

function swapProducts(onDone) {
  const grid = $('#productsGrid');
  gsap.killTweensOf(grid);
  const update = () => {
    gsap.set(grid, { autoAlpha: 1, y: 0 });
    renderProducts();
    onDone?.();
  };
  if (reducedMotion) {
    update();
    return;
  }
  gsap.to(grid, { autoAlpha: 0, y: 12, duration: duration(0.2), ease: 'power2.in', onComplete: update });
}

export function selectCategory(category, { subcategory = 'all', scroll = false } = {}) {
  state.category = category;
  state.subcategory = subcategory;
  syncTabs();
  renderSubTabs(true);
  swapProducts(scroll ? () => scrollToSection('#mehsullar') : undefined);
}

export function selectSubcategory(subcategory) {
  state.subcategory = subcategory;
  renderSubTabs(false);
  swapProducts();
}

export function setQuery(query) {
  state.query = query.trim();
  renderProducts();
  if (state.query && $('#mehsullar').getBoundingClientRect().top > window.innerHeight * 0.5) scrollToSection('#mehsullar');
}

export function initCatalog() {
  window.addEventListener('resize', () => syncTabs(false));
  document.fonts?.ready.then(() => syncTabs(false));
  $('#productsGrid').addEventListener('keydown', event => {
    if (!['Enter', ' '].includes(event.key) || !event.target.matches('.product-card')) return;
    event.preventDefault();
    event.target.click();
  });
}

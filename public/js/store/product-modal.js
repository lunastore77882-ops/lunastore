import { $, currency, esc, finalPrice, money } from './utils.js';
import { findProduct } from './state.js';
import { closeLayer, openLayer } from './layers.js';
import { fadeIn } from './animations.js';
import { addToCart } from './cart.js';
import { cashbackFor } from './pricing.js';

const selection = { product: null, color: null, size: null };

function setImage(src) {
  const image = $('#modalImg');
  if (image.getAttribute('src') === src) return;
  image.src = src;
  fadeIn(image, { y: 0, duration: 0.6 });
}

function renderColors() {
  const { product, color } = selection;
  $('#selectedColorName').textContent = color?.color ?? '';
  $('#modalColors').innerHTML = (product.colorVariants ?? []).map((v, i) => `
    <button type="button" class="option option-color flex items-center gap-2 ${color === v ? 'is-active' : ''}" aria-pressed="${color === v}" data-action="pick-color" data-index="${i}">
      <span class="w-4 h-4 rounded-full border border-stone-300" style="background:${esc(v.hex || '#333')}"></span>
      ${esc(v.color)}
    </button>`).join('');
}

function renderSizes() {
  const { product, size } = selection;
  $('#modalSizes').innerHTML = (product.sizes ?? []).map((s, i) => `
    <button type="button" class="option min-w-[48px] ${size === s ? 'is-active' : ''}" aria-pressed="${size === s}" data-action="pick-size" data-index="${i}">${esc(s)}</button>`).join('');
}

function setSection(wrapper, text, visible, value) {
  $(wrapper).hidden = !(visible && value);
  $(text).textContent = value || '';
}

export function openProduct(id) {
  const product = findProduct(id);
  if (!product) return;
  Object.assign(selection, {
    product,
    color: product.colorVariants?.[0] ?? null,
    size: product.sizes?.[0] ?? null
  });

  $('#modalImg').src = selection.color?.image || product.image;
  $('#modalImg').alt = product.name;
  $('#modalTitle').textContent = product.name;
  $('#modalPrice').textContent = money(finalPrice(product));
  $('#modalOldPrice').textContent = product.discount > 0 ? `${product.price} ${currency()}` : '';
  $('#modalStock').textContent = `Stok: ${product.stock}`;
  const earned = cashbackFor(finalPrice(product));
  $('#modalCashback').hidden = earned <= 0;
  $('#modalCashbackText').textContent = `+${money(earned)} keşbek qazanacaqsınız`;
  $('#modalBadge').hidden = !product.isNew;

  $('#modalColorWrap').hidden = !product.colorVariants?.length;
  $('#modalSizeWrap').hidden = !product.sizes?.length;
  renderColors();
  renderSizes();

  setSection('#modalAboutWrap', '#modalAbout', product.showAbout, product.about);
  setSection('#modalIngWrap', '#modalIng', product.showIngredients, product.ingredients);
  setSection('#modalUsageWrap', '#modalUsage', product.showUsage, product.usage);

  const button = $('#modalAddBtn');
  button.disabled = product.stock <= 0;
  button.textContent = product.stock > 0 ? 'Səbətə əlavə et' : 'Stokda bitib';

  openLayer('productLayer');
  $('#modalScroll').scrollTop = 0;
  $('.product-layout').scrollTop = 0;
  fadeIn('#modalBody > :not([hidden])', { delay: 0.15 });
}

export function pickColor(index) {
  selection.color = selection.product.colorVariants[index];
  setImage(selection.color.image || selection.product.image);
  renderColors();
}

export function pickSize(index) {
  selection.size = selection.product.sizes[index];
  renderSizes();
}

export function addSelectionToCart() {
  if (addToCart(selection.product, selection.color?.color ?? null, selection.size)) closeLayer('productLayer');
}

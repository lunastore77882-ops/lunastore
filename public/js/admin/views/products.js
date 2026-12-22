import { api, uploadImage } from '../api.js';
import { state } from '../state.js';
import { $, $$, confirmDialog, emptyState, esc, money, mutate, renderIcons, setFormError, withBusy } from '../ui.js';

const PRESET_COLORS = [
  { color: 'Qara', hex: '#000000' }, { color: 'Ağ', hex: '#ffffff' },
  { color: 'Qırmızı', hex: '#ef4444' }, { color: 'Mavi', hex: '#3b82f6' },
  { color: 'Yaşıl', hex: '#22c55e' }, { color: 'Sarı', hex: '#eab308' },
  { color: 'Çəhrayı', hex: '#ec4899' }
];
const SECTIONS = { about: 'showAbout', ingredients: 'showIngredients', usage: 'showUsage' };

let editingId = null;

const form = () => $('#productForm');
const field = name => form().elements[name];

function categoryName(product) {
  const category = state.data.categories.find(c => c.id === product.categoryId);
  if (!category) return 'Kateqoriyasız';
  const sub = category.subcategories?.find(s => s.id === product.subcategoryId);
  return sub ? `${category.name} · ${sub.name}` : category.name;
}

function renderList() {
  const query = $('#productSearch').value.trim().toLowerCase();
  const category = $('#productFilter').value;
  const list = state.data.products.filter(p =>
    (!category || String(p.categoryId) === category) && p.name.toLowerCase().includes(query));

  $('#productCount').textContent = `${list.length} məhsul`;
  $('#productsList').innerHTML = list.length ? list.map(p => `
    <article class="card !p-3 flex flex-col gap-3">
      <div class="flex gap-3">
        <img src="${esc(p.image)}" alt="" loading="lazy" class="w-20 h-24 shrink-0 rounded-xl object-cover bg-stone-100" />
        <div class="min-w-0 flex-1 text-sm">
          <h3 class="font-bold leading-snug break-words">${esc(p.name)}</h3>
          <p class="text-xs text-stone-500">${esc(categoryName(p))}</p>
          <p class="mt-1 font-extrabold text-rose-600">${money(p.price)}
            ${p.discount > 0 ? `<span class="chip chip-accent ml-1">-${esc(p.discount)}%</span>` : ''}</p>
          ${p.sizes?.length ? `<p class="text-xs text-stone-500 break-words">Ölçü: ${esc(p.sizes.join(', '))}</p>` : ''}
        </div>
      </div>
      <div class="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
        <label class="flex items-center gap-2 text-xs font-bold text-stone-500">Stok
          <input type="number" min="0" inputmode="numeric" value="${esc(p.stock)}" data-stock="${p.id}" class="field !w-20" />
        </label>
        <div class="flex gap-2">
          <button type="button" class="btn btn-ghost btn-sm" data-action="product-edit" data-id="${p.id}">Redaktə et</button>
          <button type="button" class="btn btn-ghost btn-sm btn-delete" data-action="product-delete" data-id="${p.id}">Sil</button>
        </div>
      </div>
    </article>`).join('') : emptyState('Məhsul tapılmadı.');
  renderIcons();
}

function fillSelect(select, options, selected) {
  select.innerHTML = options;
  if (selected !== undefined && $$('option', select).some(o => o.value === String(selected))) select.value = selected;
}

function fillSubcategories(selected) {
  const category = state.data.categories.find(c => String(c.id) === field('categoryId').value);
  fillSelect(field('subcategoryId'), '<option value="">Alt kateqoriya (yoxdur)</option>' +
    (category?.subcategories ?? []).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join(''), selected);
}

export function render({ categories, settings }) {
  const options = categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  fillSelect($('#productFilter'), `<option value="">Bütün kateqoriyalar</option>${options}`, $('#productFilter').value);
  if (!$('#productDialog').open) fillSelect(field('categoryId'), options);
  $$('[data-currency]').forEach(el => { el.textContent = settings.currencySymbol; });
  renderList();
}

function syncSections() {
  $$('[data-toggle]', form()).forEach(box => { field(box.dataset.toggle).hidden = !box.checked; });
}

function setPreview(src) {
  const preview = $('#productPreview');
  preview.hidden = !src;
  if (src) preview.src = src;
  else preview.removeAttribute('src');
}

function addColorRow(variant) {
  const row = document.createElement('div');
  row.className = 'color-row';
  row.innerHTML = `
    <input type="text" placeholder="Rəng adı" aria-label="Rəng adı" class="cv-name field !w-auto flex-1 min-w-[130px]" />
    <input type="color" aria-label="Rəng" class="cv-hex w-11 h-11 shrink-0 cursor-pointer" />
    <label title="Rəngə uyğun şəkil seçin" class="icon-btn cursor-pointer">
      <i data-lucide="image-plus"></i><span class="sr-only">Rəngə uyğun şəkli cihazdan seçin</span>
      <input type="file" accept="image/*" class="cv-file sr-only" />
    </label>
    <button type="button" class="btn btn-ghost btn-sm btn-delete">Sil</button>
    <span class="cv-file-name w-full text-xs text-stone-500 break-all"></span>`;
  $('.cv-name', row).value = variant.color;
  $('.cv-hex', row).value = variant.hex || '#333333';
  row.dataset.image = variant.image || '';
  $('.cv-file', row).addEventListener('change', event => {
    $('.cv-file-name', row).textContent = event.target.files[0]?.name || '';
  });
  $('button', row).addEventListener('click', () => row.remove());
  $('#colorVariants').append(row);
  renderIcons();
}

function initColorChoices() {
  const container = $('#colorChoices');
  PRESET_COLORS.forEach(variant => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'swatch';
    button.style.backgroundColor = variant.hex;
    button.title = variant.color;
    button.setAttribute('aria-label', `${variant.color} rəngini əlavə et`);
    button.addEventListener('click', () => addColorRow(variant));
    container.append(button);
  });
  const label = document.createElement('label');
  label.className = 'swatch relative flex items-center justify-center bg-white cursor-pointer text-xl text-stone-600';
  label.title = 'İstədiyiniz rəngi əlavə edin';
  label.innerHTML = '<span aria-hidden="true">+</span><input type="color" value="#000000" aria-label="İstədiyiniz rəngi əlavə edin" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />';
  $('input', label).addEventListener('change', event => {
    addColorRow({ color: 'Xüsusi rəng', hex: event.target.value });
    event.target.value = '#000000';
  });
  container.append(label);
}

function openForm(product) {
  editingId = product?.id ?? null;
  form().reset();
  setFormError(form());
  $('#colorVariants').innerHTML = '';
  $('#productFileName').textContent = product ? 'Mövcud şəkil saxlanılacaq' : '';
  $('#productDialogTitle').textContent = product ? 'Məhsulu redaktə et' : 'Yeni məhsul';
  setPreview(product?.image);

  if (product) {
    field('name').value = product.name;
    field('categoryId').value = product.categoryId;
    for (const key of ['price', 'discount', 'stock']) field(key).value = product[key];
    field('isNew').checked = product.isNew;
    for (const [textName, checkName] of Object.entries(SECTIONS)) {
      field(checkName).checked = product[checkName];
      field(textName).value = product[textName] || '';
    }
    field('sizes').value = (product.sizes || []).join(', ');
    (product.colorVariants || []).forEach(addColorRow);
  }
  fillSubcategories(product?.subcategoryId ?? '');
  syncSections();
  $('#productDialog').showModal();
  $('.drawer-body', form()).scrollTop = 0;
  renderIcons();
}

async function save() {
  const existing = editingId === null ? null : state.data.products.find(p => p.id === editingId);
  if (editingId !== null && !existing) throw new Error('Məhsul tapılmadı. Siyahını yeniləyin.');
  const rows = $$('.color-row', form());
  if (rows.some(row => !$('.cv-name', row).value.trim())) throw new Error('Hər rəng üçün ad daxil edin.');

  const mainImage = (await uploadImage(field('file').files[0])) || existing?.image || '';
  const colorVariants = [];
  for (const row of rows) {
    const uploaded = await uploadImage($('.cv-file', row).files[0]);
    const oldImage = row.dataset.image;
    colorVariants.push({
      color: $('.cv-name', row).value.trim(),
      hex: $('.cv-hex', row).value,
      image: uploaded || (oldImage && oldImage !== existing?.image ? oldImage : mainImage)
    });
  }

  await api(editingId === null ? '/api/admin/products' : `/api/admin/products/${editingId}`, {
    method: editingId === null ? 'POST' : 'PUT',
    body: {
      name: field('name').value.trim(),
      categoryId: field('categoryId').value,
      subcategoryId: field('subcategoryId').value || null,
      price: field('price').value,
      discount: field('discount').value,
      stock: field('stock').value,
      isNew: field('isNew').checked,
      showAbout: field('showAbout').checked,
      about: field('about').value,
      showIngredients: field('showIngredients').checked,
      ingredients: field('ingredients').value,
      showUsage: field('showUsage').checked,
      usage: field('usage').value,
      sizes: field('sizes').value.split(',').map(s => s.trim()).filter(Boolean),
      colorVariants,
      image: mainImage
    }
  });
}

async function submit(event) {
  event.preventDefault();
  setFormError(form());
  await withBusy($('button[type="submit"]', form()), async () => {
    const wasEditing = editingId !== null;
    try {
      await save();
    } catch (error) {
      setFormError(form(), error.message);
      return;
    }
    $('#productDialog').close();
    await mutate(async () => {}, wasEditing ? 'Məhsul yeniləndi' : 'Məhsul əlavə edildi');
  });
}

export const actions = {
  'product-new': () => {
    if (!state.data.categories.length) {
      location.hash = '#categories';
      return;
    }
    openForm(null);
  },
  'product-edit': ({ dataset }) => openForm(state.data.products.find(p => p.id === Number(dataset.id))),
  'product-delete': async ({ dataset }) => {
    const product = state.data.products.find(p => p.id === Number(dataset.id));
    if (!await confirmDialog({ title: 'Məhsul silinsin?', message: `"${product.name}" birdəfəlik silinəcək.` })) return;
    await mutate(() => api(`/api/admin/products/${product.id}`, { method: 'DELETE' }), 'Məhsul silindi');
  }
};

export function init() {
  initColorChoices();
  form().addEventListener('submit', submit);
  field('categoryId').addEventListener('change', () => fillSubcategories(''));
  field('file').addEventListener('change', event => {
    const file = event.target.files[0];
    $('#productFileName').textContent = file?.name || '';
    if (file) setPreview(URL.createObjectURL(file));
  });
  $$('[data-toggle]', form()).forEach(box => box.addEventListener('change', syncSections));
  $('#productSearch').addEventListener('input', renderList);
  $('#productFilter').addEventListener('change', renderList);
  $('#productsList').addEventListener('change', event => {
    const id = event.target.dataset.stock;
    if (!id) return;
    mutate(() => api(`/api/admin/products/${id}/stock`, { method: 'PATCH', body: { stock: event.target.value } }), 'Stok yeniləndi');
  });
}

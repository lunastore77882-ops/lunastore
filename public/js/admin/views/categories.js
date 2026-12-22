import { api } from '../api.js';
import { state } from '../state.js';
import { $, confirmDialog, emptyState, esc, mutate, renderIcons, setFormError, toast, withBusy } from '../ui.js';

let renameTarget = null;

const categoryById = id => state.data.categories.find(c => c.id === Number(id));
const productCount = key => id => state.data.products.filter(p => p[key] === id).length;
const inCategory = productCount('categoryId');

export function render({ categories }) {
  $('#categoriesList').innerHTML = categories.length ? categories.map(c => `
    <article class="card !p-4 space-y-3 text-sm">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h3 class="font-extrabold break-words">${esc(c.name)}</h3>
          <p class="text-xs text-stone-500">${inCategory(c.id)} məhsul${c.isClothing ? ' · Geyim' : ''}</p>
        </div>
        <div class="flex gap-2">
          <button type="button" class="icon-btn" data-action="category-edit" data-id="${c.id}" aria-label="${esc(c.name)} redaktə et"><i data-lucide="pencil"></i></button>
          <button type="button" class="icon-btn btn-delete" data-action="category-delete" data-id="${c.id}" aria-label="${esc(c.name)} sil"><i data-lucide="trash-2"></i></button>
        </div>
      </div>
      <ul class="space-y-1">
        ${(c.subcategories || []).map(s => `
          <li class="flex items-center justify-between gap-2 rounded-xl bg-stone-50 pl-3">
            <span class="min-w-0 break-words">${esc(s.name)}</span>
            <span class="flex">
              <button type="button" class="icon-btn !bg-transparent" data-action="sub-edit" data-id="${c.id}" data-sub="${s.id}" aria-label="${esc(s.name)} redaktə et"><i data-lucide="pencil"></i></button>
              <button type="button" class="icon-btn !bg-transparent btn-delete" data-action="sub-delete" data-id="${c.id}" data-sub="${s.id}" aria-label="${esc(s.name)} sil"><i data-lucide="x"></i></button>
            </span>
          </li>`).join('')}
      </ul>
      <form class="flex gap-2" data-add-sub="${c.id}">
        <input name="name" required maxlength="80" placeholder="Alt kateqoriya əlavə et..." aria-label="${esc(c.name)} üçün alt kateqoriya" class="field flex-1" />
        <button class="btn btn-ghost" aria-label="Alt kateqoriya əlavə et"><i data-lucide="plus"></i></button>
      </form>
    </article>`).join('') : emptyState('Hələ kateqoriya yoxdur.');
  renderIcons();
}

function openRename(categoryId, subId) {
  const category = categoryById(categoryId);
  const sub = subId ? category.subcategories.find(s => s.id === Number(subId)) : null;
  const form = $('#renameForm');
  renameTarget = sub
    ? `/api/admin/categories/${category.id}/subcategories/${sub.id}`
    : `/api/admin/categories/${category.id}`;
  form.reset();
  setFormError(form);
  $('#renameTitle').textContent = sub ? 'Alt kateqoriyanı redaktə et' : 'Kateqoriyanı redaktə et';
  form.elements.name.value = (sub || category).name;
  form.elements.isClothing.checked = category.isClothing;
  $('#renameClothing').hidden = !!sub;
  $('#renameDialog').showModal();
}

export const actions = {
  'category-edit': ({ dataset }) => openRename(dataset.id),
  'sub-edit': ({ dataset }) => openRename(dataset.id, dataset.sub),
  'category-delete': async ({ dataset }) => {
    const category = categoryById(dataset.id);
    const count = inCategory(category.id);
    const message = count
      ? `"${category.name}" kateqoriyasında ${count} məhsul var. Onlar kateqoriyasız qalacaq.`
      : `"${category.name}" və alt kateqoriyaları silinəcək.`;
    if (!await confirmDialog({ title: 'Kateqoriya silinsin?', message })) return;
    await mutate(() => api(`/api/admin/categories/${category.id}`, { method: 'DELETE' }), 'Kateqoriya silindi');
  },
  'sub-delete': async ({ dataset }) => {
    const sub = categoryById(dataset.id).subcategories.find(s => s.id === Number(dataset.sub));
    if (!await confirmDialog({ title: 'Alt kateqoriya silinsin?', message: `"${sub.name}" silinəcək.` })) return;
    await mutate(() => api(`/api/admin/categories/${dataset.id}/subcategories/${sub.id}`, { method: 'DELETE' }), 'Alt kateqoriya silindi');
  }
};

export function init() {
  $('#categoryForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    await withBusy($('button', form), async () => {
      const ok = await mutate(() => api('/api/admin/categories', {
        method: 'POST', body: { name: form.elements.name.value, isClothing: form.elements.isClothing.checked }
      }), 'Kateqoriya əlavə edildi');
      if (ok) form.reset();
    });
  });

  $('#categoriesList').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    await withBusy($('button', form), () => mutate(() => api(`/api/admin/categories/${form.dataset.addSub}/subcategories`, {
      method: 'POST', body: { name: form.elements.name.value }
    }), 'Alt kateqoriya əlavə edildi'));
  });

  $('#renameForm').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.target;
    await withBusy($('button[type="submit"]', form), async () => {
      try {
        await api(renameTarget, {
          method: 'PUT', body: { name: form.elements.name.value, isClothing: form.elements.isClothing.checked }
        });
      } catch (error) {
        setFormError(form, error.message);
        return;
      }
      $('#renameDialog').close();
      await mutate(async () => {});
      toast('Dəyişiklik yadda saxlanıldı');
    });
  });
}

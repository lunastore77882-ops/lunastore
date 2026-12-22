import { api, uploadImage } from '../api.js';
import { state } from '../state.js';
import { $, confirmDialog, emptyState, esc, mutate, renderIcons, setFormError, toast, withBusy } from '../ui.js';

let editing = null;

export function render({ banners }) {
  $('#bannersList').innerHTML = banners.length ? banners.map(b => `
    <article class="card !p-3 flex flex-col gap-3">
      <img src="${esc(b.image)}" alt="" loading="lazy" class="w-full aspect-video rounded-xl object-cover bg-stone-100" />
      <div class="min-w-0 text-sm">
        <span class="chip chip-accent">${esc(b.badge)}</span>
        <h3 class="mt-1 font-bold break-words">${esc(b.title)}</h3>
        <p class="text-xs text-stone-500 break-words">${esc(b.subtitle)}</p>
      </div>
      <div class="mt-auto flex gap-2">
        <button type="button" class="btn btn-ghost btn-sm flex-1" data-action="banner-edit" data-id="${b.id}">Redaktə et</button>
        <button type="button" class="btn btn-ghost btn-sm btn-delete flex-1" data-action="banner-delete" data-id="${b.id}">Sil</button>
      </div>
    </article>`).join('') : emptyState('Banner yoxdur. Ana səhifədə standart şəkil göstərilir.');
  renderIcons();
}

function setPreview(src) {
  const preview = $('#bannerPreview');
  preview.hidden = !src;
  if (src) preview.src = src;
}

function openForm(banner) {
  editing = banner;
  const form = $('#bannerForm');
  form.reset();
  setFormError(form);
  $('#bannerDialogTitle').textContent = banner ? 'Banneri redaktə et' : 'Yeni banner';
  if (banner) {
    for (const key of ['title', 'badge', 'subtitle']) form.elements[key].value = banner[key] || '';
  }
  setPreview(banner?.image);
  $('#bannerDialog').showModal();
}

const findBanner = id => state.data.banners.find(b => b.id === Number(id));

export const actions = {
  'banner-new': () => openForm(null),
  'banner-edit': ({ dataset }) => openForm(findBanner(dataset.id)),
  'banner-delete': async ({ dataset }) => {
    const banner = findBanner(dataset.id);
    if (!await confirmDialog({ title: 'Banner silinsin?', message: `"${banner.title}" silinəcək.` })) return;
    await mutate(() => api(`/api/admin/banners/${banner.id}`, { method: 'DELETE' }), 'Banner silindi');
  }
};

export function init() {
  const form = $('#bannerForm');
  form.elements.file.addEventListener('change', event => {
    const file = event.target.files[0];
    if (file) setPreview(URL.createObjectURL(file));
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    setFormError(form);
    await withBusy($('button[type="submit"]', form), async () => {
      try {
        const image = (await uploadImage(form.elements.file.files[0])) || editing?.image;
        if (!image) throw new Error('Banner üçün şəkil seçin.');
        await api(editing ? `/api/admin/banners/${editing.id}` : '/api/admin/banners', {
          method: editing ? 'PUT' : 'POST',
          body: {
            title: form.elements.title.value,
            badge: form.elements.badge.value,
            subtitle: form.elements.subtitle.value,
            image
          }
        });
      } catch (error) {
        setFormError(form, error.message);
        return;
      }
      $('#bannerDialog').close();
      await mutate(async () => {});
      toast('Banner yadda saxlanıldı');
    });
  });
}

import { api } from '../api.js';
import { state } from '../state.js';
import { $, confirmDialog, esc, formatDate, money, mutate, renderIcons, setFormError, toast, withBusy } from '../ui.js';

const ROLES = { customer: ['Müştəri', 'chip-muted'], admin: ['Admin', 'chip-accent'] };
const STATUSES = { active: ['Aktiv', 'chip-ok'], blocked: ['Bloklanmış', 'chip-off'] };
const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';

let editingId = null;

const form = () => $('#userForm');
const field = name => form().elements[name];
const chip = ([label, tone]) => `<span class="chip ${tone}">${label}</span>`;
const findUser = id => state.data.users.find(u => u.id === Number(id));

function renderList() {
  const query = $('#userSearch').value.trim().toLowerCase();
  const role = $('#roleFilter').value;
  const status = $('#statusFilter').value;
  const digits = query.replace(/[\s\-()]/g, '');
  const list = state.data.users.filter(u =>
    (!role || u.role === role) && (!status || u.status === status) &&
    (`${u.name} ${u.surname} ${u.email} ${u.phone}`.toLowerCase().includes(query) ||
      (/^\+?\d+$/.test(digits) && u.phone.replace(/[\s\-()]/g, '').includes(digits))));

  $('#userCount').textContent = `${list.length} istifadəçi`;
  $('#usersBody').innerHTML = list.length ? list.map(u => `
    <tr>
      <td data-label="Ad" class="font-bold">${esc(u.name)}</td>
      <td data-label="Soyad">${esc(u.surname) || '—'}</td>
      <td data-label="E-poçt">${u.email ? `<a href="mailto:${esc(u.email)}" class="hover:underline">${esc(u.email)}</a>` : '—'}</td>
      <td data-label="Telefon">${esc(u.phone)}</td>
      <td data-label="Rol">${chip(ROLES[u.role] || ROLES.customer)}</td>
      <td data-label="Qeydiyyat">${formatDate(u.createdAt)}</td>
      <td data-label="Status">${chip(STATUSES[u.status] || STATUSES.active)}</td>
      <td class="actions">
        <div class="row-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="user-edit" data-id="${u.id}">Redaktə et</button>
          <button type="button" class="btn btn-ghost btn-sm btn-delete" data-action="user-delete" data-id="${u.id}"
            ${u.id === state.data.currentUserId ? 'disabled title="Öz hesabınızı silə bilməzsiniz"' : ''}>Sil</button>
        </div>
      </td>
    </tr>`).join('') : '<tr><td colspan="8" class="empty-cell text-center text-stone-400 !py-10">İstifadəçi tapılmadı.</td></tr>';
}

export const render = renderList;

function setPasswordVisible(visible) {
  field('password').type = visible ? 'text' : 'password';
  $('#togglePassword').setAttribute('aria-pressed', visible);
  $('#togglePassword').setAttribute('aria-label', visible ? 'Parolu gizlət' : 'Parolu göstər');
}

function openForm(user) {
  editingId = user?.id ?? null;
  form().reset();
  setFormError(form());
  setPasswordVisible(false);
  $('#userDialogTitle').textContent = user ? 'İstifadəçini redaktə et' : 'Yeni istifadəçi';
  if (user) {
    for (const key of ['name', 'surname', 'email', 'phone', 'role', 'status']) field(key).value = user[key] || '';
  }
  const meta = $('#userMeta');
  meta.hidden = !user;
  if (user) meta.textContent = `Kart: ${user.cardNumber} · Keşbek: ${money(user.cashbackBalance)} · Qeydiyyat: ${formatDate(user.createdAt)}`;
  field('password').required = !user;
  $('#passwordTitle').textContent = user ? 'Yeni parol (sıfırlama)' : 'Parol';
  $('#passwordHint').textContent = user
    ? 'Boş saxlasanız parol dəyişmir. Yeni parol təyin edilərsə, istifadəçi bütün cihazlardan çıxarılır.'
    : 'Ən azı 6 simvol. Parol şifrələnmiş saxlanılır, sonradan baxmaq mümkün deyil.';
  $('#userDialog').showModal();
  $('.drawer-body', form()).scrollTop = 0;
}

function generatePassword() {
  const values = crypto.getRandomValues(new Uint32Array(12));
  field('password').value = [...values].map(v => PASSWORD_ALPHABET[v % PASSWORD_ALPHABET.length]).join('');
  setPasswordVisible(true);
}

async function copyPassword() {
  const value = field('password').value;
  if (!value) return toast('Əvvəlcə parol yazın və ya yaradın', 'error');
  try {
    await navigator.clipboard.writeText(value);
    toast('Parol kopyalandı');
  } catch {
    setPasswordVisible(true);
    field('password').select();
    toast('Avtomatik kopyalanmadı, əl ilə kopyalayın', 'error');
  }
}

async function submit(event) {
  event.preventDefault();
  setFormError(form());
  await withBusy($('button[type="submit"]', form()), async () => {
    const body = Object.fromEntries(['name', 'surname', 'email', 'phone', 'role', 'status', 'password']
      .map(key => [key, field(key).value]));
    try {
      await api(editingId === null ? '/api/admin/users' : `/api/admin/users/${editingId}`, {
        method: editingId === null ? 'POST' : 'PUT', body
      });
    } catch (error) {
      setFormError(form(), error.message);
      return;
    }
    $('#userDialog').close();
    await mutate(async () => {});
    toast(editingId === null ? 'Yeni istifadəçi əlavə edildi' : 'İstifadəçi yeniləndi');
  });
}

export const actions = {
  'user-new': () => openForm(null),
  'user-edit': ({ dataset }) => openForm(findUser(dataset.id)),
  'user-delete': async ({ dataset }) => {
    const user = findUser(dataset.id);
    const name = `${user.name} ${user.surname}`.trim();
    if (!await confirmDialog({
      title: 'İstifadəçi silinsin?',
      message: `${name} (${user.phone}) və keşbek balansı silinəcək. Sifariş tarixçəsi saxlanılacaq.`
    })) return;
    await mutate(() => api(`/api/admin/users/${user.id}`, { method: 'DELETE' }), 'İstifadəçi silindi');
  }
};

export function init() {
  form().addEventListener('submit', submit);
  $('#userSearch').addEventListener('input', renderList);
  $('#roleFilter').addEventListener('change', renderList);
  $('#statusFilter').addEventListener('change', renderList);
  $('#togglePassword').addEventListener('click', () => setPasswordVisible(field('password').type === 'password'));
  $('#generatePassword').addEventListener('click', generatePassword);
  $('#copyPassword').addEventListener('click', copyPassword);
  renderIcons();
}

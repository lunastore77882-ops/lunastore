const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ENTITIES[char]);

export const finalPrice = product => Number((product.price * (1 - (product.discount || 0) / 100)).toFixed(2));

let currencySymbol = '₼';
export const setCurrency = symbol => { currencySymbol = symbol || '₼'; };
export const currency = () => currencySymbol;
export const money = value => `${Number(value).toFixed(2)} ${currencySymbol}`;

export const displayName = user => user.fullName || user.name;

export const renderIcons = () => window.lucide?.createIcons();

export async function postJSON(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

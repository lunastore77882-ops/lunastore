import { $, $$, displayName, esc, money, renderIcons } from './utils.js';
import { state } from './state.js';
import { duration } from './motion.js';
import { fadeIn } from './animations.js';
import { closeLayer, openLayer } from './layers.js';

const { gsap } = window;

function toggleDropdown(item, open) {
  if (item.classList.contains('is-open') === open) return;
  item.classList.toggle('is-open', open);
  $('.nav-link', item).setAttribute('aria-expanded', open);
  const drop = $('.nav-drop', item);
  gsap.to(drop, { autoAlpha: open ? 1 : 0, y: open ? 0 : 10, duration: duration(0.3), ease: 'power3.out', overwrite: true });
  if (open) fadeIn(drop.children, { stagger: 0.04 });
}

function renderNav() {
  const nav = $('#headerNav');
  nav.innerHTML = state.store.categories.map(c => {
    const subs = c.subcategories ?? [];
    return `
      <div class="nav-item">
        <button type="button" class="nav-link" data-action="select-category" data-category="${c.id}" ${subs.length ? 'aria-expanded="false"' : ''}>
          ${esc(c.name)} ${subs.length ? '<i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>' : ''}
        </button>
        ${subs.length ? `<div class="nav-drop">${subs.map(s => `
          <button type="button" data-action="select-category" data-category="${c.id}" data-subcategory="${s.id}">${esc(s.name)}</button>`).join('')}
        </div>` : ''}
      </div>`;
  }).join('');

  $$('.nav-item', nav).filter(item => $('.nav-drop', item)).forEach(item => {
    item.addEventListener('mouseenter', () => toggleDropdown(item, true));
    item.addEventListener('mouseleave', () => toggleDropdown(item, false));
    item.addEventListener('focusin', () => toggleDropdown(item, true));
    item.addEventListener('focusout', event => {
      if (!item.contains(event.relatedTarget)) toggleDropdown(item, false);
    });
    item.addEventListener('click', () => toggleDropdown(item, false));
  });
}

function renderMobileMenu() {
  $('#menuCategories').innerHTML = state.store.categories.map(c => {
    const subs = c.subcategories ?? [];
    return `
      <div class="menu-item">
        <div class="flex items-center gap-1">
          <button type="button" class="menu-link" data-action="select-category" data-category="${c.id}">${esc(c.name)}</button>
          ${subs.length ? `<button type="button" class="menu-expand" data-action="toggle-submenu" aria-expanded="false" aria-label="${esc(c.name)} alt kateqoriyaları">
            <i data-lucide="chevron-down" class="w-5 h-5"></i>
          </button>` : ''}
        </div>
        ${subs.length ? `<div class="menu-sub" inert>
          <div class="ml-3 border-l border-rose-100 pl-2 py-1">${subs.map(s => `
            <button type="button" class="menu-link !min-h-[44px] text-sm !font-semibold text-stone-600" data-action="select-category" data-category="${c.id}" data-subcategory="${s.id}">${esc(s.name)}</button>`).join('')}
          </div>
        </div>` : ''}
      </div>`;
  }).join('');
}

export function toggleSubmenu(button) {
  const open = button.getAttribute('aria-expanded') !== 'true';
  const panel = button.closest('.menu-item').querySelector('.menu-sub');
  button.setAttribute('aria-expanded', open);
  panel.inert = !open;
  gsap.to(panel, { height: open ? 'auto' : 0, duration: duration(0.4), ease: 'power3.inOut', overwrite: true });
}

export function openMenu() {
  openLayer('menuLayer');
  fadeIn('#menuLayer .menu-stagger, #menuCategories > *', { delay: 0.15 });
}

export const closeMenu = () => closeLayer('menuLayer');

export function toggleMobileSearch() {
  const panel = $('#mobileSearch');
  const open = panel.hidden;
  $('[data-action="toggle-search"]').setAttribute('aria-expanded', open);
  if (open) {
    panel.hidden = false;
    $('input', panel).focus();
    fadeIn(panel);
  } else {
    panel.hidden = true;
    const input = $('input', panel);
    if (input.value) {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
  }
}

export function renderFooter() {
  const { categories, settings = {} } = state.store;
  $('#footerCats').innerHTML = categories.map(c => `
    <li><button type="button" class="min-h-[36px] text-left hover:text-white transition" data-action="select-category" data-category="${c.id}">${esc(c.name)}</button></li>`).join('');
  const { phone, email, address, whatsapp, instagram, telegram } = settings;
  const socials = [
    ['WhatsApp', 'message-circle', whatsapp],
    ['Instagram', 'camera', instagram],
    ['Telegram', 'send', telegram]
  ].filter(([, , url]) => url);
  $('#footerContact').innerHTML = `
    ${phone ? `<li>Telefon: <a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}" class="hover:text-white">${esc(phone)}</a></li>` : ''}
    ${email ? `<li class="break-words">E-poçt: <a href="mailto:${esc(email)}" class="hover:text-white">${esc(email)}</a></li>` : ''}
    ${address ? `<li class="break-words">Ünvan: ${esc(address)}</li>` : ''}
    ${socials.length ? `<li class="flex flex-wrap gap-2 pt-2">${socials.map(([name, icon, url]) => `
      <a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="social-link" aria-label="${name}" title="${name}"><i data-lucide="${icon}" class="w-5 h-5"></i></a>`).join('')}
    </li>` : ''}`;
}

export function renderAuthArea() {
  const user = state.user;
  const showBalance = state.store.settings?.cashbackEnabled;
  const info = $('#cartUserInfo');
  info.hidden = !user;
  if (user) {
    $('#authArea').innerHTML = `
      <a href="/cabinet" class="icon-btn !w-auto min-w-[44px] gap-2 px-3 !bg-rose-50 text-rose-700 text-sm font-semibold" aria-label="Şəxsi kabinet">
        <i data-lucide="wallet" class="w-4 h-4"></i>
        <span class="hidden xl:inline max-w-[8rem] truncate">${esc(displayName(user))}</span>
        ${showBalance ? `<span class="hidden sm:inline font-bold whitespace-nowrap">${money(user.cashbackBalance)}</span>` : ''}
      </a>`;
    $('#cartUserName').textContent = displayName(user);
    $('#cartUserPhone').textContent = user.phone;
    $('#menuAccount').innerHTML = `
      <a href="/cabinet" class="btn btn-dark shine w-full">Kabinetim${showBalance ? ` · ${money(user.cashbackBalance)}` : ''}</a>`;
  } else {
    $('#authArea').innerHTML = `
      <button type="button" data-action="open-auth" class="btn btn-primary shine magnetic !min-h-[44px] !w-11 sm:!w-auto !px-0 sm:!px-5" aria-label="Daxil ol">
        <i data-lucide="user" class="w-4 h-4"></i>
        <span class="hidden sm:inline whitespace-nowrap">Daxil ol</span>
      </button>`;
    $('#menuAccount').innerHTML = `
      <button type="button" data-action="open-auth" class="btn btn-primary shine w-full">Daxil ol / Qeydiyyat</button>`;
  }
  renderIcons();
}

export function renderHeader() {
  renderNav();
  renderMobileMenu();
  renderFooter();
  renderAuthArea();
}

export function initHeader() {
  const header = $('#siteHeader');
  let ticking = false;
  const update = () => {
    header.classList.toggle('is-scrolled', window.scrollY > 40);
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();
}

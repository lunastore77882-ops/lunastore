import { $, $$, reducedMotion, renderIcons } from './ui.js';

const COLLAPSE_KEY = 'luna-admin-sidebar';
const desktop = window.matchMedia('(min-width: 1024px)');
let currentTab = null;

function setDrawer(open, { restoreFocus = true } = {}) {
  const app = $('#app');
  if (app.classList.contains('is-open') === open) return;
  app.classList.toggle('is-open', open);
  document.body.classList.toggle('drawer-open', open);
  $('#menuButton').setAttribute('aria-expanded', open);
  $('#mainArea').inert = open;
  if (open) $('.nav-item.is-active', $('#sidebar'))?.focus();
  else if (restoreFocus) $('#menuButton').focus({ preventScroll: true });
  else document.activeElement?.blur();
}

function setCollapsed(collapsed) {
  $('#app').classList.toggle('is-collapsed', collapsed);
  const button = $('#collapseButton');
  button.setAttribute('aria-expanded', !collapsed);
  button.title = collapsed ? 'Menyunu aç' : 'Menyunu yığ';
  localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
}

function initSidebar() {
  setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
  $('#collapseButton').addEventListener('click', () => setCollapsed(!$('#app').classList.contains('is-collapsed')));
  $('#menuButton').addEventListener('click', () => setDrawer(true));
  $$('[data-sidebar-close]').forEach(el => el.addEventListener('click', () => setDrawer(false)));
  $('.sidebar-nav').addEventListener('click', event => {
    if (event.target.closest('.nav-item')) setDrawer(false, { restoreFocus: false });
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setDrawer(false); });
  desktop.addEventListener('change', () => setDrawer(false));
}

async function showTab(animate, onEnter) {
  const requested = location.hash.slice(1);
  const name = $(`.view[data-view="${requested}"]`) ? requested : 'dashboard';
  if (name === currentTab) return;
  const previous = currentTab && $(`.view[data-view="${currentTab}"]`);
  currentTab = name;
  const next = $(`.view[data-view="${name}"]`);

  $$('[data-tab]').forEach(link => {
    const active = link.dataset.tab === name;
    link.classList.toggle('is-active', active);
    link.toggleAttribute('aria-current', active);
  });
  $('#pageTitle').textContent = next.dataset.title;

  const motion = animate && !reducedMotion;
  if (previous && motion) {
    const fade = previous.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-8px)' }], { duration: 130 });
    await Promise.race([fade.finished, new Promise(resolve => setTimeout(resolve, 200))]);
    if (currentTab !== name) return;
  }
  $$('.view').forEach(view => { view.hidden = view !== next; });
  window.scrollTo(0, 0);
  if (motion) {
    next.animate([{ opacity: 0, transform: 'translateX(20px)' }, { opacity: 1, transform: 'none' }],
      { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  }
  renderIcons();
  onEnter?.(name);
}

export function initShell(onEnter) {
  initSidebar();
  showTab(false);
  window.addEventListener('hashchange', () => showTab(true, onEnter));
}

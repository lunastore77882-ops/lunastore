import { $, $$ } from './utils.js';
import { duration, lockScroll } from './motion.js';

const { gsap } = window;
const stack = [];
const returnFocus = new Map();

function hiddenState(layer) {
  const motion = layer.dataset.motion;
  if (motion === 'right') return { xPercent: 100 };
  if (motion === 'left') return { xPercent: -100 };
  if (window.matchMedia('(max-width: 767px)').matches) return { yPercent: 100 };
  return { y: 40, scale: 0.94, autoAlpha: 0 };
}

export function openLayer(id, onOpened) {
  const layer = document.getElementById(id);
  if (stack.includes(id)) return;
  const panel = $('.layer-panel', layer);
  const backdrop = $('.layer-backdrop', layer);
  stack.push(id);
  returnFocus.set(id, document.activeElement);
  layer.style.zIndex = 50 + stack.length;
  layer.hidden = false;
  layer.style.pointerEvents = '';
  lockScroll(true);

  gsap.killTweensOf([panel, backdrop]);
  gsap.set(panel, { clearProps: 'transform,opacity,visibility' });
  gsap.fromTo(backdrop, { autoAlpha: 0 }, { autoAlpha: 1, duration: duration(0.35) });
  gsap.fromTo(panel, hiddenState(layer), {
    x: 0, y: 0, xPercent: 0, yPercent: 0, scale: 1, autoAlpha: 1,
    duration: duration(0.55),
    ease: 'power4.out',
    onComplete: onOpened
  });
  panel.focus({ preventScroll: true });
}

export function closeLayer(id) {
  const index = stack.indexOf(id);
  if (index === -1) return;
  stack.splice(index, 1);
  const layer = document.getElementById(id);
  const panel = $('.layer-panel', layer);
  const backdrop = $('.layer-backdrop', layer);
  layer.style.pointerEvents = 'none';
  lockScroll(false);

  gsap.killTweensOf([panel, backdrop]);
  gsap.to(backdrop, { autoAlpha: 0, duration: duration(0.3) });
  gsap.to(panel, {
    ...hiddenState(layer),
    duration: duration(0.35),
    ease: 'power3.in',
    onComplete: () => { layer.hidden = true; }
  });
  returnFocus.get(id)?.focus?.({ preventScroll: true });
}

function trapFocus(event) {
  const panel = $('.layer-panel', document.getElementById(stack.at(-1)));
  const items = $$('a[href], button:not(:disabled), input, [tabindex="0"]', panel).filter(el => el.offsetParent);
  if (!items.length) return;
  const first = items[0];
  const last = items.at(-1);
  if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function initLayers() {
  document.addEventListener('click', event => {
    const closer = event.target.closest('[data-close]');
    if (closer) closeLayer(closer.closest('.layer').id);
  });
  document.addEventListener('keydown', event => {
    if (!stack.length) return;
    if (event.key === 'Escape') closeLayer(stack.at(-1));
    if (event.key === 'Tab') trapFocus(event);
  });
}

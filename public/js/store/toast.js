import { $ } from './utils.js';
import { duration } from './motion.js';

const { gsap } = window;
let timer = null;

function hide() {
  gsap.to('#toast', { autoAlpha: 0, y: 30, duration: duration(0.3), ease: 'power2.in', overwrite: true });
}

export function showToast(message, { cartLink = false } = {}) {
  $('#toastText').textContent = message;
  $('#toastAction').hidden = !cartLink;
  gsap.fromTo('#toast', { autoAlpha: 0, y: 40, scale: 0.95 },
    { autoAlpha: 1, y: 0, scale: 1, duration: duration(0.5), ease: 'back.out(1.6)', overwrite: true });
  clearTimeout(timer);
  timer = setTimeout(hide, cartLink ? 3600 : 2600);
}

export const hideToast = () => {
  clearTimeout(timer);
  hide();
};

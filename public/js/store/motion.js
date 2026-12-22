const { gsap, ScrollTrigger, Lenis } = window;

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

export const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
export const lite = !finePointer || window.matchMedia('(max-width: 767px)').matches;

let lenis = null;
let locks = 0;

export function initSmoothScroll() {
  if (reducedMotion || !finePointer) return;
  lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

export function scrollToSection(selector) {
  const target = selector === '#top' ? null : document.querySelector(selector);
  const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h-small'), 10) + 12;
  const top = target ? Math.max(target.getBoundingClientRect().top + window.scrollY - offset, 0) : 0;
  if (lenis) lenis.scrollTo(top, { duration: 1.1 });
  else window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
}

export function lockScroll(locked) {
  locks = Math.max(locks + (locked ? 1 : -1), 0);
  document.documentElement.classList.toggle('scroll-locked', locks > 0);
  if (locks > 0) lenis?.stop();
  else lenis?.start();
}

export const duration = seconds => (reducedMotion ? 0 : lite ? seconds * 0.7 : seconds);

import { $, $$ } from './utils.js';
import { duration, finePointer, lite, reducedMotion } from './motion.js';

const { gsap, ScrollTrigger } = window;

const offset = lite ? 0.5 : 1;

const REVEALS = {
  'fade-up': { from: { autoAlpha: 0, y: 48 * offset }, to: { autoAlpha: 1, y: 0 } },
  'slide-left': { from: { autoAlpha: 0, x: -70 * offset }, to: { autoAlpha: 1, x: 0 } },
  'slide-right': { from: { autoAlpha: 0, x: 70 * offset }, to: { autoAlpha: 1, x: 0 } },
  scale: { from: { autoAlpha: 0, scale: lite ? 0.94 : 0.82 }, to: { autoAlpha: 1, scale: 1 } },
  clip: {
    from: { autoAlpha: 0, clipPath: 'inset(100% 0% 0% 0% round 24px)' },
    to: { autoAlpha: 1, clipPath: 'inset(0% 0% 0% 0% round 24px)' }
  }
};

export function reveal(root = document) {
  ScrollTrigger.getAll().forEach(trigger => {
    if (trigger.trigger && !trigger.trigger.isConnected) trigger.kill();
  });
  if (reducedMotion) return;

  Object.entries(REVEALS).forEach(([type, { from, to }]) => {
    const items = $$(`[data-reveal="${type}"]:not([data-revealed])`, root);
    if (!items.length) return;
    items.forEach(item => item.setAttribute('data-revealed', ''));
    gsap.set(items, from);
    ScrollTrigger.batch(items, {
      start: 'top 92%',
      once: true,
      onEnter: batch => gsap.to(batch, {
        ...to,
        duration: duration(type === 'clip' ? 1.15 : 0.9),
        stagger: lite ? 0.06 : 0.1,
        ease: type === 'clip' ? 'power4.inOut' : 'power3.out',
        overwrite: true,
        clearProps: 'transform,clipPath'
      })
    });
  });
  ScrollTrigger.refresh();
}

export function initParallax() {
  if (reducedMotion || lite) return;
  gsap.to('.hero-media', {
    yPercent: 10,
    ease: 'none',
    scrollTrigger: { trigger: '#heroSwiper', start: 'top top+=120', end: 'bottom top', scrub: true }
  });
  gsap.fromTo('.loyalty-moon', { yPercent: 30, rotate: -12 }, {
    yPercent: -10,
    rotate: 8,
    ease: 'none',
    scrollTrigger: { trigger: '.loyalty', start: 'top bottom', end: 'bottom top', scrub: 1 }
  });
}

export function initMagnetic() {
  if (reducedMotion || !finePointer) return;
  let active = null;
  const release = () => {
    if (!active) return;
    gsap.to(active, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.45)', overwrite: 'auto' });
    active = null;
  };
  document.addEventListener('pointermove', event => {
    const target = event.target.closest?.('.magnetic') ?? null;
    if (target !== active) release();
    if (!target) return;
    active = target;
    const rect = target.getBoundingClientRect();
    gsap.to(target, {
      x: (event.clientX - rect.left - rect.width / 2) * 0.18,
      y: (event.clientY - rect.top - rect.height / 2) * 0.28,
      duration: 0.35,
      ease: 'power3.out',
      overwrite: 'auto'
    });
  }, { passive: true });
  document.addEventListener('pointerleave', release);
}

export function hidePreloader(startedAt, onReveal) {
  const preloader = $('#preloader');
  if (reducedMotion) {
    preloader.remove();
    onReveal();
    return;
  }
  const wait = Math.max(0, 650 - (performance.now() - startedAt)) / 1000;
  gsap.timeline({ delay: wait })
    .to('.preloader-inner', { autoAlpha: 0, y: -18, duration: 0.3, ease: 'power2.in' })
    .add(onReveal)
    .to(preloader, { clipPath: 'inset(0% 0% 100% 0%)', duration: duration(0.75), ease: 'power4.inOut' }, '<')
    .add(() => preloader.remove());
}

export function playPageIntro() {
  if (reducedMotion) return;
  const timeline = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: 'transform,opacity,visibility' } });
  timeline
    .from('.header-row > *', { autoAlpha: 0, y: -18, duration: duration(0.7), stagger: 0.08 }, 0.2)
    .from('#heroSwiper', { autoAlpha: 0, y: 36 * offset, scale: 0.97, duration: duration(1) }, 0.1);
}

export function animateSlide(slide, delay = 0) {
  if (!slide || reducedMotion) return;
  const pick = selector => $$(selector, slide);
  const media = pick('.hero-media img');
  const parts = [...pick('.hero-badge'), ...pick('.word > span'), ...pick('.hero-sub'), ...pick('.hero-cta > *')];
  gsap.killTweensOf([...media, ...parts]);

  const timeline = gsap.timeline({ delay, defaults: { ease: 'power4.out' } });
  if (!lite) timeline.fromTo(media, { scale: 1.18 }, { scale: 1, duration: 2.4, ease: 'power2.out' }, 0);
  timeline
    .fromTo(pick('.hero-badge'), { autoAlpha: 0, x: -24 }, { autoAlpha: 1, x: 0, duration: duration(0.7) }, 0.25)
    .fromTo(pick('.word > span'), { yPercent: 115 }, { yPercent: 0, duration: duration(1), stagger: lite ? 0.04 : 0.07 }, 0.35)
    .fromTo(pick('.hero-sub'), { autoAlpha: 0, y: 24 * offset }, { autoAlpha: 1, y: 0, duration: duration(0.8) }, 0.7)
    .fromTo(pick('.hero-cta > *'), { autoAlpha: 0, y: 24 * offset },
      { autoAlpha: 1, y: 0, duration: duration(0.7), stagger: 0.12, clearProps: 'transform' }, 0.85);
}

export function bump(element) {
  if (!element || reducedMotion) return;
  gsap.fromTo(element, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)', clearProps: 'transform' });
}

export function fadeIn(elements, options = {}) {
  if (reducedMotion) return;
  gsap.fromTo(elements, { autoAlpha: 0, y: 14 },
    { autoAlpha: 1, y: 0, duration: duration(0.45), stagger: 0.05, ease: 'power3.out', clearProps: 'transform', ...options });
}

export function shake(element) {
  if (reducedMotion) return;
  gsap.fromTo(element, { x: -9 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.25)', clearProps: 'transform' });
}

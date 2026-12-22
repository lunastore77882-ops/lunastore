import { $, esc } from './utils.js';
import { state } from './state.js';
import { reducedMotion } from './motion.js';
import { animateSlide } from './animations.js';

const FALLBACK_BANNER = {
  badge: 'LUNA',
  title: 'Gözəlliyiniz üçün seçilmiş kolleksiya',
  subtitle: 'Kosmetika, baxım, ev təmizliyi və qadın geyimləri bir ünvanda.',
  image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=1400&q=80'
};

let swiper = null;

function slideTemplate(banner, index) {
  const { heroTitle, heroSubtitle, heroPrimaryText, heroSecondaryText } = state.store.settings;
  // Parametrlərdəki hero mətni yalnız birinci slaydı əvəz edir.
  const title = (index === 0 && heroTitle) || banner.title;
  const subtitle = (index === 0 && heroSubtitle) || banner.subtitle;
  const words = String(title || '').split(/\s+/).filter(Boolean)
    .map(word => `<span class="word"><span>${esc(word)}</span></span>`).join(' ');
  const heading = index === 0 ? 'h1' : 'h2';
  return `
    <div class="swiper-slide hero-slide">
      <div class="hero-media">
        <img src="${esc(banner.image)}" alt="" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} />
      </div>
      <div class="hero-shade"></div>
      <div class="hero-content">
        ${banner.badge ? `<span class="hero-badge">${esc(banner.badge)}</span>` : ''}
        <${heading} class="hero-title" aria-label="${esc(title)}">${words}</${heading}>
        ${subtitle ? `<p class="hero-sub">${esc(subtitle)}</p>` : ''}
        <div class="hero-cta">
          <a href="#mehsullar" class="btn btn-primary shine magnetic">${esc(heroPrimaryText || 'Alış-verişə başla')} <i data-lucide="arrow-right" class="w-4 h-4"></i></a>
          ${heroSecondaryText ? `<a href="#kateqoriyalar" class="btn btn-glass shine magnetic">${esc(heroSecondaryText)}</a>` : ''}
        </div>
      </div>
    </div>`;
}

export function renderHero() {
  const banners = state.store.banners.length ? state.store.banners : [FALLBACK_BANNER];
  const multiple = banners.length > 1;
  $('#bannerSlides').innerHTML = banners.map(slideTemplate).join('');
  $('.hero-controls').hidden = !multiple;
  swiper?.destroy();
  swiper = new window.Swiper('#heroSwiper', {
    loop: multiple,
    speed: 900,
    effect: 'fade',
    fadeEffect: { crossFade: true },
    autoplay: multiple && !reducedMotion ? { delay: 6000, disableOnInteraction: false, pauseOnMouseEnter: true } : false,
    pagination: { el: '.hero-controls .swiper-pagination', clickable: true },
    navigation: { prevEl: '#heroPrev', nextEl: '#heroNext' },
    on: {
      slideChangeTransitionStart: instance => animateSlide(instance.slides[instance.activeIndex])
    }
  });
}

export const animateActiveSlide = delay => swiper && animateSlide(swiper.slides[swiper.activeIndex], delay);

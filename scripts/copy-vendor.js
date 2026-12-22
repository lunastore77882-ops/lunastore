// Vercel `public/` qovluğunu CDN-dən verir; kitabxana faylları build zamanı ora köçürülür.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FILES = {
  'gsap/gsap.min.js': 'gsap/dist/gsap.min.js',
  'gsap/ScrollTrigger.min.js': 'gsap/dist/ScrollTrigger.min.js',
  'lenis/lenis.css': 'lenis/dist/lenis.css',
  'lenis/lenis.min.js': 'lenis/dist/lenis.min.js',
  'swiper/swiper-bundle.min.css': 'swiper/swiper-bundle.min.css',
  'swiper/swiper-bundle.min.js': 'swiper/swiper-bundle.min.js'
};

for (const [target, source] of Object.entries(FILES)) {
  const destination = path.join(ROOT, 'public', 'vendor', target);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'node_modules', source), destination);
}
console.log(`${Object.keys(FILES).length} vendor faylı public/vendor qovluğuna köçürüldü.`);

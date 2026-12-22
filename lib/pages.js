const fs = require('fs');
const path = require('path');
const { publicSettings } = require('./settings');

// Şablonlar public/ xaricindədir ki, Vercel onları doldurulmamış halda statik verməsin.
const VIEWS_DIR = path.join(__dirname, '..', 'views');
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ENTITIES[char]);

// HTML fayllarındakı {{açar}} yerlərini parametrlərlə doldurur (SEO üçün server tərəfdə).
function renderPage(file, db) {
  const settings = publicSettings(db);
  const cashbackOnlyText = /\{cashback\}|k[əe]şb[əe]k|cashback/i.test(settings.announcementText);
  const showAnnouncement = settings.announcementEnabled && settings.announcementText &&
    (settings.cashbackEnabled || !cashbackOnlyText);
  const values = {
    ...settings,
    announcementHidden: showAnnouncement ? '' : 'hidden',
    cashbackHidden: settings.cashbackEnabled ? '' : 'hidden'
  };
  // Yeganə HTML qaytaran sahə: mətn əvvəlcə təmizlənir, sonra keşbek faizi vurğulanır.
  const announcement = esc(settings.announcementText).replaceAll('{cashback}',
    `<span class="text-rose-300 font-extrabold">${esc(settings.cashbackPercent)}%</span>`);
  const template = fs.readFileSync(path.join(VIEWS_DIR, file), 'utf8');
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => (key === 'announcement' ? announcement : esc(values[key])));
}

module.exports = { renderPage };

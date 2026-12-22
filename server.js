const express = require('express');
const session = require('express-session');
const crypto = require('crypto');
const path = require('path');
const PgSession = require('connect-pg-simple')(session);
const { asyncHandler } = require('./lib/async');
const { DATABASE_URL, pool, init, readDB, readUpload } = require('./lib/db');
const { getSettings } = require('./lib/settings');
const { themeCss } = require('./lib/theme');
const { renderPage } = require('./lib/pages');
const { isUnderMaintenance } = require('./lib/session');
const storeRoutes = require('./routes/store');
const admin = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
if (process.env.VERCEL) app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  next();
});

// Bazaya yüklənmiş şəkillər (sessiyadan əvvəl, CDN keşləyə bilsin deyə).
app.get('/uploads/:name', asyncHandler(async (req, res, next) => {
  const file = await readUpload(req.params.name);
  if (!file) return next();
  res.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable').type(file.type).send(file.data);
}));

app.use(express.static(path.join(__dirname, 'public'), { index: false }));
const VENDOR_DIRS = { gsap: 'gsap/dist', lenis: 'lenis/dist', swiper: 'swiper' };
for (const [name, dir] of Object.entries(VENDOR_DIRS)) {
  app.use(`/vendor/${name}`, express.static(path.join(__dirname, 'node_modules', dir), { maxAge: '7d' }));
}

app.use(express.json({ limit: '1mb' }));
// Sessiya cədvəli sorğudan əvvəl mövcud olmalıdır.
app.use(asyncHandler(async (req, res, next) => {
  await init();
  next();
}));

// Vercel-də hər nüsxə eyni açarı istifadə etməlidir, ona görə təsadüfi açar yalnız lokal fayl rejimi üçündür.
const sessionSecret = process.env.SESSION_SECRET || (DATABASE_URL
  ? crypto.createHash('sha256').update(`luna-session:${DATABASE_URL}`).digest('hex')
  : crypto.randomBytes(32).toString('hex'));

app.use(session({
  store: pool ? new PgSession({ pool }) : undefined,
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24, sameSite: 'lax', secure: 'auto' }
}));

// Səhifə marşrutları (parametrlər server tərəfdə HTML-ə yerləşdirilir)
function sendPage(file) {
  return asyncHandler(async (req, res) => {
    const db = await readDB();
    if (file !== 'admin.html' && isUnderMaintenance(req, db)) {
      return res.status(503).set('Retry-After', '3600').send(renderPage('maintenance.html', db));
    }
    res.set('Cache-Control', 'no-cache').send(renderPage(file, db));
  });
}

app.get('/', sendPage('index.html'));
app.get('/cabinet', sendPage('cabinet.html'));
app.get('/admin', sendPage('admin.html'));
app.get('/index.html', (req, res) => res.redirect(301, '/'));
app.get('/cabinet.html', (req, res) => res.redirect(301, '/cabinet'));
app.get('/admin.html', (req, res) => res.redirect(301, '/admin'));
app.get('/maintenance.html', (req, res) => res.redirect(302, '/'));
app.get('/theme.css', asyncHandler(async (req, res) => {
  res.type('css').set('Cache-Control', 'no-cache').send(themeCss(getSettings(await readDB())));
}));

app.use('/api/admin', admin.router);
app.use('/api', storeRoutes);

app.use((error, req, res, next) => {
  const status = error.status || (error.name === 'MulterError' ? 400 : 500);
  if (status === 500 || status === 503) console.error(error);
  if (res.headersSent) return next(error);
  let message = status === 500 ? 'Serverdə xəta baş verdi' : error.message;
  if (error.code === 'LIMIT_FILE_SIZE') message = 'Şəkil 4 MB-dan böyük olmamalıdır';
  res.status(status).json({ error: message });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log('========================================');
    console.log(`🌙 LUNA Onlayn Mağaza işə düşdü!`);
    console.log(`Mağaza:         http://localhost:${PORT}`);
    console.log(`Şəxsi Kabinet:  http://localhost:${PORT}/cabinet`);
    console.log(`Admin Panel:    http://localhost:${PORT}/admin`);
    console.log(`Baza:           ${pool ? 'Postgres' : 'data/db.json'}`);
    console.log(`Admin Login:    ${admin.ADMIN_LOGIN}`);
    if (!process.env.ADMIN_PASS) {
      console.log(`Parol:          ${admin.ADMIN_PASS}  (dəyişmək üçün ADMIN_PASS mühit dəyişənini təyin edin)`);
    }
    console.log('========================================');
  });
}

module.exports = app;

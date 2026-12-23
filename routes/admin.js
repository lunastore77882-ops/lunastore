const express = require('express');
const { asyncHandler } = require('../lib/async');
const { readDB, updateDB, saveUpload } = require('../lib/db');
const { CURRENCIES, ValidationError, publicSettings, validateSettings } = require('../lib/settings');
const {
  MIN_PASSWORD_LENGTH, EMAIL_PATTERN, hashPassword, verifyPassword, safeEqual, normalizePhone,
  findUserByLogin, adminUserView, loginLimiter
} = require('../lib/security');
const { startSession, currentAdmin, requireAdmin } = require('../lib/session');
const { upload, uploadName } = require('../lib/upload');
const { ORDER_STATUSES, statusesFor, withTracking } = require('../lib/orders');
const { recordCashback } = require('../lib/cashback');

const ADMIN_LOGIN = process.env.ADMIN_LOGIN || 'admin';
// İnternetdə açıq defolt parol olmasın deyə Vercel-də ADMIN_PASS mütləqdir.
const ADMIN_PASS = process.env.ADMIN_PASS || (process.env.VERCEL ? '' : 'admin123');
const ROLES = ['customer', 'admin'];
const STATUSES = ['active', 'blocked'];

const router = express.Router();

router.post('/login', loginLimiter(), asyncHandler(async (req, res, next) => {
  const login = String(req.body.login || '');
  const password = String(req.body.password || '');
  let admin = null;
  if (ADMIN_PASS && safeEqual(login, ADMIN_LOGIN) && safeEqual(password, ADMIN_PASS)) {
    admin = { userId: null };
  } else {
    const user = findUserByLogin(await readDB(), login);
    if (user && user.role === 'admin' && user.status === 'active' && verifyPassword(password, user.passwordHash)) {
      admin = { userId: user.id, version: user.sessionVersion || 0 };
    }
  }
  if (!admin) {
    const error = !ADMIN_PASS && login === ADMIN_LOGIN
      ? 'Vercel-də ADMIN_PASS mühit dəyişəni təyin edilməyib'
      : 'Login və ya parol yanlışdır';
    return res.status(401).json({ error });
  }
  startSession(req, null, next, () => res.json({ ok: true }), { admin });
}));

router.post('/logout', (req, res) => {
  delete req.session.admin;
  res.json({ ok: true });
});

router.get('/status', asyncHandler(async (req, res) => {
  res.json({ isAdmin: !!currentAdmin(req, await readDB()) });
}));

// Public, lightweight polling endpoint for the Luna Android admin app.
// This route intentionally stays above requireAdmin so the app can monitor
// orders without embedding an admin password or a separate notification key.
router.get('/latest-order', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  const db = await readDB();
  const orders = Array.isArray(db.orders) ? db.orders : [];
  const latest = [...orders].reverse().find(order => order.status === 'Sifariş alındı');
  if (!latest) return res.json({ id: 0, status: '' });

  const id = Number(latest.id);
  const total = Number(latest.total);
  res.json({
    id: Number.isFinite(id) ? id : 0,
    customer_name: String(latest.customerName || '').trim(),
    total_amount: Number.isFinite(total) ? Math.round(total * 100) / 100 : 0,
    created_at: String(latest.createdAtISO || latest.createdAt || ''),
    status: String(latest.status || '')
  });
}));

router.use(requireAdmin);

const findById = (list, id, message) => {
  const item = list.find(entry => entry.id === Number(id));
  if (!item) throw Object.assign(new ValidationError(message), { status: 404 });
  return item;
};

const requiredText = (value, label, max = 80) => {
  const result = String(value ?? '').trim();
  if (!result) throw new ValidationError(`${label} boş ola bilməz`);
  if (result.length > max) throw new ValidationError(`${label} ən çox ${max} simvol ola bilər`);
  return result;
};

router.get('/data', asyncHandler(async (req, res) => {
  const db = await readDB();
  res.json({
    settings: publicSettings(db),
    currencies: CURRENCIES,
    banners: db.banners,
    categories: db.categories,
    products: db.products,
    orders: db.orders.map(withTracking),
    orderStatuses: ORDER_STATUSES,
    users: db.users.map(adminUserView),
    currentUserId: req.session.admin.userId
  });
}));

// Cihazdan şəkil yükləmə endpointi
router.post('/upload', upload.single('image'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Şəkil seçilməyib' });
  const name = uploadName(req.file);
  await saveUpload(name, req.file.mimetype, req.file.buffer);
  res.json({ url: `/uploads/${name}` });
}));

// --- PARAMETRLƏR ---
router.put('/settings', asyncHandler(async (req, res) => {
  const changes = validateSettings(req.body);
  res.json(await updateDB(db => {
    db.settings = { ...db.settings, ...changes };
    return publicSettings(db);
  }));
}));

// --- İSTİFADƏÇİLƏR ---
function userFields(body, db, existing) {
  const name = requiredText(body.name, 'Ad', 60);
  const surname = String(body.surname ?? '').trim().slice(0, 60);
  const phone = requiredText(body.phone, 'Telefon', 30);
  const email = String(body.email ?? '').trim().toLowerCase();
  const role = body.role || 'customer';
  const status = body.status || 'active';
  const password = String(body.password ?? '');

  if (email && !EMAIL_PATTERN.test(email)) throw new ValidationError('E-poçt ünvanı düzgün deyil');
  if (!ROLES.includes(role)) throw new ValidationError('Rol düzgün deyil');
  if (!STATUSES.includes(status)) throw new ValidationError('Status düzgün deyil');
  if ((!existing || password) && password.length < MIN_PASSWORD_LENGTH) {
    throw new ValidationError(`Parol ən azı ${MIN_PASSWORD_LENGTH} simvol olmalıdır`);
  }
  const others = db.users.filter(u => u !== existing);
  if (others.some(u => normalizePhone(u.phone) === normalizePhone(phone))) {
    throw new ValidationError('Bu telefon nömrəsi başqa istifadəçidə var');
  }
  if (email && others.some(u => (u.email || '').toLowerCase() === email)) {
    throw new ValidationError('Bu e-poçt başqa istifadəçidə var');
  }
  return {
    fields: { name, surname, fullName: `${name} ${surname}`.trim(), phone, email, role, status },
    password
  };
}

router.post('/users', asyncHandler(async (req, res) => {
  res.json(await updateDB(db => {
    const { fields, password } = userFields(req.body, db);
    const user = {
      id: Date.now(),
      ...fields,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
      cardNumber: 'LN-' + Math.floor(100000 + Math.random() * 900000),
      cashbackBalance: 0
    };
    db.users.push(user);
    return adminUserView(user);
  }));
}));

router.put('/users/:id', asyncHandler(async (req, res) => {
  const { user, isSelf } = await updateDB(db => {
    const user = findById(db.users, req.params.id, 'İstifadəçi tapılmadı');
    const { fields, password } = userFields(req.body, db, user);
    const isSelf = req.session.admin.userId === user.id;
    if (isSelf && (fields.role !== 'admin' || fields.status !== 'active')) {
      throw new ValidationError('Öz admin hesabınızın rolunu və ya statusunu dəyişə bilməzsiniz');
    }
    Object.assign(user, fields);
    if (password) {
      user.passwordHash = hashPassword(password);
      user.sessionVersion = (user.sessionVersion || 0) + 1;
    }
    return { user, isSelf };
  });
  if (isSelf) req.session.admin.version = user.sessionVersion || 0;
  res.json(adminUserView(user));
}));

router.delete('/users/:id', asyncHandler(async (req, res) => {
  await updateDB(db => {
    const user = findById(db.users, req.params.id, 'İstifadəçi tapılmadı');
    if (req.session.admin.userId === user.id) throw new ValidationError('Öz hesabınızı silə bilməzsiniz');
    db.users = db.users.filter(u => u !== user);
  });
  res.json({ ok: true });
}));

// --- KATEQORİYALAR ---
router.post('/categories', asyncHandler(async (req, res) => {
  const name = requiredText(req.body.name, 'Kateqoriya adı');
  const category = { id: Date.now(), name, isClothing: !!req.body.isClothing, subcategories: [] };
  await updateDB(db => { db.categories.push(category); });
  res.json(category);
}));

router.put('/categories/:id', asyncHandler(async (req, res) => {
  const name = requiredText(req.body.name, 'Kateqoriya adı');
  res.json(await updateDB(db => {
    const category = findById(db.categories, req.params.id, 'Kateqoriya tapılmadı');
    category.name = name;
    category.isClothing = !!req.body.isClothing;
    return category;
  }));
}));

router.delete('/categories/:id', asyncHandler(async (req, res) => {
  await updateDB(db => {
    db.categories = db.categories.filter(c => c.id !== Number(req.params.id));
  });
  res.json({ ok: true });
}));

router.post('/categories/:id/subcategories', asyncHandler(async (req, res) => {
  const name = requiredText(req.body.name, 'Alt kateqoriya adı');
  const sub = { id: Date.now(), name };
  await updateDB(db => {
    const category = findById(db.categories, req.params.id, 'Kateqoriya tapılmadı');
    category.subcategories ??= [];
    category.subcategories.push(sub);
  });
  res.json(sub);
}));

router.put('/categories/:catId/subcategories/:subId', asyncHandler(async (req, res) => {
  const name = requiredText(req.body.name, 'Alt kateqoriya adı');
  res.json(await updateDB(db => {
    const category = findById(db.categories, req.params.catId, 'Kateqoriya tapılmadı');
    const sub = findById(category.subcategories || [], req.params.subId, 'Alt kateqoriya tapılmadı');
    sub.name = name;
    return sub;
  }));
}));

router.delete('/categories/:catId/subcategories/:subId', asyncHandler(async (req, res) => {
  await updateDB(db => {
    const category = db.categories.find(c => c.id === Number(req.params.catId));
    if (category?.subcategories) {
      category.subcategories = category.subcategories.filter(s => s.id !== Number(req.params.subId));
    }
  });
  res.json({ ok: true });
}));

// --- MƏHSULLAR ---
function productFields(body) {
  return {
    name: body.name,
    categoryId: Number(body.categoryId),
    subcategoryId: body.subcategoryId ? Number(body.subcategoryId) : null,
    price: Number(body.price),
    discount: Number(body.discount || 0),
    stock: Number(body.stock || 0),
    isNew: !!body.isNew,
    showAbout: !!body.showAbout,
    about: body.about || '',
    showIngredients: !!body.showIngredients,
    ingredients: body.ingredients || '',
    showUsage: !!body.showUsage,
    usage: body.usage || '',
    sizes: Array.isArray(body.sizes) ? body.sizes : [],
    colorVariants: Array.isArray(body.colorVariants) ? body.colorVariants : [],
    image: body.image || 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=600&q=80'
  };
}

function validateProduct(body) {
  const required = ['name', 'categoryId', 'subcategoryId', 'price', 'discount', 'stock', 'isNew',
    'showAbout', 'about', 'showIngredients', 'ingredients', 'showUsage', 'usage', 'sizes', 'colorVariants', 'image'];
  if (required.some(key => !Object.hasOwn(body, key)) ||
      !Array.isArray(body.sizes) || !Array.isArray(body.colorVariants) ||
      typeof body.name !== 'string' || !body.name.trim() ||
      !body.categoryId || !Number.isFinite(Number(body.categoryId)) || !(Number(body.price) >= 0) ||
      !Number.isFinite(Number(body.discount)) || !Number.isFinite(Number(body.stock))) {
    throw new ValidationError('Məhsul məlumatları natamam və ya yanlışdır');
  }
}

router.post('/products', asyncHandler(async (req, res) => {
  validateProduct(req.body);
  const product = { id: Date.now(), ...productFields(req.body) };
  await updateDB(db => { db.products.unshift(product); });
  res.json(product);
}));

router.put('/products/:id', asyncHandler(async (req, res) => {
  res.json(await updateDB(db => {
    const product = findById(db.products, req.params.id, 'Məhsul tapılmadı');
    validateProduct(req.body);
    Object.assign(product, productFields(req.body));
    return product;
  }));
}));

router.patch('/products/:id/stock', asyncHandler(async (req, res) => {
  const stock = Number(req.body.stock);
  if (!Number.isInteger(stock) || stock < 0) throw new ValidationError('Stok sayı düzgün deyil');
  res.json(await updateDB(db => {
    const product = findById(db.products, req.params.id, 'Məhsul tapılmadı');
    product.stock = stock;
    return product;
  }));
}));

router.delete('/products/:id', asyncHandler(async (req, res) => {
  await updateDB(db => {
    db.products = db.products.filter(p => p.id !== Number(req.params.id));
  });
  res.json({ ok: true });
}));

// --- BANNERLƏR ---
function bannerFields(body) {
  return {
    title: requiredText(body.title, 'Banner başlığı', 120),
    subtitle: String(body.subtitle || '').slice(0, 240),
    badge: String(body.badge || 'REKLAM').slice(0, 40),
    image: requiredText(body.image, 'Banner şəkli', 500)
  };
}

router.post('/banners', asyncHandler(async (req, res) => {
  const banner = { id: Date.now(), ...bannerFields(req.body) };
  await updateDB(db => { db.banners.unshift(banner); });
  res.json(banner);
}));

router.put('/banners/:id', asyncHandler(async (req, res) => {
  const fields = bannerFields(req.body);
  res.json(await updateDB(db => {
    const banner = findById(db.banners, req.params.id, 'Banner tapılmadı');
    Object.assign(banner, fields);
    return banner;
  }));
}));

router.delete('/banners/:id', asyncHandler(async (req, res) => {
  await updateDB(db => {
    db.banners = db.banners.filter(b => b.id !== Number(req.params.id));
  });
  res.json({ ok: true });
}));

// --- SİFARİŞLƏR ---
router.patch('/orders/:id/status', asyncHandler(async (req, res) => {
  const { status } = req.body;
  res.json(await updateDB(db => {
    const order = findById(db.orders, req.params.id, 'Sifariş tapılmadı');
    if (!statusesFor(order).includes(status)) throw new ValidationError('Status düzgün deyil');
    order.status = status;
    // "Sifariş alındı"dan sonrakı istənilən status sifarişin təsdiqi sayılır.
    const confirmed = status !== ORDER_STATUSES[0];

    if (confirmed && !order.stockDeducted) {
      for (const item of order.items) {
        const product = db.products.find(p => p.id === item.productId);
        if (product) product.stock = Math.max(0, product.stock - item.qty);
      }
      order.stockDeducted = true;
    }

    if (confirmed && !order.cashbackCredited && order.userId) {
      const user = db.users.find(u => u.id === order.userId);
      if (user) {
        if (order.cashbackEarned > 0) recordCashback(user, 'earn', order.cashbackEarned, order.id);
        order.cashbackCredited = true;
      }
    }

    return withTracking(order);
  }));
}));

router.delete('/orders/:id', asyncHandler(async (req, res) => {
  await updateDB(db => {
    const order = findById(db.orders, req.params.id, 'Sifariş tapılmadı');
    db.orders = db.orders.filter(entry => entry !== order);
  });
  res.json({ ok: true });
}));

module.exports = { router, ADMIN_LOGIN, ADMIN_PASS };

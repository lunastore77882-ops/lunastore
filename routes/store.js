const express = require('express');
const { asyncHandler } = require('../lib/async');
const { readDB, updateDB } = require('../lib/db');
const { getSettings, publicSettings } = require('../lib/settings');
const {
  MIN_PASSWORD_LENGTH, EMAIL_PATTERN, hashPassword, verifyPassword, normalizePhone,
  findUserByLogin, publicUser, loginLimiter
} = require('../lib/security');
const { startSession, currentUser, blockDuringMaintenance } = require('../lib/session');
const { PICKUP, ORDER_STATUSES, withTracking } = require('../lib/orders');
const { roundMoney, recordCashback } = require('../lib/cashback');

const router = express.Router();

const fail = (status, message) => Object.assign(new Error(message), { status });

router.get('/store', blockDuringMaintenance, asyncHandler(async (req, res) => {
  const db = await readDB();
  const settings = publicSettings(db);
  res.json({
    settings,
    banners: db.banners,
    categories: db.categories,
    products: db.products,
    cashbackPercent: settings.cashbackPercent
  });
}));

router.post('/register', blockDuringMaintenance, asyncHandler(async (req, res, next) => {
  const field = key => String(req.body[key] ?? '').trim();
  const name = field('name');
  const surname = field('surname');
  const phone = field('phone');
  const email = field('email').toLowerCase();
  const password = String(req.body.password ?? '');

  if (!name || !surname || !phone || !password) {
    return res.status(400).json({ error: 'Ad, Soyad, Telefon və Şifrə mütləqdir' });
  }
  if (name.length > 60 || surname.length > 60 || phone.length > 30) {
    return res.status(400).json({ error: 'Məlumatlar həddən artıq uzundur' });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Şifrə ən azı ${MIN_PASSWORD_LENGTH} simvol olmalıdır` });
  }
  if (email && !EMAIL_PATTERN.test(email)) return res.status(400).json({ error: 'E-poçt ünvanı düzgün deyil' });

  const passwordHash = hashPassword(password);
  const user = await updateDB(db => {
    if (db.users.some(u => normalizePhone(u.phone) === normalizePhone(phone))) {
      throw fail(400, 'Bu telefon nömrəsi artıq qeydiyyatdan keçib');
    }
    if (email && findUserByLogin(db, email)) throw fail(400, 'Bu e-poçt artıq qeydiyyatdan keçib');
    const created = {
      id: Date.now(),
      name,
      surname,
      fullName: `${name} ${surname}`,
      email,
      phone,
      passwordHash,
      role: 'customer',
      status: 'active',
      createdAt: new Date().toISOString(),
      cardNumber: 'LN-' + Math.floor(100000 + Math.random() * 900000),
      cashbackBalance: 0
    };
    db.users.push(created);
    return created;
  });
  startSession(req, user, next, () => res.json({ user: publicUser(user) }));
}));

router.post('/login', loginLimiter(), blockDuringMaintenance, asyncHandler(async (req, res, next) => {
  // Köhnə klientlər `phone` göndərir; yeni forma telefon və ya e-poçt qəbul edir.
  const user = findUserByLogin(await readDB(), req.body.login ?? req.body.phone);
  if (!user || !verifyPassword(req.body.password, user.passwordHash)) {
    return res.status(401).json({ error: 'Telefon/e-poçt və ya şifrə yanlışdır' });
  }
  if (user.status === 'blocked') {
    return res.status(403).json({ error: 'Hesabınız bloklanıb. Mağaza ilə əlaqə saxlayın.' });
  }
  startSession(req, user, next, () => res.json({ user: publicUser(user) }));
}));

router.post('/logout', (req, res) => {
  delete req.session.userId;
  delete req.session.userVersion;
  res.json({ ok: true });
});

router.get('/me', asyncHandler(async (req, res) => {
  const db = await readDB();
  const user = currentUser(req, db);
  const { cashbackEnabled } = getSettings(db);
  if (!user) return res.json({ user: null, orders: [], cashbackEnabled });
  res.json({
    user: publicUser(user),
    orders: db.orders.filter(o => o.userId === user.id).reverse().map(withTracking),
    cashbackEnabled,
    cashbackHistory: (user.cashbackHistory || []).slice(-20).reverse()
  });
}));

// Sifariş vermək (Mütləq giriş tələb edir!)
function createOrder(req, db) {
  const user = currentUser(req, db);
  if (!user) throw fail(401, 'Sifariş vermək üçün mütləq şəxsi kabinetə daxil olun!');

  const { items, deliveryType, address, mapCoords, note, paymentMethod } = req.body;
  if (!Array.isArray(items) || !items.length) throw fail(400, 'Səbət boşdur');

  const settings = getSettings(db);
  let subtotal = 0;
  const orderItems = [];

  for (const item of items) {
    const product = db.products.find(p => p.id === item.productId);
    const qty = Number(item.qty);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 999) continue;
    const price = Number((product.price * (1 - (product.discount || 0) / 100)).toFixed(2));
    const variant = (product.colorVariants || []).find(v => v.color === item.color);
    subtotal += price * qty;
    orderItems.push({
      productId: product.id,
      name: product.name,
      size: item.size || null,
      color: item.color || null,
      image: (variant && variant.image) || product.image || '',
      qty,
      price
    });
  }
  if (!orderItems.length) throw fail(400, 'Səbətdəki məhsullar tapılmadı');

  // Stok məhsul üzrədir, ona görə fərqli rəng/ölçü sətirləri birlikdə yoxlanılır.
  for (const product of db.products) {
    const wanted = orderItems.reduce((sum, i) => sum + (i.productId === product.id ? i.qty : 0), 0);
    if (wanted > product.stock) throw fail(409, `"${product.name}" üçün stokda cəmi ${product.stock} ədəd var`);
  }

  subtotal = roundMoney(subtotal);
  const pickup = deliveryType === 'pickup';
  const freeDelivery = settings.freeDeliveryThreshold > 0 && subtotal >= settings.freeDeliveryThreshold;
  const deliveryFee = pickup || freeDelivery ? 0 : settings.deliveryFee;
  const payable = roundMoney(subtotal + deliveryFee);

  const requested = Number(req.body.cashbackAmount ?? 0);
  if (!Number.isFinite(requested) || requested < 0) throw fail(400, 'Keşbek məbləği düzgün deyil');
  if (requested > 0 && !settings.cashbackEnabled) throw fail(409, 'Keşbek funksiyası hazırda deaktivdir');
  if (roundMoney(requested) > (user.cashbackBalance || 0)) {
    throw fail(409, 'Keşbek balansınız kifayət etmir. Məbləği yoxlayın.');
  }
  const cashbackUsed = Math.min(roundMoney(requested), payable);
  // Yeni keşbek yalnız pulla ödənilən məhsul məbləğindən hesablanır.
  const earningBase = subtotal - Math.min(cashbackUsed, subtotal);
  const now = new Date();

  const order = {
    id: Math.floor(10000 + Math.random() * 90000),
    userId: user.id,
    customerName: user.fullName || user.name,
    customerPhone: user.phone,
    deliveryType: pickup ? PICKUP : 'Çatdırılma',
    address: pickup ? 'Mağazadan götürülmə' : String(address || '').slice(0, 300),
    mapCoords: pickup || !Number.isFinite(mapCoords?.lat) || !Number.isFinite(mapCoords?.lng)
      ? null : { lat: mapCoords.lat, lng: mapCoords.lng },
    note: String(note || '').slice(0, 500),
    paymentMethod: settings.paymentMethods.includes(paymentMethod) ? paymentMethod : settings.paymentMethods[0],
    items: orderItems,
    subtotal,
    deliveryFee,
    cashbackUsed,
    total: roundMoney(payable - cashbackUsed),
    cashbackEarned: settings.cashbackEnabled ? roundMoney(earningBase * settings.cashbackPercent / 100) : 0,
    cashbackCredited: false,
    stockDeducted: false,
    status: ORDER_STATUSES[0],
    // Vercel serverləri UTC-də işləyir.
    createdAt: now.toLocaleString('az-AZ', { timeZone: 'Asia/Baku' }),
    createdAtISO: now.toISOString()
  };

  db.orders.push(order);
  if (cashbackUsed > 0) recordCashback(user, 'spend', cashbackUsed, order.id);
  return { order, user: publicUser(user) };
}

router.post('/orders', blockDuringMaintenance, asyncHandler(async (req, res) => {
  res.json(await updateDB(db => createOrder(req, db)));
}));

module.exports = router;

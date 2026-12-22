const crypto = require('crypto');

const MIN_PASSWORD_LENGTH = 6;
const EMAIL_PATTERN = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [scheme, salt, hash] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

function safeEqual(a, b) {
  const digest = value => crypto.createHash('sha256').update(String(value)).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}

const normalizePhone = phone => String(phone || '').replace(/[\s\-()]/g, '');

function findUserByLogin(db, login) {
  const value = String(login || '').trim();
  if (!value) return null;
  if (value.includes('@')) {
    const email = value.toLowerCase();
    return db.users.find(u => u.email && u.email.toLowerCase() === email) || null;
  }
  const phone = normalizePhone(value);
  return db.users.find(u => normalizePhone(u.phone) === phone) || null;
}

// Təhlükəsiz sahələr: parol heşi heç vaxt brauzerə göndərilmir.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    surname: user.surname || '',
    fullName: user.fullName || user.name,
    email: user.email || '',
    phone: user.phone,
    cardNumber: user.cardNumber,
    cashbackBalance: user.cashbackBalance
  };
}

function adminUserView(user) {
  return { ...publicUser(user), role: user.role, status: user.status, createdAt: user.createdAt };
}

// Uğursuz giriş cəhdlərini məhdudlaşdırır (brute-force qarşısı).
function loginLimiter({ max = 8, windowMs = 15 * 60 * 1000 } = {}) {
  const attempts = new Map();
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    const entry = attempts.get(key);
    if (entry && now - entry.start > windowMs) attempts.delete(key);
    if (attempts.get(key)?.count >= max) {
      return res.status(429).json({ error: 'Çox sayda uğursuz cəhd. 15 dəqiqə sonra yenidən yoxlayın.' });
    }
    res.on('finish', () => {
      if (res.statusCode === 401) {
        const current = attempts.get(key) || { count: 0, start: now };
        current.count += 1;
        attempts.set(key, current);
      } else if (res.statusCode < 400) {
        attempts.delete(key);
      }
    });
    next();
  };
}

module.exports = {
  MIN_PASSWORD_LENGTH,
  EMAIL_PATTERN,
  hashPassword,
  verifyPassword,
  safeEqual,
  normalizePhone,
  findUserByLogin,
  publicUser,
  adminUserView,
  loginLimiter
};

const { EMAIL_PATTERN } = require('./security');

const CURRENCIES = { AZN: '₼', USD: '$', EUR: '€', TRY: '₺' };

const DEFAULT_SETTINGS = {
  storeName: 'Luna',
  logo: '/logo-web.png',
  favicon: '/logo-web.png',
  description: 'Kosmetika, dəriyə qulluq, ev təmizliyi və müasir qadın geyimlərinin etibarlı onlayn ünvanı.',
  phone: '',
  email: '',
  address: '',
  whatsapp: '',
  instagram: '',
  telegram: '',
  heroTitle: '',
  heroSubtitle: '',
  heroPrimaryText: 'Alış-verişə başla',
  heroSecondaryText: 'Kateqoriyalar',
  announcementEnabled: true,
  announcementText: '🌙 Luna Loyallıq Proqramı: Hər sifarişdən {cashback} keşbek qazanın!',
  cashbackEnabled: true,
  cashbackPercent: 5,
  deliveryFee: 0,
  freeDeliveryThreshold: 0,
  paymentMethods: ['Nağd ödəniş', 'Kartla ödəniş (çatdırılma zamanı)'],
  primaryColor: '#1c1917',
  accentColor: '#e11d48',
  currency: 'AZN',
  maintenanceMode: false,
  maintenanceText: 'Saytda texniki işlər aparılır. Tezliklə yenidən xidmətinizdəyik.'
};

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

function getSettings(db) {
  return { ...DEFAULT_SETTINGS, ...db.settings };
}

function publicSettings(db) {
  const settings = getSettings(db);
  return { ...settings, currencySymbol: CURRENCIES[settings.currency] || '₼' };
}

const text = (label, max, { required = false } = {}) => value => {
  const result = String(value ?? '').trim();
  if (required && !result) throw new ValidationError(`${label} boş ola bilməz`);
  if (result.length > max) throw new ValidationError(`${label} ən çox ${max} simvol ola bilər`);
  return result;
};

const number = (label, min, max) => value => {
  const result = Number(value);
  if (value === '' || value === null || !Number.isFinite(result) || result < min || result > max) {
    throw new ValidationError(`${label} ${min} – ${max} aralığında olmalıdır`);
  }
  return Math.round(result * 100) / 100;
};

const boolean = () => value => value === true || value === 'true';

const color = label => value => {
  const result = String(value || '').toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(result)) throw new ValidationError(`${label} düzgün deyil`);
  return result;
};

const assetUrl = (label, fallback) => value => {
  const result = String(value || '').trim();
  if (!result) return fallback;
  if (!/^(\/(?!\/)[\w\-./%]+|https:\/\/[^\s"'<>]+)$/.test(result)) {
    throw new ValidationError(`${label} ünvanı düzgün deyil`);
  }
  return result;
};

function parseUrl(label, value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    // aşağıdakı xəta atılır
  }
  throw new ValidationError(`${label} linki düzgün deyil`);
}

const social = (label, domain) => value => {
  const result = String(value || '').trim();
  if (!result) return '';
  if (/^@?[\w.]{2,40}$/.test(result) && !result.includes(`${domain}.`)) {
    return `https://${domain}/${result.replace(/^@/, '')}`;
  }
  return parseUrl(label, /^https?:\/\//i.test(result) ? result : `https://${result}`);
};

function whatsapp(value) {
  const result = String(value || '').trim();
  if (!result) return '';
  if (/^\+?[\d\s\-()]{7,20}$/.test(result)) {
    const digits = result.replace(/\D/g, '');
    return `https://wa.me/${digits.startsWith('0') ? `994${digits.slice(1)}` : digits}`;
  }
  return parseUrl('WhatsApp', /^https?:\/\//i.test(result) ? result : `https://${result}`);
}

const SCHEMA = {
  storeName: text('Saytın adı', 60, { required: true }),
  logo: assetUrl('Loqo', DEFAULT_SETTINGS.logo),
  favicon: assetUrl('Favicon', DEFAULT_SETTINGS.favicon),
  description: text('Qısa təsvir', 300),
  phone: text('Telefon', 40),
  email: value => {
    const result = text('E-poçt', 120)(value);
    if (result && !EMAIL_PATTERN.test(result)) throw new ValidationError('E-poçt ünvanı düzgün deyil');
    return result;
  },
  address: text('Ünvan', 250),
  whatsapp,
  instagram: social('Instagram', 'instagram.com'),
  telegram: social('Telegram', 't.me'),
  heroTitle: text('Hero başlığı', 90),
  heroSubtitle: text('Alt başlıq', 240),
  heroPrimaryText: text('Əsas düymə yazısı', 30, { required: true }),
  heroSecondaryText: text('İkinci düymə yazısı', 30),
  announcementEnabled: boolean(),
  announcementText: text('Kampaniya mətni', 200),
  cashbackEnabled: boolean(),
  cashbackPercent: number('Keşbek faizi', 0, 100),
  deliveryFee: number('Çatdırılma qiyməti', 0, 100000),
  freeDeliveryThreshold: number('Pulsuz çatdırılma limiti', 0, 1000000),
  paymentMethods: value => {
    if (!Array.isArray(value)) throw new ValidationError('Ödəniş üsulları düzgün deyil');
    const methods = [...new Set(value.map(item => text('Ödəniş üsulu', 60)(item)).filter(Boolean))];
    if (!methods.length || methods.length > 8) throw new ValidationError('1-8 arası ödəniş üsulu əlavə edin');
    return methods;
  },
  primaryColor: color('Əsas rəng'),
  accentColor: color('Vurğu rəngi'),
  currency: value => {
    if (!Object.hasOwn(CURRENCIES, value)) throw new ValidationError('Valyuta düzgün deyil');
    return value;
  },
  maintenanceMode: boolean(),
  maintenanceText: text('Texniki xidmət mətni', 300)
};

function validateSettings(input) {
  const result = {};
  for (const [key, parse] of Object.entries(SCHEMA)) {
    if (Object.hasOwn(input, key)) result[key] = parse(input[key]);
  }
  return result;
}

module.exports = { CURRENCIES, DEFAULT_SETTINGS, ValidationError, getSettings, publicSettings, validateSettings };

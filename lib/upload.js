const crypto = require('crypto');
const multer = require('multer');

// SVG qəsdən daxil edilməyib: içində skript daşıya bilir.
const IMAGE_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/x-icon': '.ico',
  'image/vnd.microsoft.icon': '.ico'
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    if (IMAGE_TYPES[file.mimetype]) return cb(null, true);
    cb(Object.assign(new Error('Yalnız JPG, PNG, WEBP, GIF, AVIF və ya ICO şəkli yükləyin'), { status: 400 }));
  },
  // Vercel funksiyalarında sorğu həcmi ~4.5 MB ilə məhdudlaşır.
  limits: { fileSize: 4 * 1024 * 1024 }
});

const uploadName = file => `${Date.now()}-${crypto.randomInt(1e6)}${IMAGE_TYPES[file.mimetype]}`;

module.exports = { upload, uploadName };

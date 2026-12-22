const { asyncHandler } = require('./async');
const { readDB } = require('./db');
const { getSettings } = require('./settings');

// Sessiya fiksasiyasının qarşısını almaq üçün girişdə yeni sessiya yaradılır.
function startSession(req, user, next, done, extra = {}) {
  const previous = { userId: req.session.userId, userVersion: req.session.userVersion, admin: req.session.admin };
  req.session.regenerate(error => {
    if (error) return next(error);
    for (const [key, value] of Object.entries(previous)) {
      if (value !== undefined) req.session[key] = value;
    }
    if (user) {
      req.session.userId = user.id;
      req.session.userVersion = user.sessionVersion || 0;
    }
    Object.assign(req.session, extra);
    done();
  });
}

// Bloklanmış və ya parolu dəyişdirilmiş istifadəçinin sessiyası etibarsız sayılır.
function currentUser(req, db) {
  const user = req.session.userId && db.users.find(u => u.id === req.session.userId);
  if (!user || user.status === 'blocked' || (user.sessionVersion || 0) !== req.session.userVersion) return null;
  return user;
}

// Admin girişi: ya əsas admin hesabı, ya da "Admin" rollu aktiv istifadəçi.
function currentAdmin(req, db) {
  const admin = req.session.admin;
  if (!admin) return null;
  if (admin.userId === null) return admin;
  const user = db.users.find(u => u.id === admin.userId);
  const valid = user && user.role === 'admin' && user.status === 'active' && (user.sessionVersion || 0) === admin.version;
  return valid ? admin : null;
}

const requireAdmin = asyncHandler(async (req, res, next) => {
  if (!currentAdmin(req, await readDB())) return res.status(401).json({ error: 'Admin girişi tələb olunur' });
  next();
});

function isUnderMaintenance(req, db) {
  return getSettings(db).maintenanceMode && !currentAdmin(req, db);
}

const blockDuringMaintenance = asyncHandler(async (req, res, next) => {
  const db = await readDB();
  if (isUnderMaintenance(req, db)) return res.status(503).json({ error: getSettings(db).maintenanceText });
  next();
});

module.exports = { startSession, currentUser, currentAdmin, requireAdmin, isUnderMaintenance, blockDuringMaintenance };

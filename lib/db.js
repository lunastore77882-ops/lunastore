const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { attachDatabasePool } = require('@vercel/functions');
const { hashPassword } = require('./security');
const { normalizeStatus } = require('./orders');
const seedData = require('../data/seed.json');

function loadEnvFile() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] !== undefined) continue;

    let value = rawValue.trim();
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvFile();

const DATABASE_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');
const UPLOAD_DIR = path.join(__dirname, '..', 'public', 'uploads');

// DATABASE_URL varsa Postgres (Neon), yoxdursa lokal fayl istifadə olunur.
const pool = DATABASE_URL
  ? new Pool({
    // pg `require` rejimini onsuz da `verify-full` kimi işlədir; açıq yazmaq xəbərdarlığı aradan qaldırır.
    connectionString: DATABASE_URL.replace('sslmode=require', 'sslmode=verify-full'),
    max: 5,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 15000
  })
  : null;

if (pool) {
  pool.on('error', error => console.error(error));
  attachDatabasePool(pool);
}

const readFile = () => JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));

function writeFile(data) {
  const tmp = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

// Köhnə qeydləri yeni formata keçirir (açıq parollar heşlənir, sifariş statusları yenilənir).
function migrate(db) {
  let changed = false;
  for (const user of db.users) {
    if (user.password !== undefined) {
      user.passwordHash = hashPassword(String(user.password));
      delete user.password;
      changed = true;
    }
    const defaults = {
      email: '',
      role: 'customer',
      status: 'active',
      createdAt: new Date(user.id > 1e12 ? user.id : Date.now()).toISOString()
    };
    for (const [key, value] of Object.entries(defaults)) {
      if (user[key] === undefined) {
        user[key] = value;
        changed = true;
      }
    }
  }
  for (const order of db.orders) {
    const status = normalizeStatus(order);
    if (order.status !== status) {
      order.status = status;
      changed = true;
    }
  }
  return changed;
}

async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    client.release();
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    client.release();
    throw error;
  }
}

function initFile() {
  if (process.env.VERCEL) {
    throw Object.assign(new Error('DATABASE_URL mühit dəyişəni təyin edilməyib (Vercel → Settings → Environment Variables).'), { status: 503 });
  }
  if (!fs.existsSync(DB_PATH)) writeFile(seedData);
  const db = readFile();
  if (migrate(db)) writeFile(db);
}

// Cədvəllər ilk sorğuda yaradılır; kilid paralel işə düşən funksiyaların toqquşmasının qarşısını alır.
const initPostgres = () => transaction(async client => {
  await client.query('SELECT pg_advisory_xact_lock(727001)');
  await client.query(`
    CREATE TABLE IF NOT EXISTS app_state (id integer PRIMARY KEY, data jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS uploads (name text PRIMARY KEY, type text NOT NULL, data bytea NOT NULL);
    CREATE TABLE IF NOT EXISTS session (sid varchar PRIMARY KEY, sess json NOT NULL, expire timestamp(6) NOT NULL);
    CREATE INDEX IF NOT EXISTS session_expire_idx ON session (expire);
  `);
  const { rowCount } = await client.query('SELECT 1 FROM app_state WHERE id = 1');
  if (rowCount) return;
  // Boş baza: lokal db.json varsa o köçürülür, yoxdursa başlanğıc kataloq yazılır.
  const data = fs.existsSync(DB_PATH) ? readFile() : structuredClone(seedData);
  migrate(data);
  await client.query('INSERT INTO app_state (id, data) VALUES (1, $1)', [JSON.stringify(data)]);
});

let ready;
function init() {
  ready ??= (async () => (pool ? initPostgres() : initFile()))().catch(error => {
    ready = undefined;
    throw error;
  });
  return ready;
}

async function readDB() {
  await init();
  if (!pool) return readFile();
  const { rows } = await pool.query('SELECT data FROM app_state WHERE id = 1');
  return rows[0].data;
}

// `mutate` sinxron olmalıdır: oxuma və yazma bir tranzaksiyada (sətir kilidi ilə) aparılır.
// Funksiya xəta atsa, heç nə yadda saxlanmır.
async function updateDB(mutate) {
  await init();
  if (!pool) {
    const db = readFile();
    const result = mutate(db);
    writeFile(db);
    return result;
  }
  return transaction(async client => {
    const { rows } = await client.query('SELECT data FROM app_state WHERE id = 1 FOR UPDATE');
    const db = rows[0].data;
    const result = mutate(db);
    await client.query('UPDATE app_state SET data = $1 WHERE id = 1', [JSON.stringify(db)]);
    return result;
  });
}

async function saveUpload(name, type, buffer) {
  await init();
  if (pool) {
    await pool.query('INSERT INTO uploads (name, type, data) VALUES ($1, $2, $3)', [name, type, buffer]);
    return;
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buffer);
}

// Fayl rejimində şəkillər public/uploads-dan statik verilir.
async function readUpload(name) {
  if (!pool) return null;
  await init();
  const { rows } = await pool.query('SELECT type, data FROM uploads WHERE name = $1', [name]);
  return rows[0] || null;
}

module.exports = { DATABASE_URL, pool, init, readDB, updateDB, saveUpload, readUpload };

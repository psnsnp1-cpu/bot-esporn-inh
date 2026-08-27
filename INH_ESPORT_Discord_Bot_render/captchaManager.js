const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const CAPTCHA_PATH = path.join(DATA_DIR, 'captcha.json');

function loadAll() {
  if (!fs.existsSync(CAPTCHA_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(CAPTCHA_PATH, 'utf8'));
  } catch (err) {
    return {};
  }
}

function saveAll(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CAPTCHA_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function key(guildId, userId) {
  return `${guildId}:${userId}`;
}

function isVerified(guildId, userId) {
  const data = loadAll();
  return Boolean(data[key(guildId, userId)]);
}

function setVerified(guildId, userId) {
  const data = loadAll();
  data[key(guildId, userId)] = { verifiedAt: Date.now() };
  saveAll(data);
}

function clearVerified(guildId, userId) {
  const data = loadAll();
  delete data[key(guildId, userId)];
  saveAll(data);
}

/**
 * Génère un code captcha lisible (sans caractères ambigus : 0/O, 1/I).
 */
function generateCode(length = 5) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

module.exports = { isVerified, setVerified, clearVerified, generateCode };

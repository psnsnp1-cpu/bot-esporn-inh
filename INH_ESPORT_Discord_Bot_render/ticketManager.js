const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const TICKETS_PATH = path.join(DATA_DIR, 'tickets.json');

function loadAll() {
  if (!fs.existsSync(TICKETS_PATH)) return {};
  return JSON.parse(fs.readFileSync(TICKETS_PATH, 'utf8'));
}

function saveAll(tickets) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TICKETS_PATH, JSON.stringify(tickets, null, 2), 'utf8');
}

function createTicket(channelId, userId, type = 'recrutement') {
  const tickets = loadAll();
  tickets[channelId] = {
    userId,
    type, // 'recrutement' | 'support'
    createdAt: Date.now(),
    messageCount: 0,
    messages: [], // {author, content, timestamp} — historique court pour les logs
    closed: false,
  };
  saveAll(tickets);
  return tickets[channelId];
}

function get(channelId) {
  const tickets = loadAll();
  return tickets[channelId];
}

function registerMessage(channelId, authorTag, content) {
  const tickets = loadAll();
  const t = tickets[channelId];
  if (!t || t.closed) return;
  t.messageCount += 1;
  // On garde un historique limité pour ne pas faire grossir le fichier indéfiniment
  t.messages.push({
    author: authorTag,
    content: (content || '').slice(0, 300),
    timestamp: Date.now(),
  });
  if (t.messages.length > 50) t.messages.shift();
  saveAll(tickets);
}

function closeTicket(channelId, closedBy) {
  const tickets = loadAll();
  const t = tickets[channelId];
  if (!t) return null;
  t.closed = true;
  t.closedAt = Date.now();
  t.closedBy = closedBy;
  saveAll(tickets);
  return t;
}

module.exports = { createTicket, get, registerMessage, closeTicket, loadAll };

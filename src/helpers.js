const { message } = require('./messages');

// ---------- formatting ----------
const pad = (n) => String(n).padStart(2, '0');

function toDate(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return v;
  const s = String(v);
  if (/^\d{2}:\d{2}/.test(s)) return null;
  const d = new Date(s.replace(' ', 'T'));
  return isNaN(d) ? null : d;
}

function money(v) {
  const n = Number(v || 0);
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function num(v, digits = 0) {
  if (v === null || v === undefined || v === '') return '–';
  return Number(v).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDate(v) {
  const d = toDate(v);
  if (!d) return v ? String(v) : '–';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function clock(h, m) {
  const ap = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${pad(m)} ${ap}`;
}

function fmtDateTime(v) {
  const d = toDate(v);
  if (!d) return '–';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${clock(d.getHours(), d.getMinutes())}`;
}

function fmtClock(v) {
  const d = toDate(v);
  if (!d) return '–';
  return clock(d.getHours(), d.getMinutes());
}

// TIME columns: Date (1970-01-01 hh:mm local) or "hh:mm:ss" text
function timeParts(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return [v.getHours(), v.getMinutes()];
  const m = String(v).match(/(\d{1,2}):(\d{2})/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
function fmtTime(v) {
  const p = timeParts(v);
  return p ? clock(p[0], p[1]) : '–';
}
function timeInput(v) {
  const p = timeParts(v);
  return p ? `${pad(p[0])}:${pad(p[1])}` : '';
}

function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDate(d);
}
function dateInput(v) {
  const d = toDate(v);
  return d ? isoDate(d) : '';
}

function ago(v) {
  const d = toDate(v);
  if (!d) return '';
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ${mins % 60} min ago`;
  const days = Math.floor(h / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
}

function stars(r) {
  if (r === null || r === undefined) return '';
  const n = Math.round(Number(r));
  return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
}

function statusClass(s = '') {
  return 'st-' + String(s).toLowerCase().replace(/\s+/g, '-');
}

// Lucide icon for a product category name (falls back to a tag)
function catIcon(name = '') {
  const n = String(name).toLowerCase();
  const map = [
    [/medic|pharm|drug|pain/, 'pill'], [/vitamin|supplement/, 'heart-pulse'], [/care|beauty|cosmetic|skin|hygiene/, 'sparkles'],
    [/baby|kid/, 'baby'], [/grill|bbq|kebab|kofta|meat|beef|burger/, 'flame'], [/chicken|poultry/, 'drumstick'],
    [/sandwich|wrap|shawarma/, 'sandwich'], [/pizza|italian/, 'pizza'], [/sea|fish|sushi/, 'fish'], [/salad|healthy|vegan|veg/, 'salad'],
    [/dessert|sweet|cake|bakery|pastr|feteer/, 'croissant'], [/ice|gelato/, 'ice-cream-cone'], [/coffee|tea|cafe/, 'coffee'],
    [/drink|juice|beverage|soda/, 'cup-soda'], [/egypt|koshary|ful|soup|traditional|oriental/, 'soup'], [/breakfast/, 'egg-fried'],
  ];
  const hit = map.find(([re]) => re.test(n));
  return hit ? hit[1] : 'tag';
}

const fmt = { catIcon, timeParts, money, num, fmtDate, fmtDateTime, fmtClock, fmtTime, timeInput, isoDate, daysAgo, dateInput, ago, initials, stars, statusClass };

// ---------- flash + results ----------
function flash(req, type, text, extra = {}) {
  req.session.flash = req.session.flash || [];
  req.session.flash.push({ type, text, ...extra });
}

// Shows the message for a procedure's return code and redirects back.
// Back to the page the form was on; never to the start page (that signs you out).
function backTo(req) {
  const ref = req.get('Referrer');
  const home = req.session && req.session.user ? `/${req.session.user.role}` : '/';
  if (!ref) return home;
  try { const u = new URL(ref); return u.pathname === '/' ? home : u.pathname + u.search; } catch (e) { return home; }
}

function result(req, res, action, code, ctx = {}, to) {
  const m = message(action, code, ctx);
  flash(req, m.type, m.text, ctx.fix && m.type === 'error' ? { fix: ctx.fix } : {});
  if (m.type === 'error' && req.body && Object.keys(req.body).length) req.session.old = req.body;
  res.redirect(to || backTo(req));
  return m;
}

function invalid(req, res, errors, to) {
  flash(req, 'error', errors.length === 1 ? errors[0] : 'Fix these before saving:', { list: errors.length > 1 ? errors : null });
  req.session.old = req.body;
  res.redirect(to || backTo(req));
}

// ---------- validation (runs before the database is called) ----------
function check(body) {
  const errors = [];
  const v = (k) => (body[k] === undefined || body[k] === null ? '' : String(body[k]).trim());
  const api = {
    required(k, label) { if (!v(k)) errors.push(`${label} is required.`); return api; },
    phone(k, label = 'Phone', required = false) {
      const s = v(k);
      if (!s) { if (required) errors.push(`${label} is required.`); return api; }
      if (!/^\d{11}$/.test(s)) errors.push(`${label} must be exactly 11 digits (e.g. 01012345678).`);
      return api;
    },
    card(k) { if (!/^\d{16}$/.test(v(k).replace(/\s/g, ''))) errors.push('Card number must be exactly 16 digits.'); return api; },
    email(k) { const s = v(k); if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) errors.push('Enter a valid email address.'); return api; },
    number(k, label, { min, max, int, required = true } = {}) {
      const s = v(k);
      if (!s) { if (required) errors.push(`${label} is required.`); return api; }
      const n = Number(s);
      if (!Number.isFinite(n)) { errors.push(`${label} must be a number.`); return api; }
      if (int && !Number.isInteger(n)) errors.push(`${label} must be a whole number.`);
      if (min !== undefined && n < min) errors.push(`${label} must be at least ${min}.`);
      if (max !== undefined && n > max) errors.push(`${label} must be at most ${max}.`);
      return api;
    },
    date(k, label, { notPast, notFuture, required = true } = {}) {
      const s = v(k);
      if (!s) { if (required) errors.push(`${label} is required.`); return api; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) { errors.push(`${label} must be a date.`); return api; }
      const today = isoDate();
      if (notPast && s < today) errors.push(`${label} can’t be in the past.`);
      if (notFuture && s > today) errors.push(`${label} can’t be in the future.`);
      return api;
    },
    time(k, label) { if (!/^\d{2}:\d{2}/.test(v(k))) errors.push(`${label} must be a time.`); return api; },
    range(fromK, toK) { if (v(fromK) && v(toK) && v(fromK) > v(toK)) errors.push('The start date must be before the end date.'); return api; },
    maxLen(k, label, n) { if (v(k).length > n) errors.push(`${label} must be at most ${n} characters.`); return api; },
    oneOf(k, label, list) { if (!list.includes(v(k))) errors.push(`Choose a ${label}.`); return api; },
    custom(cond, msg) { if (!cond) errors.push(msg); return api; },
    get errors() { return errors; },
    get ok() { return errors.length === 0; },
  };
  return api;
}

// date range from query string with defaults
function range(q, days = 30) {
  let from = /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : daysAgo(days);
  let to = /^\d{4}-\d{2}-\d{2}$/.test(q.to || '') ? q.to : isoDate();
  let swapped = false;
  if (from > to) { [from, to] = [to, from]; swapped = true; }
  return { from, to, swapped };
}

// ---------- auth ----------
const ROLE_NAME = { customer: 'customer', partner: 'partner', rider: 'rider', admin: 'admin' };

// Sign the current user out but keep a fresh session for the flash message.
function signOut(req, note, done) {
  const was = req.session.user;
  req.session.regenerate((err) => {
    if (err) return done(err);
    if (was && note) flash(req, 'info', note(was));
    done();
  });
}

function requireRole(role) {
  return (req, res, next) => {
    const u = req.session.user;
    if (!u) {
      flash(req, 'info', 'Log in to continue.');
      return res.redirect('/');
    }
    if (u.role !== role) {
      // Switching account type: sign out of the current one and go to that login.
      return signOut(req, (w) => `You were signed out of your ${ROLE_NAME[w.role]} account. Log in as a ${ROLE_NAME[role]} to continue.`,
        (err) => (err ? next(err) : res.redirect(`/login/${role}`)));
    }
    next();
  };
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { catIcon, fmt, flash, result, invalid, check, range, requireRole, signOut, wrap };

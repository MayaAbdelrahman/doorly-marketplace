require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const session = require('express-session');
const db = require('./src/db');
const { fmt } = require('./src/helpers');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-me-local-delivery',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 },
}));

// static files: our own + vendor packages (no CDN needed, works offline)
const nm = (p) => path.join(__dirname, 'node_modules', p);
// ?v=<start time> on our CSS/JS makes browsers fetch fresh copies after every restart.
app.locals.assetVersion = Date.now().toString(36);
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/vendor/chart', express.static(nm('chart.js/dist')));
app.use('/vendor/fonts/instrument', express.static(nm('@fontsource-variable/instrument-sans')));
app.use('/vendor/fonts/fraunces', express.static(nm('@fontsource-variable/fraunces')));

const NAV = {
  admin: (u) => [
    { href: '/admin', icon: 'layout-dashboard', label: 'Dashboard' },
    { href: '/admin/businesses', icon: 'store', label: 'Businesses' },
    { href: '/admin/customers', icon: 'users', label: 'Customers' },
    { href: '/admin/vouchers', icon: 'ticket-percent', label: 'Vouchers' },
    { href: '/admin/zones', icon: 'map', label: 'Zones' },
    ...(u.isSuper ? [{ href: '/admin/admins', icon: 'shield', label: 'Admins' }] : []),
    { group: 'Insights' },
    { href: '/admin/insights/zones', icon: 'chart-column', label: 'Zone comparison' },
    { href: '/admin/insights/revenue', icon: 'banknote', label: 'Daily revenue' },
    { href: '/admin/insights/riders', icon: 'bike', label: 'Riders' },
    { href: '/admin/insights/market', icon: 'shopping-bag', label: 'Market' },
  ],
  partner: () => [
    { href: '/partner', icon: 'house', label: 'Home' },
    { href: '/partner/live', icon: 'radio', label: 'Live orders' },
    { href: '/partner/business', icon: 'store', label: 'My business' },
    { href: '/partner/products', icon: 'package', label: 'Products' },
    { href: '/partner/performance', icon: 'chart-line', label: 'Performance' },
  ],
  rider: () => [
    { href: '/rider', icon: 'bike', label: 'My deliveries' },
    { href: '/rider/performance', icon: 'chart-line', label: 'Performance' },
  ],
  customer: () => [
    { href: '/customer', icon: 'house', label: 'Home' },
    { href: '/customer/browse', icon: 'search', label: 'Browse' },
    { href: '/customer/cart', icon: 'shopping-basket', label: 'Cart', badge: 'cart' },
    { href: '/customer/orders', icon: 'receipt', label: 'My orders' },
    { href: '/customer/favorites', icon: 'heart', label: 'Favorites' },
    { href: '/customer/account', icon: 'map-pin', label: 'Addresses & cards' },
  ],
};

const ROLE_LABEL = { admin: 'Admin', partner: 'Partner', rider: 'Rider', customer: 'Customer' };

app.use((req, res, next) => {
  const u = req.session.user || null;
  res.locals.user = u;
  res.locals.fmt = fmt;
  res.locals.catIcon = fmt.catIcon;
  res.locals.path = req.path;
  // Flash messages and old form input are consumed only when a page is actually
  // rendered, so they survive redirects (e.g. "/" -> "/admin").
  res.locals.flash = [];
  res.locals.old = {};
  res.locals.icon = (name, cls = '') => `<svg class="i ${cls}" aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
  res.locals.nav = u ? NAV[u.role](u) : [];
  res.locals.roleLabel = u ? ROLE_LABEL[u.role] : '';

  // res.page(view, data): render a view inside the shared layout
  res.page = (view, data = {}) => {
    res.locals.flash = [...(req.session.flash || []), ...res.locals.flash];
    res.locals.old = req.session.old || {};
    delete req.session.flash;
    delete req.session.old;
    const locals = { ...res.locals, ...data };
    app.render(view, locals, (err, body) => {
      if (err) return next(err);
      app.render('layout', { ...locals, body }, (err2, html) => {
        if (err2) return next(err2);
        res.send(html);
      });
    });
  };
  next();
});

app.use('/', require('./src/routes/public'));
app.use('/admin', require('./src/routes/admin'));
app.use('/partner', require('./src/routes/partner'));
app.use('/rider', require('./src/routes/rider'));
app.use('/customer', require('./src/routes/customer'));

app.use((req, res) => {
  res.status(404);
  res.page('error', { title: 'Page not found', heading: 'This page doesn’t exist', detail: 'Use the menu to get back to where you were.' });
});

// Never show raw SQL errors as the main message; explain the likely cause in plain words
// and keep the technical text in a collapsed "details" section for the developer.
function explainDbError(err) {
  const t = String(err && ((err.code || '') + ' ' + (err.message || '') + ' ' + (err.originalError && err.originalError.message || '')));
  if (/Cannot open database|4060/i.test(t)) return { title: 'Database not found', heading: 'The database isn’t there yet', detail: `SQL Server answered, but the database ${process.env.DB_NAME || 'LocalDeliveryMarketplace_Team_88'} doesn’t exist. In SSMS run sql/Team_88_Database.sql, then sql/Team_88.sql and sql/seed_data.sql, and reload this page.` };
  if (/Invalid object name|Could not find stored procedure|is not a recognized built-in function|208|2812/i.test(t)) return { title: 'Helper script missing', heading: 'One database script hasn’t been run', detail: 'The website needs the helper views and functions from sql/Team_88.sql. Run it in SSMS (after Team_88_Database.sql) and reload this page.' };
  if (/msnodesqlv8|not a valid Win32|specified module could not be found|IM002|Data source name not found/i.test(t)) return { title: 'Database driver problem', heading: 'The Windows database driver didn’t load', detail: 'Open the .env file and set DB_SERVER to the server name you use in SSMS. If it still fails, switch to a SQL login: DB_TRUSTED=false with DB_USER and DB_PASSWORD.' };
  if (/ECONNREFUSED|ESOCKET|ELOGIN|ETIMEOUT|Failed to connect|Login failed|ENOTFOUND|08001|28000|Named Pipes|server was not found|network-related/i.test(t)) return { title: 'Database unavailable', heading: 'The website can’t reach SQL Server', detail: 'Check that SQL Server is running and that DB_SERVER in the .env file is the server name you use in SSMS (for example DESKTOP-ABC123\\SQLEXPRESS). Then reload this page.' };
  return null;
}
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('[error]', req.method, req.originalUrl, '\n', err);
  const known = explainDbError(err);
  res.status(500);
  res.page('error', {
    title: known ? known.title : 'Something went wrong',
    heading: known ? known.heading : 'That didn’t work',
    detail: known ? known.detail : 'The action couldn’t be completed. Go back and try again. The technical details are below and in the black window.',
    tech: String((err && (err.originalError && err.originalError.message || err.message)) || err).slice(0, 600),
  });
});

const port = Number(process.env.PORT || 3000);
if (require.main === module) {
  // Listen on this computer only (no firewall prompt); set HOST=0.0.0.0 to share on a network.
  const host = process.env.HOST || '127.0.0.1';
  const srv = app.listen(port, host, async () => {
    const url = `http://localhost:${port}`;
    console.log(`\n  Doorly is running at ${url}\n`);
    if (process.env.OPEN_BROWSER === '1' && process.platform === 'win32') {
      require('child_process').exec(`start "" "${url}"`);
    }
    try { await db.getPool(); } catch (e) {
      console.error('[db] Could not connect yet:', e.message);
      const k = explainDbError(e); if (k) console.error('[db] ' + k.heading + ': ' + k.detail); else console.error('[db] Check the DB_* settings in .env (see README.md).');
    }
  });
  srv.on('error', (e) => {
    if (e.code === 'EADDRINUSE') console.error(`\n  Port ${port} is already in use. Is Doorly already open in another window?\n  Close it, or set PORT=3001 in .env.\n`);
    else console.error(e);
    process.exit(1);
  });
}

module.exports = app;

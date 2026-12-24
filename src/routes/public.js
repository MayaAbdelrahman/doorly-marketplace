const router = require('express').Router();
const db = require('../db');
const { flash, result, invalid, check, signOut, wrap } = require('../helpers');

const ROLES = ['customer', 'partner', 'rider', 'admin'];
const LOGIN_FN = {
  customer: 'CustomerLoginValidation',
  partner: 'PartnerLoginValidation',
  rider: 'RiderLoginValidation',
  admin: 'AdminLoginValidation',
};
const REGISTER_PROC = { customer: 'Customer_Register', partner: 'Partner_Register', rider: 'Rider_Register' };

// The start page is where you choose who you are, so arriving here signs you out.
router.get('/', wrap(async (req, res, next) => {
  if (req.session.user) {
    return signOut(req, (w) => `You were signed out of your ${w.role} account.`, (err) => (err ? next(err) : res.redirect('/')));
  }
  let zones = [];
  try { zones = await db.view('h_ZoneList', 'ORDER BY zone_name'); } catch (e) { /* page still works without them */ }
  res.page('public/start', { title: 'Your neighbourhood, delivered', bare: true, zones });
}));

router.get('/login/:role', (req, res, next) => {
  const role = req.params.role;
  if (!ROLES.includes(role)) return res.redirect('/');
  // Opening a login page always ends the current session (same role or not),
  // so whatever is typed next is the only thing that decides who gets in.
  // Signed out and shown the form in this same response (no redirect to itself),
  // so Back-button navigations can never bounce between redirects.
  if (req.session.user) {
    return signOut(req, (w) => `You were signed out of your ${w.role} account.`, (err) => {
      if (err) return next(err);
      res.locals.user = null; res.locals.nav = []; res.locals.roleLabel = '';
      showLogin();
    });
  }
  showLogin();
  function showLogin() {
  res.set('Cache-Control', 'no-store');
  res.page('public/login', { title: 'Log in', role, bare: true, sample: (require('../seed').SAMPLE[role] || [])[0], samplePassword: (require('../seed').SAMPLE[role] || [])[1], demoOn: String(process.env.DEMO_LOGIN || 'off').toLowerCase() !== 'off' });
  }
});

router.post('/login/:role', wrap(async (req, res) => {
  const role = req.params.role;
  if (!ROLES.includes(role)) return res.redirect('/');
  const c = check(req.body).required('username', 'Username').required('password', 'Password');
  if (!c.ok) return invalid(req, res, c.errors, `/login/${role}`);
  const username = req.body.username.trim();
  // A login attempt replaces any session still open (e.g. after pressing Back),
  // so a wrong password can never land on the previous account's pages.
  if (req.session.user) {
    await new Promise((resolve, reject) => req.session.regenerate((e) => (e ? reject(e) : resolve())));
  }

  let username2 = username;
  let ok = await db.scalar(LOGIN_FN[role], [['username', 'str', username], ['password', 'str', req.body.password]]);
  // Demo login (DEMO_LOGIN=on, the default here): any username/password that isn't a
  // real account signs in as an active account of this role. Real accounts are checked first.
  let demo = false;
  let id = null;
  let created = false;
  let demoZone = null;
  if ((!ok || Number(ok) === 0) && String(process.env.DEMO_LOGIN || 'off').toLowerCase() !== 'off') {
    if (role === 'customer') {
      // A customer username we haven't seen: make it a fresh account (empty bag,
      // no orders) through the MS2 procedures, so the whole journey can be tried.
      const existing = await db.scalar('h_GetUserId', [['username', 'str', username]]);
      if (existing) {
        const [cp] = await db.tvf('h_CustomerProfile', [['customer_id', 'int', existing]]);
        if (cp) { ok = 1; demo = true; id = existing; }
      } else if (username.length <= 30 && req.body.password.length <= 30) {
        const first = (username.split(/[._\s-]/)[0] || username).slice(0, 30);
        const code = await db.proc('Customer_Register', [
          ['first_name', 'str', first.charAt(0).toUpperCase() + first.slice(1)], ['middle_name', 'str', null],
          ['last_name', 'str', 'Demo'], ['username', 'str', username], ['password', 'str', req.body.password],
          ['email', 'str', `${username.replace(/[^a-z0-9._-]/gi, '')}.${Date.now().toString(36)}@demo.doorly`.slice(0, 100)],
          ['phone', 'str', null], ['dob', 'date', null],
        ]);
        if (code === 0) {
          id = await db.scalar('h_GetUserId', [['username', 'str', username]]);
          // Put the new customer in the zone with the most active shops.
          const zones = await db.view('BusinessesPerZone', 'ORDER BY business_count DESC, zone_id');
          if (id && zones.length) {
            demoZone = zones[0].zone_name;
            await db.proc('Add_Customer_Address', [['customer_id', 'int', id], ['description', 'str', '12 Demo Street, Apt 1'], ['zone_id', 'int', zones[0].zone_id]]);
          }
          if (id) { ok = 1; demo = true; created = true; }
        }
      }
    }
    if (!ok || Number(ok) === 0) {
      const [acct] = await db.tvf('h_DemoAccount', [['role', 'str', role]]);
      if (acct) { ok = 1; demo = true; id = acct.user_id; username2 = acct.username; }
    }
  }
  if (!ok || Number(ok) === 0) {
    req.session.old = { username };
    flash(req, 'error', 'Wrong username or password. Check both and try again.' +
      (role === 'customer' ? ' If your account was blacklisted, contact support.' : ''));
    return res.redirect(`/login/${role}`);
  }
  if (!id) id = await db.scalar('h_GetUserId', [['username', 'str', username2]]);
  const user = { id, role, username: username2, name: username2 };

  if (role === 'admin') {
    const [p] = await db.tvf('h_AdminProfile', [['admin_id', 'int', id]]);
    Object.assign(user, { name: p.admin_name, adminRole: p.role, isSuper: p.role === 'Super Admin', zoneId: p.zone_id, zoneName: p.zone_name });
  } else if (role === 'customer') {
    const [p] = await db.tvf('h_CustomerProfile', [['customer_id', 'int', id]]);
    if (p) user.name = p.customer_name;
  } else if (role === 'rider') {
    const [p] = await db.tvf('h_RiderProfile', [['rider_id', 'int', id]]);
    if (p) Object.assign(user, { name: p.rider_name, zoneName: p.zone_name });
  }
  req.session.regenerate((err) => {
    if (err) throw err;
    req.session.user = user;
    flash(req, 'success', created
      ? `Welcome, ${user.name.split(' ')[0]}. Your new account is ready${demoZone ? ` with an address in ${demoZone}` : ''}. Log in with the same username and password next time.`
      : demo ? `Demo login: you're signed in as ${user.name}.` : `Welcome back, ${user.name.split(' ')[0]}.`);
    res.redirect(`/${role}`);
  });
}));

router.get('/register/:role', wrap(async (req, res, next) => {
  const role = req.params.role;
  if (!REGISTER_PROC[role]) return res.redirect('/');
  if (req.session.user) {
    await new Promise((resolve, reject) => signOut(req, (w) => `You were signed out of your ${w.role} account.`, (e) => (e ? reject(e) : resolve())));
    res.locals.user = null; res.locals.nav = []; res.locals.roleLabel = '';
  }
  const zones = role === 'rider' ? await db.view('h_ZoneList', 'ORDER BY zone_name') : [];
  res.set('Cache-Control', 'no-store');
  res.page('public/register', { title: 'Create account', role, zones, bare: true });
}));

router.post('/register/:role', wrap(async (req, res) => {
  const role = req.params.role;
  if (!REGISTER_PROC[role]) return res.redirect('/');
  const b = req.body;
  const c = check(b)
    .required('first_name', 'First name').maxLen('first_name', 'First name', 30)
    .maxLen('middle_name', 'Middle name', 30)
    .required('last_name', 'Last name').maxLen('last_name', 'Last name', 30)
    .required('username', 'Username').maxLen('username', 'Username', 30)
    .required('password', 'Password').maxLen('password', 'Password', 30)
    .custom(b.password === b.password_repeat, 'The two passwords don’t match.')
    .required('email', 'Email').email('email').maxLen('email', 'Email', 100)
    .phone('phone')
    .date('dob', 'Birth date', { notFuture: true, required: false });
  if (role === 'rider') {
    c.required('vehicle_type', 'Vehicle type').required('plate_no', 'Plate number').maxLen('plate_no', 'Plate number', 15)
      .required('license_no', 'License number').maxLen('license_no', 'License number', 20)
      .required('zone_id', 'Zone');
  }
  if (!c.ok) return invalid(req, res, c.errors);

  const params = [
    ['first_name', 'str', b.first_name.trim()], ['middle_name', 'str', (b.middle_name || '').trim()],
    ['last_name', 'str', b.last_name.trim()], ['username', 'str', b.username.trim()],
    ['password', 'str', b.password], ['email', 'str', b.email.trim()],
    ['phone', 'str', (b.phone || '').trim()], ['dob', 'date', b.dob],
  ];
  if (role === 'rider') {
    params.push(['vehicle_type', 'str', b.vehicle_type], ['plate_no', 'str', b.plate_no.trim()],
      ['license_no', 'str', b.license_no.trim()], ['zone_id', 'int', b.zone_id]);
  }
  const code = await db.proc(REGISTER_PROC[role], params);
  if (code === 0) {
    req.session.old = { username: b.username.trim() };
    return result(req, res, 'register', 0, { username: b.username.trim(), role }, `/login/${role}`);
  }
  result(req, res, 'register', code, { role });
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

// ---- change password (any signed-in user) ----
router.get('/account/password', (req, res) => {
  if (!req.session.user) return res.redirect('/');
  res.page('public/password', { title: 'Change password' });
});

router.post('/account/password', wrap(async (req, res) => {
  const u = req.session.user;
  if (!u) return res.redirect('/');
  const b = req.body;
  const c = check(b).required('old_password', 'Current password').required('new_password', 'New password')
    .maxLen('new_password', 'New password', 30)
    .custom(b.new_password === b.new_password_repeat, 'The two new passwords don’t match.')
    .custom(!b.new_password || b.new_password !== b.old_password, 'The new password must be different from the current one.');
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Change_Password', [
    ['user_id', 'int', u.id], ['old_password', 'str', b.old_password], ['new_password', 'str', b.new_password],
    ['new_password_repeat', 'str', b.new_password_repeat], ['success', 'bit', 0],
  ]);
  result(req, res, 'changePassword', code, {}, code === 0 ? `/${u.role}` : '/account/password');
}));

module.exports = router;

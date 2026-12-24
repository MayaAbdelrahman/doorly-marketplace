const router = require('express').Router();
const db = require('../db');
const { result, invalid, check, range, requireRole, wrap, flash, fmt } = require('../helpers');

router.use(requireRole('admin'));

const superOnly = (req, res, next) => {
  if (req.session.user.isSuper) return next();
  flash(req, 'error', 'Only a Super Admin can open that page.');
  res.redirect('/admin');
};

const me = (req) => req.session.user;
const inMyZone = (req, zoneName) => me(req).isSuper || zoneName === me(req).zoneName;

// ---------------- dashboard (3.2a + 3.3a) ----------------
router.get('/', wrap(async (req, res) => {
  const [[health], mismatches, pending, blacklisted, vouchers, zonePerf] = await Promise.all([
    db.tvf('Platform_Health_Snapshot'),
    db.tvf('Reconcile_Order_Totals'),
    db.view('PendingBusinessApprovals'),
    db.view('h_BlacklistedCustomers'),
    db.view('ActiveVouchers'),
    db.view('ZoneDeliveryPerformance'),
  ]);
  const myPending = pending.filter((p) => inMyZone(req, p.zone_name));

  // What needs attention today, in plain words
  const issues = [];
  if (mismatches.length) issues.push({ level: 'critical', text: `${mismatches.length} order${mismatches.length > 1 ? 's have totals' : ' has a total'} that don’t match the suborders or the payment.` });
  if (!health.available_riders) issues.push({ level: 'warn', text: 'No rider is available right now, so new orders will fail at checkout.' });
  if (health.low_ratings_today >= 3) issues.push({ level: 'warn', text: `${health.low_ratings_today} customers left a rating of 2 stars or less today.` });
  else if (health.low_ratings_today > 0) issues.push({ level: 'info', text: `${health.low_ratings_today} low rating${health.low_ratings_today > 1 ? 's' : ''} (2 stars or less) today.` });
  if (myPending.length) issues.push({ level: 'info', text: `${myPending.length} business${myPending.length > 1 ? 'es are' : ' is'} waiting for your approval.`, href: '/admin/businesses' });

  const allTimeAvg = (() => {
    const rows = zonePerf.filter((z) => z.delivery_count > 0 && Number(z.avg_tracking_time) <= 90);
    const n = rows.reduce((s, z) => s + z.delivery_count, 0);
    return n ? rows.reduce((s, z) => s + Number(z.avg_tracking_time) * z.delivery_count, 0) / n : null;
  })();

  const healthy = !issues.some((i) => i.level !== 'info');
  let an = null;
  try { an = await require('../analytics').build(req.query.period || 'all', req.query.zone || null); } catch (e) { console.error('[analytics]', e.message); }
  res.page('admin/dashboard', {
    title: 'Dashboard', health, mismatches, myPending, healthy, issues, allTimeAvg, an, charts: !!an,
    blacklistedCount: blacklisted.length, voucherCount: vouchers.length,
  });
}));

// ---------------- businesses (3.2b, 3.2c) ----------------
router.get('/businesses', wrap(async (req, res) => {
  const tab = ['pending', 'all', 'suspended'].includes(req.query.tab) ? req.query.tab : 'pending';
  const status = req.query.status || '';
  const type = req.query.type || '';
  const [pending, all, suspended] = await Promise.all([
    db.view('PendingBusinessApprovals', 'ORDER BY business_id'),
    db.view('allBusinessProfiles', 'ORDER BY business_name'),
    db.view('h_SuspendedBusinesses', 'ORDER BY business_name'),
  ]);
  const filtered = all.filter((b) => (!status || b.status === status) && (!type || b.business_type === type));
  const counts = all.reduce((acc, b) => { acc[b.status] = (acc[b.status] || 0) + 1; return acc; }, {});
  res.page('admin/businesses', {
    title: 'Businesses', tab, status, type, pending, filtered, suspended, counts, total: all.length,
    canAct: (zone) => inMyZone(req, zone),
  });
}));

router.post('/businesses/:id/approve', wrap(async (req, res) => {
  const code = await db.proc('Approve_Business', [['business_id', 'int', req.params.id], ['admin_id', 'int', me(req).id]]);
  result(req, res, 'approve', code, { name: req.body.name });
}));

router.post('/businesses/:id/reject', wrap(async (req, res) => {
  const code = await db.proc('Reject_Business', [['business_id', 'int', req.params.id], ['admin_id', 'int', me(req).id]]);
  result(req, res, 'reject', code, { name: req.body.name });
}));

router.post('/businesses/:id/suspend', wrap(async (req, res) => {
  const c = check(req.body).required('reason', 'The reason').maxLen('reason', 'The reason', 255);
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Suspend_Business', [
    ['business_id', 'int', req.params.id], ['admin_id', 'int', me(req).id], ['reason', 'str', req.body.reason.trim()],
  ]);
  result(req, res, 'suspend', code, { name: req.body.name });
}));

router.post('/businesses/:id/reinstate', superOnly, wrap(async (req, res) => {
  const code = await db.proc('Reinstate_Business', [['business_id', 'int', req.params.id], ['super_admin_id', 'int', me(req).id]]);
  result(req, res, 'reinstate', code, { name: req.body.name });
}));

// ---------------- customers (3.2f) ----------------
router.get('/customers', wrap(async (req, res) => {
  const tab = req.query.tab === 'blacklisted' ? 'blacklisted' : 'all';
  const q = (req.query.q || '').trim().toLowerCase();
  const [customers, blacklisted] = await Promise.all([
    db.view('h_CustomerList', 'ORDER BY customer_name'),
    db.view('h_BlacklistedCustomers', 'ORDER BY customer_name'),
  ]);
  const match = (c) => !q || [c.customer_name, c.username, c.email].some((s) => String(s || '').toLowerCase().includes(q));
  res.page('admin/customers', {
    title: 'Customers', tab, q: req.query.q || '',
    customers: customers.filter(match), blacklisted, total: customers.length,
  });
}));

router.post('/customers/:id/blacklist', wrap(async (req, res) => {
  const c = check(req.body).required('reason', 'The reason').maxLen('reason', 'The reason', 255);
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Blacklist_Customer', [
    ['customer_id', 'int', req.params.id], ['admin_id', 'int', me(req).id], ['reason', 'str', req.body.reason.trim()],
  ]);
  result(req, res, 'blacklist', code, { name: req.body.name });
}));

router.post('/customers/:id/lift', wrap(async (req, res) => {
  const code = await db.proc('Lift_Customer_Blacklist', [['customer_id', 'int', req.params.id], ['admin_id', 'int', me(req).id]]);
  result(req, res, 'lift', code, { name: req.body.name, by: req.body.by });
}));

// ---------------- vouchers (3.2e) ----------------
router.get('/vouchers', wrap(async (req, res) => {
  const [customers, vouchers] = await Promise.all([
    db.view('h_CustomerList', 'ORDER BY customer_name'),
    db.view('ActiveVouchers', 'ORDER BY expiry_date'),
  ]);
  const names = Object.fromEntries(customers.map((c) => [c.customer_id, c]));
  res.page('admin/vouchers', {
    title: 'Vouchers',
    customers: customers.filter((c) => c.account_status === 'Active'),
    vouchers: vouchers.map((v) => ({ ...v, customer: names[v.customer_id] })),
  });
}));

router.post('/vouchers', wrap(async (req, res) => {
  const b = req.body;
  const pct = b.is_percentage === '1';
  const c = check(b).required('customer_id', 'Customer').required('promo_code', 'Promo code')
    .maxLen('promo_code', 'Promo code', 30)
    .number('amount', pct ? 'The percentage' : 'The amount', pct ? { min: 1, max: 100 } : { min: 0.01 })
    .date('expiry_date', 'Expiry date', { notPast: true });
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Issue_Voucher', [
    ['customer_id', 'int', b.customer_id], ['promo_code', 'str', b.promo_code.trim().toUpperCase()],
    ['is_percentage', 'bit', pct], ['amount', 'money', b.amount], ['expiry_date', 'date', b.expiry_date],
    ['admin_id', 'int', me(req).id],
  ]);
  const [cust] = await db.view('h_CustomerList', 'WHERE customer_id = @id', [['id', 'int', b.customer_id]]);
  result(req, res, 'issueVoucher', code, { code: b.promo_code.trim().toUpperCase(), name: cust ? cust.customer_name : 'the customer' });
}));

// ---------------- zones (3.3b) ----------------
router.get('/zones', wrap(async (req, res) => {
  const [zones, perZone, perf] = await Promise.all([
    db.view('h_ZoneList', 'ORDER BY zone_name'),
    db.view('BusinessesPerZone'),
    db.view('ZoneDeliveryPerformance'),
  ]);
  const biz = Object.fromEntries(perZone.map((z) => [z.zone_id, z.business_count]));
  const pf = Object.fromEntries(perf.map((z) => [z.zone_id, z]));
  res.page('admin/zones', {
    title: 'Zones',
    zones: zones.map((z) => ({ ...z, businesses: biz[z.zone_id] || 0, perf: pf[z.zone_id] })),
  });
}));

router.post('/zones', superOnly, wrap(async (req, res) => {
  const c = check(req.body).required('zone_name', 'Zone name').maxLen('zone_name', 'Zone name', 50)
    .number('delivery_fee', 'Delivery fee', { min: 0 });
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Create_Zone', [
    ['zone_name', 'str', req.body.zone_name.trim()], ['delivery_fee', 'money', req.body.delivery_fee],
    ['super_admin_id', 'int', me(req).id],
  ]);
  result(req, res, 'createZone', code, { name: req.body.zone_name.trim(), fee: fmt.money(req.body.delivery_fee) });
}));

router.post('/zones/:id/fee', superOnly, wrap(async (req, res) => {
  const c = check(req.body).number('new_fee', 'Delivery fee', { min: 0 });
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Update_Zone_Fee', [
    ['zone_id', 'int', req.params.id], ['new_fee', 'money', req.body.new_fee], ['super_admin_id', 'int', me(req).id],
  ]);
  result(req, res, 'zoneFee', code, { name: req.body.name, fee: fmt.money(req.body.new_fee) });
}));

// ---------------- admins (3.2d) ----------------
router.get('/admins', superOnly, wrap(async (req, res) => {
  const [admins, zones] = await Promise.all([
    db.view('h_AdminList', 'ORDER BY role DESC, admin_name'),
    db.view('h_ZoneList', 'ORDER BY zone_name'),
  ]);
  res.page('admin/admins', { title: 'Admins', admins, zones });
}));

router.post('/admins', superOnly, wrap(async (req, res) => {
  const b = req.body;
  const c = check(b)
    .required('first_name', 'First name').maxLen('first_name', 'First name', 30)
    .required('last_name', 'Last name').maxLen('last_name', 'Last name', 30)
    .required('username', 'Username').maxLen('username', 'Username', 30)
    .required('password', 'Password').maxLen('password', 'Password', 30)
    .required('email', 'Email').email('email')
    .phone('phone')
    .date('dob', 'Birth date', { notFuture: true, required: false })
    .oneOf('role', 'role', ['Super Admin', 'Zone Admin'])
    .custom(b.role !== 'Zone Admin' || b.zone_id, 'A Zone Admin needs a zone.');
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Create_Admin', [
    ['first_name', 'str', b.first_name.trim()], ['middle_name', 'str', (b.middle_name || '').trim()],
    ['last_name', 'str', b.last_name.trim()], ['username', 'str', b.username.trim()],
    ['password', 'str', b.password], ['email', 'str', b.email.trim()], ['phone', 'str', b.phone],
    ['dob', 'date', b.dob], ['role', 'str', b.role],
    ['zone_id', 'int', b.role === 'Zone Admin' ? b.zone_id : null], ['super_admin_id', 'int', me(req).id],
  ]);
  result(req, res, 'createAdmin', code, { name: `${b.first_name} ${b.last_name}`, username: b.username, role: b.role });
}));

router.post('/admins/:id/zone', superOnly, wrap(async (req, res) => {
  const c = check(req.body).required('zone_id', 'Zone');
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Assign_Admin_Zone', [
    ['admin_id', 'int', req.params.id], ['zone_id', 'int', req.body.zone_id], ['super_admin_id', 'int', me(req).id],
  ]);
  const zones = await db.view('h_ZoneList');
  const z = zones.find((x) => String(x.zone_id) === String(req.body.zone_id));
  result(req, res, 'assignZone', code, { name: req.body.name, zone: z ? z.zone_name : 'the zone' });
}));

// ---------------- insights (3.3c–f) ----------------
router.get('/insights/zones', wrap(async (req, res) => {
  const r = range(req.query, 30);
  const [zones, perZone, perf] = await Promise.all([
    db.view('h_ZoneList', 'ORDER BY zone_name'),
    db.view('BusinessesPerZone'),
    db.view('ZoneDeliveryPerformance'),
  ]);
  const reports = await Promise.all(zones.map((z) =>
    db.tvf('ZoneOrderReport', [['zone_id', 'int', z.zone_id], ['from_date', 'date', r.from], ['to_date', 'date', r.to]])));
  const biz = Object.fromEntries(perZone.map((z) => [z.zone_id, z.business_count]));
  const pf = Object.fromEntries(perf.map((z) => [z.zone_id, z]));
  const rows = zones.map((z, i) => {
    const rep = reports[i][0] || {};
    return {
      zone_id: z.zone_id, zone_name: z.zone_name, fee: z.delivery_fee,
      businesses: biz[z.zone_id] || 0,
      orders: rep.number_of_orders || 0,
      avgOrder: rep.avg_order_total,
      commission: Number(rep.platform_commission || 0),
      deliveries: pf[z.zone_id] ? pf[z.zone_id].delivery_count : 0,
      speed: pf[z.zone_id] && pf[z.zone_id].avg_tracking_time !== null ? Number(pf[z.zone_id].avg_tracking_time) : null,
    };
  });
  // Rank each metric (1 = best) and add the ranks up: lowest total is the strongest zone.
  const rankBy = (key, asc) => {
    const sorted = [...rows].sort((a, b) => {
      const av = a[key], bv = b[key];
      if (av === null) return 1; if (bv === null) return -1;
      return asc ? av - bv : bv - av;
    });
    sorted.forEach((row, i) => { row.ranks = row.ranks || {}; row.ranks[key] = row[key] === null ? rows.length : i + 1; });
  };
  rankBy('businesses'); rankBy('orders'); rankBy('speed', true); rankBy('commission');
  rows.forEach((row) => { row.score = Object.values(row.ranks).reduce((a, b) => a + b, 0); });
  const byScore = [...rows].sort((a, b) => a.score - b.score || b.orders - a.orders);
  const strongest = byScore.length > 1 ? byScore[0] : null;
  const weakest = byScore.length > 1 ? byScore[byScore.length - 1] : null;
  res.page('admin/insights-zones', { title: 'Zone comparison', r, rows: byScore, strongest, weakest, charts: true });
}));

router.get('/insights/revenue', wrap(async (req, res) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : fmt.isoDate();
  const rows = await db.tvf('Daily_Revenue_Report', [['report_date', 'date', date]]);
  const sum = (k) => rows.reduce((s, x) => s + Number(x[k] || 0), 0);
  const totals = { suborders: sum('number_of_suborders'), gross: sum('gross_sales'), fees: sum('delivery_fees'), commission: sum('platform_commission') };
  const zones = [...new Set(rows.map((x) => x.zone_name))];
  const byZone = zones.map((z) => {
    const zr = rows.filter((x) => x.zone_name === z);
    return {
      zone: z,
      restaurant: Number((zr.find((x) => x.business_type === 'Restaurant') || {}).gross_sales || 0),
      pharmacy: Number((zr.find((x) => x.business_type === 'Pharmacy') || {}).gross_sales || 0),
      commission: zr.reduce((s, x) => s + Number(x.platform_commission || 0), 0),
    };
  }).sort((a, b) => (b.restaurant + b.pharmacy) - (a.restaurant + a.pharmacy));
  const byType = ['Restaurant', 'Pharmacy'].map((t) => ({ type: t, gross: rows.filter((x) => x.business_type === t).reduce((s, x) => s + Number(x.gross_sales), 0) }));
  res.page('admin/insights-revenue', { title: 'Daily revenue', date, rows, totals, byZone, byType, charts: true });
}));

router.get('/insights/riders', wrap(async (req, res) => {
  const r = range(req.query, 30);
  const [top, all] = await Promise.all([
    db.tvf('TopRiders', [['from_date', 'date', r.from], ['to_date', 'date', r.to]], 'ORDER BY rider_rank'),
    db.view('RiderPerformanceSummary'),
  ]);
  // "Falling behind": low rating (below 3.5) or far fewer deliveries than the average rider.
  const avgDeliveries = all.length ? all.reduce((s, x) => s + x.completed_deliveries, 0) / all.length : 0;
  const rated = all.map((x) => {
    const reasons = [];
    if (x.avg_rating !== null && Number(x.avg_rating) < 3.5) reasons.push(`rated ${Number(x.avg_rating).toFixed(1)}★`);
    if (x.completed_deliveries < avgDeliveries / 2) reasons.push(`${x.completed_deliveries} deliveries vs ${avgDeliveries.toFixed(1)} average`);
    return { ...x, reasons };
  });
  const behind = rated.filter((x) => x.reasons.length).sort((a, b) => (Number(a.avg_rating) || 9) - (Number(b.avg_rating) || 9));
  const sorted = [...rated].sort((a, b) => b.completed_deliveries - a.completed_deliveries || (Number(b.avg_rating) || 0) - (Number(a.avg_rating) || 0));
  res.page('admin/insights-riders', { title: 'Riders', r, top, all: sorted, behind, avgDeliveries });
}));

router.get('/insights/market', wrap(async (req, res) => {
  const [top, ratings] = await Promise.all([
    db.view('TopSellingProducts', 'ORDER BY units_sold DESC, product_id'),
    db.view('BusinessRatingsSummary'),
  ]);
  const rated = ratings.filter((x) => x.ratings_count > 0);
  const loved = [...rated].sort((a, b) => b.avg_rating - a.avg_rating || b.ratings_count - a.ratings_count).slice(0, 5);
  // Lowest average rating first (businesses under 3 stars are flagged in the view).
  const byLowest = [...rated].sort((a, b) => a.avg_rating - b.avg_rating || b.ratings_count - a.ratings_count);
  const avoided = byLowest.slice(0, 5);
  const lowest = byLowest[0] && !loved.slice(0, 1).includes(byLowest[0]) ? byLowest[0] : null;
  const unrated = ratings.filter((x) => !x.ratings_count).length;
  res.page('admin/insights-market', { title: 'Market', top, loved, avoided, lowest, unrated, charts: true });
}));

module.exports = router;

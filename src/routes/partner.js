const router = require('express').Router();
const db = require('../db');
const { result, invalid, check, range, requireRole, wrap, flash, fmt } = require('../helpers');

router.use(requireRole('partner'));

// Load "my business" for every partner page (the partner never types an ID).
router.use(wrap(async (req, res, next) => {
  const [biz] = await db.tvf('h_MyBusiness', [['partner_id', 'int', req.session.user.id]]);
  req.biz = biz || null;
  res.locals.biz = req.biz;
  next();
}));

async function myProducts(req) {
  return db.tvf('h_MyProducts', [['partner_id', 'int', req.session.user.id]], 'ORDER BY category, product_name');
}
async function ownProduct(req, id) {
  const list = await myProducts(req);
  return list.find((p) => String(p.product_id) === String(id)) || null;
}

// ---------------- live orders board ----------------
router.get('/live', wrap(async (req, res) => {
  let rows = [];
  if (req.biz) rows = await db.tvf('h_PartnerBoard', [['partner_id', 'int', req.session.user.id]]);
  const parts = {};
  rows.forEach((r) => {
    const p = parts[r.suborder_id] || (parts[r.suborder_id] = { ...r, items: [] });
    p.items.push({ name: r.product_name, qty: r.quantity, notes: r.notes });
  });
  const now = Date.now();
  const list = Object.values(parts).map((p) => {
    const mins = Math.max(0, Math.round((now - new Date(p.order_date)) / 60000));
    const done = p.status === 'Delivered' || p.status === 'Cancelled';
    return { ...p, mins, late: !done && mins > Number(p.expected_delivery_time || 30), itemCount: p.items.reduce((a, i) => a + Number(i.qty), 0) };
  }).sort((a, b) => new Date(a.order_date) - new Date(b.order_date));
  const cols = [
    { key: 'Placed', title: 'New', hint: 'Start preparing', icon: 'bell-ring' },
    { key: 'Assigned', title: 'Rider assigned', hint: 'Rider is coming to collect', icon: 'user-check' },
    { key: 'Picked Up', title: 'On the way', hint: 'Left your shop', icon: 'bike' },
    { key: 'done', title: 'Done today', hint: 'Last 24 hours', icon: 'circle-check' },
  ].map((c) => ({ ...c, items: list.filter((p) => (c.key === 'done' ? ['Delivered', 'Cancelled'].includes(p.status) : p.status === c.key)) }));
  cols[3].items.reverse();
  const open = list.filter((p) => !['Delivered', 'Cancelled'].includes(p.status));
  const today = list.filter((p) => p.status !== 'Cancelled' && new Date(p.order_date).toDateString() === new Date().toDateString());
  res.page('partner/live', {
    title: 'Live orders', cols,
    stats: { open: open.length, toPrep: cols[0].items.reduce((a, p) => a + p.itemCount, 0), late: open.filter((p) => p.late).length, salesToday: today.reduce((a, p) => a + Number(p.total_price), 0) },
  });
}));

router.get('/', wrap(async (req, res) => {
  let feedback = null, products = [], sales = [];
  if (req.biz) {
    [[feedback], products, sales] = await Promise.all([
      db.tvf('BusinessFeedbackOverview', [['business_id', 'int', req.biz.business_id]]),
      myProducts(req),
      db.tvf('BusinessSalesReport', [['business_id', 'int', req.biz.business_id], ['from_date', 'date', fmt.daysAgo(29)], ['to_date', 'date', fmt.isoDate()]]),
    ]);
  }
  const revenue30 = sales.reduce((s, x) => s + Number(x.revenue_per_product || 0), 0);
  const units30 = sales.reduce((s, x) => s + Number(x.units_sold || 0), 0);
  res.page('partner/home', {
    title: 'Home', feedback, revenue30, units30,
    productCount: products.length, liveCount: products.filter((p) => p.is_available).length,
    discounted: products.filter((p) => Number(p.discount_amount) > 0).length,
  });
}));

// ---------- my business (3.4b) ----------
router.get('/business', wrap(async (req, res) => {
  const zones = await db.view('h_ZoneList', 'ORDER BY zone_name');
  const phones = req.biz ? await db.tvf('h_BusinessPhones', [['business_id', 'int', req.biz.business_id]]) : [];
  const registering = !req.biz || req.biz.status === 'Rejected';
  res.page('partner/business', { title: 'My business', zones, phones, registering });
}));

router.post('/business/register', wrap(async (req, res) => {
  const b = req.body;
  if (req.biz && req.biz.status !== 'Rejected') {
    flash(req, 'error', 'You already have a business. You can register again only if it was rejected.');
    return res.redirect('/partner/business');
  }
  const c = check(b).required('name', 'Business name').maxLen('name', 'Business name', 100)
    .maxLen('description', 'Description', 255).maxLen('link_website', 'Website', 255)
    .required('zone_id', 'Zone').time('opening_hour', 'Opening hour').time('closing_hour', 'Closing hour')
    .number('expected_delivery_time', 'Expected delivery time', { min: 1, int: true })
    .phone('phone')
    .oneOf('business_type', 'business type', ['Restaurant', 'Pharmacy']);
  if (b.business_type === 'Restaurant') c.required('cuisine_type', 'Cuisine').required('food_category', 'Food category');
  if (b.business_type === 'Pharmacy') c.required('pharmacy_type', 'Pharmacy type');
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Register_Business', [
    ['partner_id', 'int', req.session.user.id], ['name', 'str', b.name.trim()], ['description', 'str', b.description],
    ['link_website', 'str', b.link_website], ['zone_id', 'int', b.zone_id], ['opening_hour', 'time', b.opening_hour],
    ['closing_hour', 'time', b.closing_hour], ['expected_delivery_time', 'int', b.expected_delivery_time],
    ['phone', 'str', b.phone], ['business_type', 'str', b.business_type],
    ['cuisine_type', 'str', b.business_type === 'Restaurant' ? b.cuisine_type : null],
    ['food_category', 'str', b.business_type === 'Restaurant' ? b.food_category : null],
    ['pharmacy_type', 'str', b.business_type === 'Pharmacy' ? b.pharmacy_type : null],
  ]);
  result(req, res, 'registerBusiness', code, { name: b.name.trim() }, code === 0 ? '/partner' : '/partner/business');
}));

router.post('/business/update', wrap(async (req, res) => {
  if (!req.biz) return res.redirect('/partner/business');
  const b = req.body;
  const c = check(b).time('opening_hour', 'Opening hour').time('closing_hour', 'Closing hour')
    .maxLen('link_website', 'Website', 255).phone('phone', 'New phone');
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Update_Business_Info', [
    ['business_id', 'int', req.biz.business_id], ['opening_hour', 'time', b.opening_hour],
    ['closing_hour', 'time', b.closing_hour], ['phone', 'str', b.phone], ['link_website', 'str', b.link_website],
  ]);
  result(req, res, 'updateBusiness', code, {}, '/partner/business');
}));

// ---------- products (3.4c) ----------
router.get('/products', wrap(async (req, res) => {
  const products = req.biz ? await myProducts(req) : [];
  const categories = [...new Set(products.map((p) => p.category))].sort();
  const show = req.query.show || 'all';
  const visible = products.filter((p) => show === 'all' || (show === 'live' ? p.is_available : !p.is_available));
  res.page('partner/products', { title: 'Products', products, visible, categories, show });
}));

router.post('/products', wrap(async (req, res) => {
  if (!req.biz) { flash(req, 'error', 'Register your business before adding products.'); return res.redirect('/partner/business'); }
  const b = req.body;
  const isNew = !b.product_id;
  if (!isNew && !(await ownProduct(req, b.product_id))) return result(req, res, 'upsertProduct', -3, {});
  const c = check(b).required('name', 'Product name').maxLen('name', 'Product name', 100)
    .maxLen('description', 'Description', 255)
    .required('category', 'Category').maxLen('category', 'Category', 50)
    .number('price', 'Price', { min: 0.01 });
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Upsert_Product', [
    ['business_id', 'int', req.biz.business_id], ['product_id', 'int', isNew ? null : b.product_id],
    ['name', 'str', b.name.trim()], ['description', 'str', b.description], ['category', 'str', b.category.trim()],
    ['price', 'money', b.price], ['is_available', 'bit', isNew ? b.is_available === '1' : b.is_available === '1'],
  ]);
  result(req, res, 'upsertProduct', code, { name: b.name.trim(), isNew }, '/partner/products');
}));

router.post('/products/:id/toggle', wrap(async (req, res) => {
  const p = await ownProduct(req, req.params.id);
  if (!p) return result(req, res, 'toggleProduct', -1, {});
  const on = !p.is_available;
  const code = await db.proc('Toggle_Product_Status', [['product_id', 'int', p.product_id], ['is_available', 'bit', on]]);
  result(req, res, 'toggleProduct', code, { name: p.product_name, on });
}));

router.post('/products/:id/promo', wrap(async (req, res) => {
  const p = await ownProduct(req, req.params.id);
  if (!p) return result(req, res, 'promo', -1, { max: '0' });
  const amount = req.body.remove ? 0 : req.body.discount_amount;
  const max = fmt.money(Number(p.price) / 2);
  const c = check({ discount_amount: amount }).number('discount_amount', 'Discount', { min: 0, max: Number(p.price) / 2 });
  if (!c.ok) return invalid(req, res, [`The discount must be between 0 and 50% of the price (at most ${max} EGP). Enter a smaller amount.`]);
  const code = await db.proc('Set_Product_Promotion', [['product_id', 'int', p.product_id], ['discount_amount', 'money', amount]]);
  result(req, res, 'promo', code, { name: p.product_name, amount: fmt.money(amount), final: fmt.money(Number(p.price) - Number(amount)), max });
}));

// ---------- performance (3.4d) ----------
router.get('/performance', wrap(async (req, res) => {
  const r = range(req.query, 30);
  let sales = [], feedback = null;
  if (req.biz) {
    [sales, [feedback]] = await Promise.all([
      db.tvf('BusinessSalesReport', [['business_id', 'int', req.biz.business_id], ['from_date', 'date', r.from], ['to_date', 'date', r.to]], 'ORDER BY revenue_per_product DESC'),
      db.tvf('BusinessFeedbackOverview', [['business_id', 'int', req.biz.business_id]]),
    ]);
  }
  const total = sales.reduce((s, x) => s + Number(x.revenue_per_product || 0), 0);
  const units = sales.reduce((s, x) => s + Number(x.units_sold || 0), 0);
  res.page('partner/performance', { title: 'Performance', r, sales, feedback, total, units, charts: true });
}));

module.exports = router;

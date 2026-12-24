const router = require('express').Router();
const db = require('../db');
const { message } = require('../messages');
const { result, invalid, check, requireRole, wrap, flash, fmt } = require('../helpers');
const { shopView, MISSIONS, ratingsMap, zoneRideTimes, zoneData, missionCounts, rightNow } = require('../discovery');

router.use(requireRole('customer'));

const myId = (req) => req.session.user.id;
const P = (req) => [['customer_id', 'int', myId(req)]];
const wantsJson = (req) => (req.get('Accept') || '').includes('application/json');

// ======================================================================
// Shared data for every customer page: profile, addresses, active cart,
// categories (search overlay) and the "updates" badge.
// ======================================================================
router.use(wrap(async (req, res, next) => {
  const [[profile], addresses, cartId, categories, orders] = await Promise.all([
    db.tvf('h_CustomerProfile', P(req)),
    db.tvf('h_MyAddresses', P(req), 'ORDER BY is_active DESC, address_id'),
    db.scalar('h_MyActiveCart', P(req)),
    db.view('h_ProductCategories', 'ORDER BY category'),
    db.tvf('My_Order_History', P(req), 'ORDER BY order_date DESC'),
  ]);
  let cartItems = [];
  if (cartId) cartItems = await db.tvf('h_CartItems', [['cart_id', 'int', cartId]]);
  Object.assign(req, { profile, addresses, cartId, cartItems, orders });

  // updates badge: events since the customer last opened Updates (or the last 24 h)
  const recent = orders.filter((o) => Date.now() - new Date(o.order_date).getTime() < 3 * 864e5 || isLive(o)).slice(0, 8);
  const events = await buildEvents(recent);
  const since = req.session.updatesSeen || Date.now() - 864e5;
  req.events = events;
  Object.assign(res.locals, {
    profile, addresses, cartId, cartItems, categories,
    cartCount: cartItems.reduce((s, i) => s + i.quantity, 0),
    wrappedYear: new Date().getFullYear(),
    wrappedReady: orders.some((o) => o.status !== 'Cancelled' && new Date(o.order_date).getFullYear() === new Date().getFullYear()),
    updatesCount: events.filter((e) => e.at && e.at.getTime() > since).length,
  });
  if (profile && profile.account_status === 'Blacklisted') {
    res.locals.flash.push({ type: 'error', text: 'Your account is blacklisted, so you can’t order, check out or reorder. Contact support.' });
  }
  next();
}));

const noAddressFix = { href: '/customer/account#addresses', label: 'Add an address' };
const isLive = (o) => o.status === 'Placed' || o.status === 'In Progress';

// ----------------------------------------------------------------------
// Helpers built only on data the database already returns
// ----------------------------------------------------------------------
async function favoriteSets(req) {
  const [prods, biz] = await Promise.all([db.tvf('My_Favorites', P(req)), db.tvf('h_MyFavoriteBusinesses', P(req))]);
  return { prods, biz, prodIds: new Set(prods.map((p) => p.product_id)), bizIds: new Set(biz.map((b) => b.business_id)) };
}
// Estimated arrival of an order part already on its way:
//   ride time  = zone's real average pickup-to-door time (ZoneDeliveryPerformance),
//                or 40% of the business's expected time when the zone has no history;
//   before pickup: assigned_at + max(expected_delivery_time, ride + 5 min)
//   after pickup:  picked_up_at + ride time
function estimate(part, zoneAvg) {
  if (!['Placed', 'Assigned', 'Picked Up'].includes(part.status)) return null;
  const expected = Number(part.expected_delivery_time || 30);
  const ride = zoneAvg !== null && zoneAvg !== undefined ? Number(zoneAvg) : Math.max(8, Math.round(expected * 0.4));
  let at;
  if (part.status === 'Picked Up' && part.picked_up_at) at = new Date(new Date(part.picked_up_at).getTime() + ride * 60000);
  else {
    const start = part.assigned_at ? new Date(part.assigned_at) : new Date();
    at = new Date(start.getTime() + Math.max(expected, ride + 5) * 60000);
  }
  const minsLeft = Math.round((at.getTime() - Date.now()) / 60000);
  return {
    at, minsLeft, late: minsLeft < 0, ride, expected,
    basis: zoneAvg !== null && zoneAvg !== undefined
      ? `${part.business_name} usually needs ${expected} min; rides in this zone average ${Math.round(ride)} min.`
      : `${part.business_name} usually needs ${expected} min; this zone has no ride history yet.`,
  };
}

// Notifications feed built from real order events.
async function buildEvents(orders) {
  const parts = await Promise.all(orders.map((o) => db.tvf('h_OrderSubOrders', [['order_id', 'int', o.order_id]])));
  const ev = [];
  orders.forEach((o, i) => {
    const href = `/customer/orders/${o.order_id}`;
    ev.push({ kind: 'Placed', icon: 'receipt', at: new Date(o.order_date), href, title: `Order #${o.order_id} placed`, text: `${o.number_of_suborders} shop${o.number_of_suborders === 1 ? '' : 's'} · ${fmt.money(o.total_amount)} EGP by ${String(o.payment_method || '').toLowerCase()}` });
    parts[i].forEach((p) => {
      if (p.assigned_at) ev.push({ kind: 'Assigned', icon: 'user-check', at: new Date(p.assigned_at), href, title: `${p.rider_name || 'A rider'} is on it`, text: `Picking up your ${p.business_name} order (#${o.order_id})` });
      if (p.picked_up_at) ev.push({ kind: 'Picked', icon: 'bike', at: new Date(p.picked_up_at), href, title: `On the way from ${p.business_name}`, text: `${p.rider_name || 'Your rider'} picked it up` });
      if (p.delivered_at) ev.push({ kind: 'Delivered', icon: 'package-check', at: new Date(p.delivered_at), href, title: `${p.business_name} delivered`, text: p.has_feedback ? 'Thanks for your review' : 'How was it? Leave a review and rate your rider' });
    });
    if (o.status === 'Cancelled') ev.push({ kind: 'Cancelled', icon: 'circle-x', at: null, sortAt: new Date(o.order_date), href, title: `Order #${o.order_id} cancelled`, text: Number(o.refunded_amount) > 0 ? `${fmt.money(o.refunded_amount)} EGP ${o.payment_method === 'Cash' ? 'not collected' : 'refunded to your wallet'}` : 'Nothing was charged' });
  });
  return ev.sort((a, b) => (b.at || b.sortAt) - (a.at || a.sortAt));
}

// Return-code result for normal forms or JSON (add to cart without reloading).
function respond(req, res, action, code, ctx, to, extra = {}) {
  if (wantsJson(req)) {
    const m = message(action, code, ctx);
    return res.status(code === 0 ? 200 : 422).json({ ok: code === 0, ...m, fix: code !== 0 ? ctx.fix || null : null, ...extra });
  }
  return result(req, res, action, code, ctx, to);
}

// ======================================================================
// Home: contextual hero, missions, usuals, deals, trending, street, budget
// ======================================================================
router.get('/', wrap(async (req, res) => {
  if (!req.profile || !req.profile.active_address) {
    const zones = await db.view('h_ZoneList', 'ORDER BY zone_name');
    return res.page('customer/home', { title: 'Home', zones, onboarding: true });
  }
  const [z, recommended, favs, usualsRaw, vouchers] = await Promise.all([
    zoneData(req), db.tvf('Recommended_Products', P(req)), favoriteSets(req), db.tvf('h_MyUsuals', P(req)), db.tvf('h_MyVouchers', P(req)),
  ]);
  const { shops, shopsById, products, ratings, rides } = z;
  const byId = Object.fromEntries(products.map((p) => [p.product_id, p]));
  const sortedShops = [...shops].sort((a, b) => b.is_open_now - a.is_open_now || a.etaMins - b.etaMins);
  const spotlight = sortedShops.find((s) => s.is_open_now) || null;

  let liveHero = null;
  const live = req.orders.filter(isLive);
  if (live.length) {
    const o = live[0];
    const parts = await db.tvf('h_OrderSubOrders', [['order_id', 'int', o.order_id]]);
    const etas = parts.map((p) => estimate(p, rides[o.zone_name])).filter(Boolean).sort((a, b) => b.at - a.at);
    const stage = parts.some((p) => p.status === 'Picked Up') ? 2 : parts.some((p) => p.status === 'Assigned') ? 1 : 0;
    liveHero = { order: o, parts, eta: etas[0] || null, stage, more: live.length - 1 };
  }
  const delivered = req.orders.filter((o) => o.status === 'Delivered').slice(0, 4);
  const againParts = await Promise.all(delivered.map((o) => db.tvf('h_OrderSubOrders', [['order_id', 'int', o.order_id]])));
  const again = delivered.map((o, i) => ({ ...o, shops: againParts[i].map((p) => p.business_name), sameZone: o.zone_name === req.profile.active_zone }));

  const usuals = usualsRaw.map((u) => ({ ...u, inZone: !!byId[u.product_id], live: byId[u.product_id] }))
    .sort((a, b) => (b.inZone && b.is_orderable) - (a.inZone && a.is_orderable) || b.times_ordered - a.times_ordered).slice(0, 8);
  const deals = products.filter((p) => Number(p.discount_amount) > 0).sort((a, b) => b.savingsPct - a.savingsPct).slice(0, 8);
  const trending = products.filter((p) => p.sold > 0).sort((a, b) => b.sold - a.sold).slice(0, 5);
  const tried = new Set(againParts.flat().map((p) => p.business_id));
  const now = rightNow(products, shopsById);
  const budget = products.map((p) => ({ id: p.product_id, n: p.product_name, s: p.business_name, b: p.business_id, p: Number(p.final_price), o: p.open, c: p.category }));
  const zones = await db.view('h_ZoneList');
  const zone = zones.find((x) => x.zone_name === req.profile.active_zone);
  res.page('customer/home', {
    title: 'Home', shops: sortedShops, spotlight, recommended, favs, ratings, liveHero, again, usuals, deals, trending, now,
    missions: missionCounts(products), budget, fee: zone ? Number(zone.delivery_fee) : 0, trendWindow: z.trendWindow,
    triedCount: shops.filter((s) => tried.has(s.business_id)).length, voucherCount: vouchers.length, productCount: products.length,
  });
}));

// ======================================================================
// Explore: the street, shops, items (search, categories, missions) (3.6a)
// ======================================================================
router.get('/browse', wrap(async (req, res) => {
  const q = (req.query.q || '').trim().slice(0, 100);
  const category = (req.query.category || '').trim();
  const mission = MISSIONS.find((m) => m.key === req.query.mission) ? req.query.mission : '';
  const filter = ['open', 'express', 'Restaurant', 'Pharmacy'].includes(req.query.f) ? req.query.f : '';
  const sort = ['fast', 'rating', 'name'].includes(req.query.sort) ? req.query.sort : 'fast';
  let view = ['street', 'shops', 'items'].includes(req.query.view) ? req.query.view : (q || category || mission ? 'items' : 'street');
  if (!req.profile || !req.profile.active_address) return res.page('customer/browse', { title: 'Explore', noAddress: true, q, view });
  const [z, favs] = await Promise.all([zoneData(req), favoriteSets(req)]);
  const { shops, shopsById, products, ratings } = z;
  let shopResults = shops.map((s) => ({ ...s, sameZone: true }));
  let mode = 'all';
  if (q) {
    mode = 'search';
    const rows = await db.tvf('Search_Platform', [['customer_id', 'int', myId(req)], ['keyword', 'str', q]], 'ORDER BY priority, business_id');
    shopResults = rows.map((r) => ({ ...(shopsById[r.business_id] || {}), ...r, sameZone: true }));
  } else if (category) {
    mode = 'category';
    const rows = await db.tvf('Nearby_Businesses_By_Category', [['address_id', 'int', req.profile.active_address_id], ['product_category', 'str', category]]);
    shopResults = rows.map((r) => ({ ...(shopsById[r.business_id] || {}), ...r, sameZone: !!r.same_zone }));
  }
  const total = shopResults.length;
  if (filter === 'open') shopResults = shopResults.filter((b) => b.is_open_now);
  if (filter === 'express') shopResults = shopResults.filter((b) => b.express);
  if (filter === 'Restaurant' || filter === 'Pharmacy') shopResults = shopResults.filter((b) => b.business_type === filter);
  if (mode !== 'search') {
    const rate = (b) => (ratings[b.business_id] && Number(ratings[b.business_id].avg_rating)) || 0;
    shopResults.sort((a, b) => (b.sameZone - a.sameZone)
      || (sort === 'rating' ? rate(b) - rate(a) : sort === 'name' ? a.business_name.localeCompare(b.business_name) : (b.is_open_now ? 1 : 0) - (a.is_open_now ? 1 : 0) || (a.etaMins || 999) - (b.etaMins || 999)));
  }
  const maxPrice = Math.max(50, ...products.map((p) => Number(p.final_price)));
  const street = [...shops].sort((a, b) => a.business_name.localeCompare(b.business_name));
  const counts = Object.fromEntries(street.map((s) => [s.business_id, products.filter((p) => p.business_id === s.business_id).length]));
  res.page('customer/browse', {
    title: 'Explore', q, category, mission, filter, sort, view, mode, shopResults, total, ratings, favs, products, maxPrice,
    missions: missionCounts(products), street, counts, cats: [...new Set(products.map((p) => p.category))].sort(),
  });
}));

// instant search for the overlay: shops (Search_Platform) + items in the zone
router.get('/api/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (!q || !req.profile || !req.profile.active_address) return res.json({ results: [], items: [] });
  const [rows, z] = await Promise.all([
    db.tvf('Search_Platform', [['customer_id', 'int', myId(req)], ['keyword', 'str', q]], 'ORDER BY priority, business_id'),
    zoneData(req),
  ]);
  const ql = q.toLowerCase();
  res.json({
    results: rows.slice(0, 6).map((r) => {
      const d = z.shopsById[r.business_id] || {};
      return { id: r.business_id, name: r.business_name, type: d.business_type || '', open: !!d.is_open_now, eta: d.etaMins || null, express: !!d.express, initials: fmt.initials(r.business_name) };
    }),
    items: z.products.filter((p) => p.product_name.toLowerCase().includes(ql) || String(p.category).toLowerCase().includes(ql)).slice(0, 6)
      .map((p) => ({ id: p.product_id, bid: p.business_id, name: p.product_name, shop: p.business_name, price: fmt.money(p.final_price), deal: p.savingsPct, open: p.open })),
  });
}));

// "often ordered with" for the product sheet (only orderable items in my zone)
router.get('/api/products/:id/also', wrap(async (req, res) => {
  const [rows, z] = await Promise.all([db.tvf('h_AlsoOrdered', [['product_id', 'int', req.params.id]]), zoneData(req)]);
  const inZone = new Set(z.products.map((p) => p.product_id));
  res.json({ items: rows.filter((r) => inZone.has(r.product_id)).sort((a, b) => b.together_count - a.together_count).slice(0, 4)
    .map((r) => ({ id: r.product_id, name: r.product_name, shop: r.business_name, bid: r.business_id, price: fmt.money(r.final_price), times: r.together_count })) });
}));

// ======================================================================
// Store profile: menu, reviews, info (3.6a, 3.6b)
// ======================================================================
router.get('/business/:id', wrap(async (req, res) => {
  const id = req.params.id;
  const [[biz], products, favs, ratings, rides, zoneBiz] = await Promise.all([
    db.tvf('h_BusinessDetails', [['business_id', 'int', id]]),
    db.tvf('h_BusinessProducts', [['business_id', 'int', id]], 'ORDER BY category, product_name'),
    favoriteSets(req), ratingsMap(), zoneRideTimes(), db.tvf('h_ZoneBusinesses', P(req)),
  ]);
  if (!biz || biz.status !== 'Active') {
    res.status(404);
    return res.page('error', { title: 'Not available', heading: 'This shop isn’t available', detail: 'It may be waiting for approval or suspended. Explore other shops that deliver to you.' });
  }
  const [reviews, [overview], best, usuals, phones, zones] = await Promise.all([
    db.tvf('h_BusinessReviews', [['business_id', 'int', id]], 'ORDER BY feedback_date DESC'),
    db.tvf('BusinessFeedbackOverview', [['business_id', 'int', id]]),
    db.tvf('h_BusinessBestSellers', [['business_id', 'int', id]]),
    db.tvf('h_MyUsuals', P(req)),
    db.tvf('h_BusinessPhones', [['business_id', 'int', id]]),
    db.view('h_ZoneList'),
  ]);
  const sameZone = !!(req.profile && biz.zone_name === req.profile.active_zone);
  const view = shopView({ ...biz, ...(zoneBiz.find((z) => String(z.business_id) === String(id)) || {}) }, rides[biz.zone_name]);
  const inCart = Object.fromEntries(req.cartItems.map((i) => [i.product_id, i.quantity]));
  const soldBy = Object.fromEntries(best.map((b) => [b.product_id, Number(b.units_sold)]));
  const groups = products.reduce((acc, p) => { (acc[p.category] = acc[p.category] || []).push(p); return acc; }, {});
  const bestSellers = products.filter((p) => soldBy[p.product_id]).sort((a, b) => soldBy[b.product_id] - soldBy[a.product_id]).slice(0, 4);
  const avail = new Set(products.map((p) => p.product_id));
  const myHere = usuals.filter((u) => String(u.business_id) === String(id) && avail.has(u.product_id)).sort((a, b) => b.times_ordered - a.times_ordered).slice(0, 4);
  const deals = products.filter((p) => Number(p.discount_amount) > 0);
  const cartShops = [...new Set(req.cartItems.map((i) => i.business_id))];
  const zone = zones.find((z) => z.zone_name === biz.zone_name);
  const prices = products.map((p) => Number(p.final_price));
  res.page('customer/business', {
    title: biz.business_name, biz: view, groups, favs, sameZone, inCart, summary: ratings[biz.business_id], reviews, overview, soldBy,
    bestSellers, myHere, deals, phones, priceRange: prices.length ? [Math.min(...prices), Math.max(...prices)] : null,
    thisShopItems: req.cartItems.filter((i) => String(i.business_id) === String(id)),
    otherShopsInCart: cartShops.filter((b) => String(b) !== String(id)).length,
    zoneFee: zone ? Number(zone.delivery_fee) : null,
  });
}));

router.post('/favorite', wrap(async (req, res) => {
  const type = req.body.item_type === 'Business' ? 'Business' : 'Product';
  const added = req.body.on !== '1';
  const code = await db.proc('Toggle_Favorite', [['customer_id', 'int', myId(req)], ['item_id', 'int', req.body.item_id], ['item_type', 'str', type]]);
  respond(req, res, 'toggleFavorite', code, { name: req.body.name, added }, undefined, { on: code === 0 ? added : !added });
}));

router.get('/favorites', wrap(async (req, res) => {
  const [favs, recommended] = await Promise.all([favoriteSets(req), db.tvf('Recommended_Products', P(req))]);
  res.page('customer/favorites', { title: 'Favorites', favs, recommended });
}));

// ======================================================================
// Cart (3.5d)
// ======================================================================
async function ensureCart(req) {
  if (req.cartId) return { cartId: req.cartId, code: 0 };
  const code = await db.proc('Create_Cart', P(req));
  if (code !== 0) return { cartId: null, code };
  return { cartId: await db.scalar('h_MyActiveCart', P(req)), code: 0, created: true };
}

function renderSheet(req, res, items) {
  return new Promise((resolve) => {
    req.app.render('partials/cart-sheet', { ...res.locals, cartItems: items }, (err, html) => resolve(err ? null : html));
  });
}

router.post('/cart/create', wrap(async (req, res) => {
  const code = await db.proc('Create_Cart', P(req));
  result(req, res, 'createCart', code, { address: req.profile && req.profile.active_address, fix: code === -1 ? noAddressFix : null }, '/customer/cart');
}));

router.post('/cart/add', wrap(async (req, res) => {
  const b = req.body;
  const c = check(b).required('product_id', 'Product').number('quantity', 'Quantity', { min: 1, max: 10, int: true }).maxLen('notes', 'Note', 255);
  if (!c.ok) {
    if (wantsJson(req)) return res.status(422).json({ ok: false, type: 'error', text: c.errors.join(' ').replace('at most 10', 'at most 10 (the limit per product)') });
    return invalid(req, res, c.errors.map((e) => e.replace('at most 10', 'at most 10 (the limit per product)')));
  }
  const cart = await ensureCart(req);
  if (!cart.cartId) return respond(req, res, 'createCart', cart.code, { fix: cart.code === -1 ? noAddressFix : null });
  const inCart = (req.cartItems.find((i) => String(i.product_id) === String(b.product_id)) || {}).quantity || 0;
  const code = await db.proc('Add_To_Cart', [
    ['cart_id', 'int', cart.cartId], ['product_id', 'int', b.product_id], ['quantity', 'int', b.quantity], ['notes', 'str', (b.notes || '').trim() || null],
  ]);
  const fix = code === -5 ? { href: '/customer/account#addresses', label: 'Change active address' } : null;
  if (wantsJson(req)) {
    const items = await db.tvf('h_CartItems', [['cart_id', 'int', cart.cartId]]);
    const count = items.reduce((s, i) => s + i.quantity, 0);
    const sheet = await renderSheet(req, res, items);
    const mine = items.find((i) => String(i.product_id) === String(b.product_id));
    return respond(req, res, 'addToCart', code, { name: b.name, qty: b.quantity, inCart, fix }, undefined, { count, sheet, inCartNow: mine ? mine.quantity : 0 });
  }
  result(req, res, 'addToCart', code, { name: b.name, qty: b.quantity, inCart, fix });
}));

router.post('/cart/remove', wrap(async (req, res) => {
  if (!req.cartId) return res.redirect('/customer/cart');
  const code = await db.proc('Remove_From_Cart', [['cart_id', 'int', req.cartId], ['product_id', 'int', req.body.product_id]]);
  result(req, res, 'removeFromCart', code, { name: req.body.name }, '/customer/cart');
}));

// Change a quantity with the Milestone 2 procedures only:
// more -> Add_To_Cart(difference); less -> Remove_From_Cart then Add_To_Cart(new qty, same note); 0 -> Remove_From_Cart.
router.post('/cart/set', wrap(async (req, res) => {
  const item = req.cartItems.find((i) => String(i.product_id) === String(req.body.product_id));
  const qty = parseInt(req.body.qty, 10);
  const back = '/customer/cart';
  if (!req.cartId || !item) return respond(req, res, 'removeFromCart', -1, { name: req.body.name }, back);
  if (!Number.isInteger(qty) || qty < 0) return respond(req, res, 'addToCart', -1, {}, back);
  if (qty > 10) return respond(req, res, 'addToCart', -6, { inCart: item.quantity }, back);
  let code = 0, action = 'addToCart';
  if (qty === 0) { action = 'removeFromCart'; code = await db.proc('Remove_From_Cart', [['cart_id', 'int', req.cartId], ['product_id', 'int', item.product_id]]); }
  else if (qty > item.quantity) code = await db.proc('Add_To_Cart', [['cart_id', 'int', req.cartId], ['product_id', 'int', item.product_id], ['quantity', 'int', qty - item.quantity], ['notes', 'str', null]]);
  else if (qty < item.quantity) {
    code = await db.proc('Remove_From_Cart', [['cart_id', 'int', req.cartId], ['product_id', 'int', item.product_id]]);
    if (code === 0) code = await db.proc('Add_To_Cart', [['cart_id', 'int', req.cartId], ['product_id', 'int', item.product_id], ['quantity', 'int', qty], ['notes', 'str', item.notes]]);
  }
  const ctx = { name: item.product_name, qty: qty - item.quantity > 0 ? qty - item.quantity : qty, inCart: item.quantity };
  if (wantsJson(req) && code === 0) return res.json({ ok: true, type: 'success', text: qty === 0 ? `${item.product_name} was removed from your bag.` : `${item.product_name}: ${qty} in your bag.` });
  if (wantsJson(req)) return respond(req, res, action, code, ctx, back);
  if (code === 0) { flash(req, 'success', qty === 0 ? `${item.product_name} was removed from your bag.` : `${item.product_name}: ${qty} in your bag.`); return res.redirect(back); }
  result(req, res, action, code, ctx, back);
}));

// Add, change or clear the note on a bag item. MS2 has no "edit note" procedure, so this
// uses Remove_From_Cart then Add_To_Cart with the same quantity and the new note.
router.post('/cart/note', wrap(async (req, res) => {
  const back = '/customer/cart';
  const item = req.cartItems.find((i) => String(i.product_id) === String(req.body.product_id));
  if (!req.cartId || !item) return respond(req, res, 'removeFromCart', -1, { name: req.body.name }, back);
  const note = (req.body.notes || '').trim();
  if (note.length > 255) return invalid(req, res, ['Keep the note under 255 characters.'], back);
  if (note === (item.notes || '')) return res.redirect(back);
  let code = await db.proc('Remove_From_Cart', [['cart_id', 'int', req.cartId], ['product_id', 'int', item.product_id]]);
  if (code === 0) code = await db.proc('Add_To_Cart', [['cart_id', 'int', req.cartId], ['product_id', 'int', item.product_id], ['quantity', 'int', item.quantity], ['notes', 'str', note || null]]);
  if (code !== 0) return result(req, res, 'addToCart', code, { name: item.product_name, qty: item.quantity, inCart: 0 }, back);
  flash(req, 'success', note ? `Note saved for ${item.product_name}. ${item.business_name} will see it with your order.` : `Note removed from ${item.product_name}.`);
  res.redirect(back + '#item-' + item.product_id);
}));

// "What exactly will I pay, and why?" (3.5e)
async function breakdown(req) {
  const zones = await db.view('h_ZoneList');
  const zone = zones.find((z) => req.profile && z.zone_id === req.profile.active_zone_id);
  const fee = zone ? Number(zone.delivery_fee) : 0;
  const groups = [];
  for (const it of req.cartItems) {
    let g = groups.find((x) => x.business_id === it.business_id);
    if (!g) { g = { business_id: it.business_id, business_name: it.business_name, items: [], subtotal: 0 }; groups.push(g); }
    g.items.push(it);
    g.subtotal += Number(it.line_total);
  }
  const details = await Promise.all(groups.map((g) => db.tvf('h_BusinessDetails', [['business_id', 'int', g.business_id]])));
  groups.forEach((g, i) => {
    const d = details[i][0] || {};
    g.open = !!d.is_open_now; g.status = d.status; g.zone_name = d.zone_name; g.business_type = d.business_type;
    g.hours = `${fmt.fmtTime(d.opening_hour)}–${fmt.fmtTime(d.closing_hour)}`;
    g.expected = d.expected_delivery_time;
    g.fee = fee;
    g.problems = [];
    if (d.status !== 'Active') g.problems.push('This shop isn’t active anymore.');
    else if (!g.open) g.problems.push(`Closed now (open ${g.hours}).`);
    if (zone && d.zone_name !== zone.zone_name) g.problems.push(`It’s in ${d.zone_name}, not ${zone.zone_name}.`);
    g.items.forEach((it) => { if (!it.is_available) g.problems.push(`${it.product_name} isn’t available anymore.`); });
  });
  const subtotal = groups.reduce((s, g) => s + g.subtotal, 0);
  const fees = groups.length * fee;
  // basket optimizer: the smallest shop is the one whose delivery fee weighs most
  const smallest = groups.length > 1 ? [...groups].sort((a, b) => a.subtotal - b.subtotal)[0] : null;
  return { groups, subtotal, fees, fee, zone, total: subtotal + fees, blocked: groups.some((g) => g.problems.length), smallest };
}

router.get('/cart', wrap(async (req, res) => {
  const [bd, vouchers, cards] = await Promise.all([
    breakdown(req), db.tvf('h_MyVouchers', P(req), 'ORDER BY expiry_date'), db.tvf('h_MyCards', P(req)),
  ]);
  const today = fmt.isoDate();
  let extras = { suggestions: [], best: null, savings: 0, arrival: null, ride: null, voucherValues: {} };
  if (bd.groups.length && req.profile && req.profile.active_address) {
    const z = await zoneData(req);
    extras.ride = z.ride;
    const inCart = new Set(req.cartItems.map((i) => i.product_id));
    const shopIds = new Set(bd.groups.map((g) => g.business_id));
    const byId = Object.fromEntries(z.products.map((p) => [p.product_id, p]));
    // rides along free: products from shops already in the bag
    extras.suggestions = z.products.filter((p) => shopIds.has(p.business_id) && !inCart.has(p.product_id))
      .sort((a, b) => b.sold - a.sold || b.savingsPct - a.savingsPct).slice(0, 6);
    // what shop discounts are saving you right now
    extras.savings = req.cartItems.reduce((s, i) => s + (byId[i.product_id] ? Number(byId[i.product_id].discount_amount) * i.quantity : 0), 0);
    // best voucher: ask Calculate_Voucher_Discount for each one
    const vals = await Promise.all(vouchers.map((v) => db.scalar('Calculate_Voucher_Discount', [['voucher_id', 'int', v.voucher_id], ['order_subtotal', 'money', bd.subtotal]])));
    vouchers.forEach((v, i) => { extras.voucherValues[v.voucher_id] = Math.max(0, Number(vals[i] || 0)); });
    const top = vouchers.map((v) => ({ ...v, value: extras.voucherValues[v.voucher_id] })).sort((a, b) => b.value - a.value)[0];
    if (top && top.value > 0) extras.best = top;
    const etas = bd.groups.map((g) => z.shopsById[g.business_id]).filter(Boolean).map((s) => s.etaMins);
    if (etas.length) extras.arrival = new Date(Date.now() + Math.max(...etas) * 60000);
  }
  res.page('customer/cart', { title: 'Bag', bd, vouchers, ...extras, cards: cards.map((c) => ({ ...c, expired: fmt.dateInput(c.expiration_date) < today })) });
}));

router.get('/checkout/discount', wrap(async (req, res) => {
  const vouchers = await db.tvf('h_MyVouchers', P(req));
  const v = vouchers.find((x) => String(x.voucher_id) === String(req.query.voucher_id));
  if (!v) return res.json({ discount: 0 });
  const subtotal = req.cartItems.reduce((s, i) => s + Number(i.line_total), 0);
  const d = await db.scalar('Calculate_Voucher_Discount', [['voucher_id', 'int', v.voucher_id], ['order_subtotal', 'money', subtotal]]);
  res.json({ discount: Math.max(0, Number(d || 0)), code: v.promo_code });
}));

router.post('/checkout', wrap(async (req, res) => {
  const b = req.body;
  if (!req.cartId) { flash(req, 'error', 'Your bag is empty. Add products before checking out.', { fix: { href: '/customer/browse', label: 'Explore shops' } }); return res.redirect('/customer/cart'); }
  const c = check(b).oneOf('payment_method', 'payment method', ['Cash', 'Card', 'Wallet']);
  if (b.payment_method === 'Card') c.required('card_id', 'A card');
  if (!c.ok) return invalid(req, res, c.errors, '/customer/cart');
  const [vouchers, cards] = await Promise.all([db.tvf('h_MyVouchers', P(req)), db.tvf('h_MyCards', P(req))]);
  const voucher = b.voucher_id ? vouchers.find((v) => String(v.voucher_id) === String(b.voucher_id)) : null;
  const card = b.payment_method === 'Card' ? cards.find((x) => String(x.card_id) === String(b.card_id)) : null;
  if (b.voucher_id && !voucher) return invalid(req, res, ['That voucher can’t be used anymore. Choose another one or none.'], '/customer/cart');
  if (b.payment_method === 'Card' && !card) return invalid(req, res, ['Choose one of your saved cards.'], '/customer/cart');

  const known = new Set(req.orders.map((o) => o.order_id));
  const code = await db.proc('Checkout_Cart', [
    ['cart_id', 'int', req.cartId], ['voucher_id', 'int', voucher ? voucher.voucher_id : null],
    ['payment_method', 'str', b.payment_method], ['card_id', 'int', card ? card.card_id : null],
  ]);
  if (code !== 0) {
    const fix = { '-5': { href: '/customer/account#addresses', label: 'Change active address' }, '-9': { href: '/customer/browse', label: 'Explore shops' }, '-7': b.payment_method === 'Card' ? { href: '/customer/account#cards', label: 'Add a card' } : null }[String(code)];
    return result(req, res, 'checkout', code, { method: b.payment_method, fix }, '/customer/cart');
  }
  const after = await db.tvf('My_Order_History', P(req));
  const order = after.filter((o) => !known.has(o.order_id)).sort((a, z) => z.order_id - a.order_id)[0];
  result(req, res, 'checkout', 0, { total: order ? fmt.money(order.total_amount) : '', method: b.payment_method.toLowerCase() },
    order ? `/customer/orders/${order.order_id}?placed=1` : '/customer/orders');
}));

// ======================================================================
// Orders, live tracking, cancel, reorder, feedback (3.6c–e)
// ======================================================================
const myOrder = (req, id) => req.orders.find((o) => String(o.order_id) === String(id)) || null;

router.get('/orders', wrap(async (req, res) => {
  const rides = await zoneRideTimes();
  const orders = req.orders;
  const live = orders.filter(isLive);
  const parts = await Promise.all(orders.slice(0, 30).map((o) => db.tvf('h_OrderSubOrders', [['order_id', 'int', o.order_id]])));
  const shopsOf = {}, etas = {};
  orders.slice(0, 30).forEach((o, i) => {
    shopsOf[o.order_id] = parts[i].map((p) => p.business_name);
    if (isLive(o)) {
      const e = parts[i].map((p) => estimate(p, rides[o.zone_name])).filter(Boolean).sort((a, b) => b.at - a.at)[0];
      if (e) etas[o.order_id] = e;
    }
  });
  const filter = req.query.show === 'past' ? 'past' : req.query.show === 'live' ? 'live' : 'all';
  const shown = orders.filter((o) => filter === 'all' || (filter === 'live' ? isLive(o) : !isLive(o)));
  const spent = orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + Number(o.total_amount) - Number(o.refunded_amount || 0), 0);
  const saved = orders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + Number(o.discount_amount || 0), 0);
  const tally = {};
  Object.values(shopsOf).flat().forEach((n) => { tally[n] = (tally[n] || 0) + 1; });
  const topShop = Object.entries(tally).sort((a, b) => b[1] - a[1])[0] || null;
  res.page('customer/orders', { title: 'My orders', orders, shown, live, etas, filter, shopsOf, spent, saved, topShop });
}));

router.get('/orders/:id', wrap(async (req, res) => {
  const order = myOrder(req, req.params.id);
  if (!order) {
    res.status(404);
    return res.page('error', { title: 'Order not found', heading: 'We couldn’t find this order', detail: 'It isn’t one of your orders. Open My orders to see all of yours.' });
  }
  const [parts, rides] = await Promise.all([
    db.tvf('h_OrderSubOrders', [['order_id', 'int', order.order_id]], 'ORDER BY suborder_id'),
    zoneRideTimes(),
  ]);
  parts.forEach((p) => { p.eta = estimate(p, rides[order.zone_name]); p.rideMins = p.eta ? p.eta.ride : (rides[order.zone_name] || Math.max(8, Math.round(Number(p.expected_delivery_time || 30) * 0.4))); });
  const items = parts.reduce((s, p) => s + Number(p.total_price), 0);
  const fees = parts.reduce((s, p) => s + Number(p.delivery_fee), 0);
  const cancellable = order.status !== 'Cancelled' && !parts.some((p) => p.status === 'Picked Up' || p.status === 'Delivered');
  const refundPreview = cancellable ? Math.max(0, Number(order.total_amount) - Number(order.refunded_amount || 0)) : 0;
  const sameZoneAddresses = req.addresses.filter((a) => a.zone_name === order.zone_name);
  const latest = parts.map((p) => p.eta).filter(Boolean).sort((a, b) => b.at - a.at)[0] || null;
  const stage = order.status === 'Delivered' ? 3 : parts.some((p) => p.status === 'Picked Up') ? 2 : parts.some((p) => p.status === 'Assigned' || p.status === 'Delivered') ? 1 : 0;
  res.page('customer/order', {
    title: `Order #${order.order_id}`, order, parts, items, fees, cancellable, refundPreview, sameZoneAddresses, latest, stage,
    live: isLive(order), signature: parts.map((p) => p.suborder_id + ':' + p.status).join('|'), justPlaced: req.query.placed === '1',
  });
}));

// printable receipt for one of my orders
router.get('/orders/:id/receipt', wrap(async (req, res) => {
  const order = myOrder(req, req.params.id);
  if (!order) return res.redirect('/customer/orders');
  const [parts, lines] = await Promise.all([
    db.tvf('h_OrderSubOrders', [['order_id', 'int', order.order_id]], 'ORDER BY suborder_id'),
    db.tvf('h_OrderItems', [['order_id', 'int', order.order_id], ['customer_id', 'int', myId(req)]]),
  ]);
  const shops = parts.map((p) => ({ ...p, lines: lines.filter((l) => l.business_id === p.business_id) }));
  const items = parts.filter((p) => p.status !== 'Cancelled').reduce((s, p) => s + Number(p.total_price), 0);
  const fees = parts.filter((p) => p.status !== 'Cancelled').reduce((s, p) => s + Number(p.delivery_fee), 0);
  res.page('customer/receipt', { title: `Receipt #${order.order_id}`, bare: true, order, shops, items, fees, address: lines[0] ? lines[0].address_description : null });
}));

// polled by the tracking page; changes in any part's status reload the page
router.get('/api/orders/:id', wrap(async (req, res) => {
  const order = myOrder(req, req.params.id);
  if (!order) return res.status(404).json({ error: 'not found' });
  const parts = await db.tvf('h_OrderSubOrders', [['order_id', 'int', order.order_id]], 'ORDER BY suborder_id');
  res.json({ status: order.status, signature: parts.map((p) => p.suborder_id + ':' + p.status).join('|') });
}));

router.post('/orders/:id/cancel', wrap(async (req, res) => {
  const order = myOrder(req, req.params.id);
  if (!order) return result(req, res, 'cancelOrder', -1, {}, '/customer/orders');
  const refund = Math.max(0, Number(order.total_amount) - Number(order.refunded_amount || 0));
  const code = await db.proc('Cancel_Order', [['order_id', 'int', order.order_id]]);
  result(req, res, 'cancelOrder', code, { order: order.order_id, refund: fmt.money(refund), cash: order.payment_method === 'Cash' }, `/customer/orders/${order.order_id}`);
}));

router.post('/orders/:id/reorder', wrap(async (req, res) => {
  const order = myOrder(req, req.params.id);
  if (!order) return result(req, res, 'reorder', -1, {}, '/customer/orders');
  const c = check(req.body).required('address_id', 'Delivery address');
  if (!c.ok) return invalid(req, res, c.errors);
  if (!req.addresses.some((a) => String(a.address_id) === String(req.body.address_id))) return result(req, res, 'reorder', -3, {});
  const code = await db.proc('Reorder', [['order_id', 'int', order.order_id], ['address_id', 'int', req.body.address_id]]);
  result(req, res, 'reorder', code, { zone: order.zone_name }, code === 0 ? '/customer/cart' : undefined);
}));

async function mySuborder(req, orderId, suborderId) {
  const order = myOrder(req, orderId);
  if (!order) return null;
  const parts = await db.tvf('h_OrderSubOrders', [['order_id', 'int', order.order_id]]);
  return parts.find((p) => String(p.suborder_id) === String(suborderId)) || null;
}

router.post('/orders/:id/parts/:sub/feedback', wrap(async (req, res) => {
  const part = await mySuborder(req, req.params.id, req.params.sub);
  if (!part) return result(req, res, 'feedback', -4, {}, '/customer/orders');
  const c = check(req.body).number('rating', 'Rating', { min: 1, max: 5, int: true }).required('headline', 'Headline')
    .maxLen('headline', 'Headline', 100).maxLen('description', 'Description', 500);
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Submit_Feedback', [
    ['suborder_id', 'int', part.suborder_id], ['headline', 'str', req.body.headline.trim()],
    ['description', 'str', (req.body.description || '').trim()], ['rating', 'int', req.body.rating],
  ]);
  result(req, res, 'feedback', code, { business: part.business_name }, `/customer/orders/${req.params.id}`);
}));

router.post('/orders/:id/parts/:sub/rate-rider', wrap(async (req, res) => {
  const part = await mySuborder(req, req.params.id, req.params.sub);
  if (!part) return result(req, res, 'rateRider', -4, {}, '/customer/orders');
  const c = check(req.body).number('rider_rating', 'Rating', { min: 1, max: 5, int: true });
  if (!c.ok) return invalid(req, res, ['Pick a rating from 1 to 5 stars.']);
  const code = await db.proc('Rate_Rider', [['suborder_id', 'int', part.suborder_id], ['rider_rating', 'int', req.body.rider_rating]]);
  result(req, res, 'rateRider', code, { rider: part.rider_name, rating: req.body.rider_rating }, `/customer/orders/${req.params.id}`);
}));

// ======================================================================
// Updates (notifications from real order events)
// ======================================================================
router.get('/updates', wrap(async (req, res) => {
  const events = await buildEvents(req.orders.slice(0, 15));
  const since = req.session.updatesSeen || Date.now() - 864e5;
  req.session.updatesSeen = Date.now();
  res.locals.updatesCount = 0;
  res.page('customer/updates', { title: 'Updates', events, since });
}));

// ======================================================================
// Passport & vouchers (rewards built from real data)
// ======================================================================
router.get('/rewards', wrap(async (req, res) => {
  const [zoneBiz, vouchers, usuals] = await Promise.all([db.tvf('h_ZoneBusinesses', P(req)), db.tvf('h_MyVouchers', P(req), 'ORDER BY expiry_date'), db.tvf('h_MyUsuals', P(req))]);
  const done = req.orders.filter((o) => o.status !== 'Cancelled');
  const parts = await Promise.all(done.slice(0, 60).map((o) => db.tvf('h_OrderSubOrders', [['order_id', 'int', o.order_id]])));
  const delivered = parts.flat().filter((p) => p.status === 'Delivered');
  const visits = {};
  delivered.forEach((p) => {
    const v = visits[p.business_id] || (visits[p.business_id] = { business_id: p.business_id, business_name: p.business_name, count: 0, last: null });
    v.count += 1;
    if (!v.last || new Date(p.delivered_at) > v.last) v.last = new Date(p.delivered_at);
  });
  const zoneIds = new Set(zoneBiz.map((b) => b.business_id));
  const stamps = [
    ...zoneBiz.filter((b) => visits[b.business_id]).map((b) => ({ ...b, got: true, ...visits[b.business_id] })),
    ...zoneBiz.filter((b) => !visits[b.business_id]).map((b) => ({ ...b, got: false })),
  ];
  const elsewhere = Object.values(visits).filter((v) => !zoneIds.has(v.business_id));
  const got = stamps.filter((s) => s.got).length;

  // levels: recognition for being a regular (no hidden discounts)
  const n = req.orders.filter((o) => o.status === 'Delivered').length;
  const LEVELS = [{ name: 'New neighbour', at: 0 }, { name: 'Regular', at: 3 }, { name: 'Local', at: 10 }, { name: 'Neighbourhood legend', at: 25 }];
  const level = [...LEVELS].reverse().find((l) => n >= l.at);
  const next = LEVELS.find((l) => l.at > n) || null;

  // your Doorly story
  const trips = delivered.map((p) => (p.picked_up_at && p.delivered_at ? (new Date(p.delivered_at) - new Date(p.picked_up_at)) / 60000 : null)).filter((x) => x !== null && x > 0 && x <= 240); // leave out stale trips (picked up long ago, delivered much later)
  const cat = {};
  usuals.forEach((u) => { cat[u.category] = (cat[u.category] || 0) + Number(u.total_quantity); });
  const fav = Object.values(visits).sort((a, b) => b.count - a.count)[0] || null;
  const story = {
    orders: done.length,
    items: usuals.reduce((s, u) => s + Number(u.total_quantity), 0),
    saved: done.reduce((s, o) => s + Number(o.discount_amount || 0), 0),
    shops: Object.keys(visits).length,
    favShop: fav,
    topCat: Object.entries(cat).sort((a, b) => b[1] - a[1])[0] || null,
    avgTrip: trips.length ? Math.round(trips.reduce((a, b) => a + b, 0) / trips.length) : null,
    fastest: trips.length ? Math.round(Math.min(...trips)) : null,
    since: done.length ? new Date(Math.min(...done.map((o) => new Date(o.order_date)))) : null,
    topItem: [...usuals].sort((a, b) => b.total_quantity - a.total_quantity)[0] || null,
  };
  res.page('customer/rewards', { title: 'Rewards', stamps, elsewhere, got, total: zoneBiz.length, vouchers, level, next, levels: LEVELS, delivered: n, story });
}));

// ======================================================================
// Doorly Wrapped: the customer's year in orders (story slides)
// ======================================================================
router.get('/wrapped', wrap(async (req, res) => {
  const year = new Date().getFullYear();
  const inYear = req.orders.filter((o) => new Date(o.order_date).getFullYear() === year);
  const done = inYear.filter((o) => o.status !== 'Cancelled');
  const [zoneBiz, parts, lines] = await Promise.all([
    db.tvf('h_ZoneBusinesses', P(req)),
    Promise.all(done.map((o) => db.tvf('h_OrderSubOrders', [['order_id', 'int', o.order_id]]))),
    Promise.all(done.map((o) => db.tvf('h_OrderItems', [['order_id', 'int', o.order_id], ['customer_id', 'int', myId(req)]]))),
  ]);
  const allParts = parts.flat().filter((p) => p.status !== 'Cancelled');
  const delivered = allParts.filter((p) => p.status === 'Delivered');
  const okShops = new Set(allParts.map((p) => p.business_id));
  const items = lines.flat().filter((l) => okShops.has(l.business_id));
  const mode = (xs) => { const c = {}; xs.forEach((x) => { c[x] = (c[x] || 0) + 1; }); const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return top ? { key: top[0], n: top[1] } : null; };

  const shops = {};
  allParts.forEach((p) => { const v = shops[p.business_id] || (shops[p.business_id] = { name: p.business_name, orders: 0, spent: 0 }); v.orders += 1; v.spent += Number(p.total_price); });
  const fav = Object.values(shops).sort((a, b) => b.orders - a.orders || b.spent - a.spent)[0] || null;
  const dishes = {};
  items.forEach((l) => { const d = dishes[l.product_name] || (dishes[l.product_name] = { name: l.product_name, shop: l.business_name, qty: 0 }); d.qty += Number(l.quantity); });
  const topDish = Object.values(dishes).sort((a, b) => b.qty - a.qty)[0] || null;
  const hour = mode(done.map((o) => new Date(o.order_date).getHours()));
  const day = mode(done.map((o) => new Date(o.order_date).toLocaleDateString('en-GB', { weekday: 'long' })));
  const h = hour ? Number(hour.key) : null;
  const persona = h == null ? null
    : h >= 5 && h < 11 ? { name: 'The early bird', line: 'Breakfast at your door before most of Cairo wakes up.', icon: 'sunrise' }
    : h >= 11 && h < 16 ? { name: 'The lunch hero', line: 'Midday is when you let the neighbourhood cook.', icon: 'sun' }
    : h >= 16 && h < 19 ? { name: 'The afternoon snacker', line: 'That 5 PM craving? You answer it.', icon: 'cookie' }
    : h >= 19 && h < 23 ? { name: 'The dinner regular', line: 'Evenings are for a good meal and no washing up.', icon: 'utensils-crossed' }
    : { name: 'The night owl', line: 'When the street goes quiet, your doorbell rings.', icon: 'moon-star' };
  const trips = delivered.map((p) => (p.picked_up_at && p.delivered_at ? (new Date(p.delivered_at) - new Date(p.picked_up_at)) / 60000 : null)).filter((x) => x !== null && x > 0 && x <= 240);
  const months = new Set(done.map((o) => new Date(o.order_date).getMonth())).size;
  const hh = (x) => `${x % 12 || 12} ${x < 12 ? 'AM' : 'PM'}`;
  const w = {
    year,
    name: (req.profile && req.profile.customer_name ? req.profile.customer_name : req.session.user.name).split(' ')[0],
    orders: done.length,
    cancelled: inYear.length - done.length,
    spent: done.reduce((a, o) => a + Number(o.total_amount), 0),
    items: items.reduce((a, l) => a + Number(l.quantity), 0),
    saved: done.reduce((a, o) => a + Number(o.discount_amount || 0), 0),
    fav, topDish, persona,
    hour: h == null ? null : hh(h), day: day ? day.key : null,
    fastest: trips.length ? Math.round(Math.min(...trips)) : null,
    avgTrip: trips.length ? Math.round(trips.reduce((a, b) => a + b, 0) / trips.length) : null,
    shopsTried: Object.keys(shops).length,
    shopsTotal: zoneBiz.length,
    months,
    first: done.length ? new Date(Math.min(...done.map((o) => new Date(o.order_date)))) : null,
    zone: req.profile ? req.profile.active_zone : '',
  };
  res.page('customer/wrapped', { title: `Your ${year} on Doorly`, bare: true, w });
}));

// ======================================================================
// Profile: addresses and cards (3.5b, 3.5c)
// ======================================================================
router.get('/account', wrap(async (req, res) => {
  const [cards, zones] = await Promise.all([db.tvf('h_MyCards', P(req)), db.view('h_ZoneList', 'ORDER BY zone_name')]);
  const delivered = req.orders.filter((o) => o.status === 'Delivered').length;
  res.page('customer/account', { title: 'Profile', cards, zones, today: fmt.isoDate(), delivered });
}));

router.post('/addresses', wrap(async (req, res) => {
  const c = check(req.body).required('description', 'Address').maxLen('description', 'Address', 150).required('zone_id', 'Zone');
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Add_Customer_Address', [['customer_id', 'int', myId(req)], ['description', 'str', req.body.description.trim()], ['zone_id', 'int', req.body.zone_id]]);
  result(req, res, 'addAddress', code, { name: req.body.description.trim() }, req.body.next === 'home' && code === 0 ? '/customer' : '/customer/account#addresses');
}));

router.post('/addresses/:id/update', wrap(async (req, res) => {
  const c = check(req.body).required('description', 'Address').maxLen('description', 'Address', 150).required('zone_id', 'Zone');
  if (!c.ok) return invalid(req, res, c.errors);
  const code = await db.proc('Update_Delete_Customer_Address', [
    ['customer_id', 'int', myId(req)], ['address_id', 'int', req.params.id], ['description', 'str', req.body.description.trim()],
    ['zone_id', 'int', req.body.zone_id], ['action', 'str', 'Update'],
  ]);
  result(req, res, 'updateAddress', code, {}, '/customer/account#addresses');
}));

router.post('/addresses/:id/delete', wrap(async (req, res) => {
  const code = await db.proc('Update_Delete_Customer_Address', [
    ['customer_id', 'int', myId(req)], ['address_id', 'int', req.params.id], ['description', 'str', null],
    ['zone_id', 'int', null], ['action', 'str', 'Delete'],
  ]);
  result(req, res, 'deleteAddress', code, {}, '/customer/account#addresses');
}));

router.post('/addresses/activate', wrap(async (req, res) => {
  const a = req.addresses.find((x) => String(x.address_id) === String(req.body.address_id));
  const code = await db.proc('Change_Active_Address', [['customer_id', 'int', myId(req)], ['new_address_id', 'int', req.body.address_id]]);
  result(req, res, 'changeActive', code, { name: a ? a.description : 'the address' });
}));

router.post('/cards', wrap(async (req, res) => {
  const b = req.body;
  b.card_no = (b.card_no || '').replace(/\s/g, '');
  if (/^\d{4}-\d{2}$/.test(b.expiration_date || '')) {
    const [y, m] = b.expiration_date.split('-').map(Number);
    b.expiration_date = fmt.isoDate(new Date(y, m, 0));
  }
  const c = check(b).card('card_no').required('card_holder_name', 'Card holder name').maxLen('card_holder_name', 'Card holder name', 100)
    .date('expiration_date', 'Expiry date', { notPast: true });
  const cardNo = b.card_no;
  const last4 = cardNo.slice(-4);
  delete b.card_no; // never send the full number back into a form
  if (!c.ok) return invalid(req, res, c.errors, '/customer/account#cards');
  const code = await db.proc('Add_Card', [
    ['customer_id', 'int', myId(req)], ['card_no', 'str', cardNo], ['card_holder_name', 'str', b.card_holder_name.trim()],
    ['expiration_date', 'date', b.expiration_date],
  ]);
  result(req, res, 'addCard', code, { last4 }, '/customer/account#cards');
}));

module.exports = router;

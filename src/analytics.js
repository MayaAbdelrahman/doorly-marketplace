// Admin analytics: turns the rows from the h_Admin* helpers into the numbers
// and series the dashboard shows. No business rules here, only counting.
const db = require('./db');
const { fmt } = require('./helpers');

const DAY = 86400000;
const PERIODS = [
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: '12m', label: '12 months', days: 365 },
  { key: 'all', label: 'All time', days: null },
];

const iso = (d) => fmt.isoDate(d);
const toDay = (v) => (v instanceof Date ? iso(v) : String(v).slice(0, 10));
const dayDate = (s) => new Date(`${s}T00:00:00`);
// Calendar arithmetic (safe across daylight-saving changes, unlike adding milliseconds).
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sum = (rows, f) => rows.reduce((s, r) => s + (Number(typeof f === 'function' ? f(r) : r[f]) || 0), 0);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (now, before) => (before ? ((now - before) / before) * 100 : null);

// Choose the window, the one before it (for the change arrows) and the bucket size.
function windowFor(key, totals) {
  const p = PERIODS.find((x) => x.key === key) || PERIODS[4];
  const today = dayDate(iso(new Date()));
  let from;
  if (p.days) from = addDays(today, -(p.days - 1));
  else from = totals.first_order_day ? dayDate(toDay(totals.first_order_day)) : addDays(today, -29);
  const to = today;
  const span = Math.round((to - from) / DAY) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(span - 1));
  const bucket = span <= 45 ? 'day' : span <= 220 ? 'week' : 'month';
  return { period: p, from, to, span, prevFrom, prevTo, bucket, hasPrev: !!p.days };
}

function bucketKey(d, bucket) {
  const x = dayDate(toDay(d));
  if (bucket === 'week') { const wd = (x.getDay() + 6) % 7; return iso(addDays(x, -wd)); }
  if (bucket === 'month') return iso(new Date(x.getFullYear(), x.getMonth(), 1));
  return iso(x);
}
function bucketList(w) {
  const keys = [];
  let cur = dayDate(bucketKey(w.from, w.bucket));
  while (cur <= w.to) {
    keys.push(iso(cur));
    if (w.bucket === 'month') cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    else cur = addDays(cur, w.bucket === 'week' ? 7 : 1);
  }
  return keys;
}
function bucketLabel(k, bucket) {
  const d = dayDate(k);
  if (bucket === 'month') return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function series(keys, rows, dateField, bucket, value) {
  const m = Object.fromEntries(keys.map((k) => [k, []]));
  rows.forEach((r) => { const k = bucketKey(r[dateField], bucket); if (m[k]) m[k].push(r); });
  return keys.map((k) => value(m[k]));
}

async function build(periodKey, zoneFilter) {
  const [totals] = await db.view('h_AdminTotals');
  const w = windowFor(periodKey, totals || {});
  const range = (a, b) => [['from', 'date', iso(a)], ['to', 'date', iso(b)]];
  const [allOrdersRaw, partsRaw, prevPartsRaw, productsRaw, ridersRaw, zoneList, bizPerZone] = await Promise.all([
    db.tvf('h_AdminOrders', range(w.hasPrev ? w.prevFrom : w.from, w.to)),
    db.tvf('h_AdminDeliveries', range(w.from, w.to)),
    w.hasPrev ? db.tvf('h_AdminDeliveries', range(w.prevFrom, w.prevTo)) : Promise.resolve([]),
    db.tvf('h_AdminProductSales', range(w.from, w.to)),
    db.view('h_AdminRiders', 'ORDER BY rider_name'),
    db.view('h_ZoneList', 'ORDER BY zone_name'),
    db.view('BusinessesPerZone'),
  ]);

  // ---------- zones (computed before any zone filter) ----------
  const zoneNames = zoneList.map((z) => z.zone_name);
  const zone = zoneNames.includes(zoneFilter) ? zoneFilter : null;
  const curOrdersAll = allOrdersRaw.filter((r) => dayDate(toDay(r.order_day)) >= w.from);
  const zones = zoneList.map((z) => {
    const os = curOrdersAll.filter((o) => o.zone_name === z.zone_name);
    const ps = partsRaw.filter((p) => p.zone_name === z.zone_name && p.total_minutes != null && Number(p.total_minutes) <= 240);
    const bz = bizPerZone.find((b) => b.zone_name === z.zone_name);
    return {
      name: z.zone_name, fee: Number(z.delivery_fee),
      orders: os.length,
      value: os.filter((o) => o.status !== 'Cancelled').reduce((a, o) => a + Number(o.total_amount), 0),
      speed: ps.length ? ps.reduce((a, p) => a + Number(p.total_minutes), 0) / ps.length : null,
      businesses: bz ? Number(bz.business_count) : 0,
      riders: ridersRaw.filter((r) => r.zone_name === z.zone_name).length,
    };
  });
  const byZone = (rows, field = 'zone_name') => (zone ? rows.filter((r) => r[field] === zone) : rows);
  const allOrders = byZone(allOrdersRaw);
  const parts = byZone(partsRaw);
  const prevParts = byZone(prevPartsRaw);
  const products = byZone(productsRaw);
  const riders = byZone(ridersRaw);
  const inRange = (r) => dayDate(toDay(r.order_day)) >= w.from;
  const orders = allOrders.filter(inRange);
  const prevOrders = w.hasPrev ? allOrders.filter((r) => !inRange(r)) : [];
  const keys = bucketList(w);
  const labels = keys.map((k) => bucketLabel(k, w.bucket));

  // ---------- overview ----------
  const live = (rs) => rs.filter((o) => o.status !== 'Cancelled');
  const value = (rs) => sum(live(rs), 'total_amount');
  const commission = (rs) => sum(rs, 'gross_sales') * 0.10;
  const aov = (rs) => (live(rs).length ? value(rs) / live(rs).length : null);
  const done = (rs) => rs.filter((o) => o.status === 'Delivered').length;
  const cancelled = (rs) => rs.filter((o) => o.status === 'Cancelled').length;
  const customers = (rs) => new Set(rs.map((o) => o.customer_id)).size;
  const isNewIn = (o, from, to) => { const f = dayDate(toDay(o.first_order_date)); return f >= from && f <= to; };
  const newCust = (rs, from, to) => new Set(rs.filter((o) => isNewIn(o, from, to)).map((o) => o.customer_id)).size;
  // Averages use realistic deliveries only (up to 4 hours from order to door); stale
  // orders delivered weeks later would otherwise swamp them. They still count as late.
  const MAX_MIN = 240;
  const delivered = (ps) => ps.filter((p) => p.total_minutes != null);
  const timed = (ps) => delivered(ps).filter((p) => Number(p.total_minutes) <= MAX_MIN);
  const avgMin = (ps) => avg(timed(ps).map((p) => Number(p.total_minutes)));
  const lateRate = (ps) => (delivered(ps).length ? (delivered(ps).filter((p) => p.is_late).length / delivered(ps).length) * 100 : null);
  const finished = (rs) => done(rs) + cancelled(rs);
  const completion = (rs) => (finished(rs) ? (done(rs) / finished(rs)) * 100 : null);

  const spark = (fn, rows = orders, field = 'order_day') => series(keys, rows, field, w.bucket, fn);
  const kpis = [
    { key: 'value', label: 'Order value', unit: 'EGP', money: true, now: value(orders), before: value(prevOrders), spark: spark((rs) => value(rs)), note: 'paid by customers, cancelled orders excluded' },
    { key: 'commission', label: 'Platform commission', unit: 'EGP', money: true, now: commission(orders), before: commission(prevOrders), spark: spark((rs) => commission(rs)), note: '10% of item sales' },
    { key: 'orders', label: 'Orders', now: orders.length, before: prevOrders.length, spark: spark((rs) => rs.length), note: `${cancelled(orders)} cancelled` },
    { key: 'aov', label: 'Average order', unit: 'EGP', money: true, now: aov(orders), before: aov(prevOrders), spark: spark((rs) => aov(rs) || 0), note: 'per order that went ahead' },
    { key: 'completion', label: 'Completed', unit: '%', now: completion(orders), before: completion(prevOrders), spark: spark((rs) => completion(rs) || 0), note: 'of finished orders were delivered' },
    { key: 'customers', label: 'Ordering customers', now: customers(orders), before: customers(prevOrders), spark: spark((rs) => customers(rs)), note: `${newCust(orders, w.from, w.to)} new` },
    { key: 'speed', label: 'Average delivery', unit: 'min', now: avgMin(parts), before: avgMin(prevParts), spark: spark((ps) => avgMin(ps) || 0, parts), lowerIsBetter: true, note: 'from order to door' },
    { key: 'late', label: 'Late deliveries', unit: '%', now: lateRate(parts), before: lateRate(prevParts), spark: spark((ps) => lateRate(ps) || 0, parts), lowerIsBetter: true, note: 'over the shop’s expected time' },
  ].map((k) => ({ ...k, change: w.hasPrev ? pct(k.now || 0, k.before || 0) : null }));

  // ---------- revenue & orders ----------
  const STATUS = ['Delivered', 'In Progress', 'Placed', 'Cancelled'];
  const byStatus = STATUS.map((s) => ({ status: s, n: orders.filter((o) => o.status === s).length }));
  const trend = {
    labels,
    value: spark((rs) => Math.round(value(rs) * 100) / 100),
    commission: spark((rs) => Math.round(commission(rs) * 100) / 100),
    status: Object.fromEntries(STATUS.map((s) => [s, spark((rs) => rs.filter((o) => o.status === s).length)])),
  };
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  orders.forEach((o) => { heat[Number(o.weekday0)][Number(o.order_hour)] += 1; });
  const heatMax = Math.max(1, ...heat.flat());
  const hourTotals = Array.from({ length: 24 }, (_, h) => heat.reduce((s, row) => s + row[h], 0));
  const dayTotals = heat.map((row) => row.reduce((a, b) => a + b, 0));
  const peakHour = hourTotals.indexOf(Math.max(...hourTotals));
  const peakDay = dayTotals.indexOf(Math.max(...dayTotals));
  const parts1 = orders.filter((o) => o.parts > 1).length;

  // ---------- customers ----------
  const custMap = {};
  orders.forEach((o) => {
    const c = custMap[o.customer_id] || (custMap[o.customer_id] = { name: o.customer_name, orders: 0, spent: 0, last: null, first: o.first_order_date, zone: o.zone_name });
    c.orders += 1;
    if (o.status !== 'Cancelled') c.spent += Number(o.total_amount);
    if (!c.last || new Date(o.order_date) > new Date(c.last)) c.last = o.order_date;
  });
  const custList = Object.values(custMap);
  const newVsReturning = {
    labels,
    fresh: series(keys, orders, 'order_day', w.bucket, (rs) => new Set(rs.filter((o) => bucketKey(o.first_order_date, w.bucket) === bucketKey(o.order_day, w.bucket)).map((o) => o.customer_id)).size),
    returning: series(keys, orders, 'order_day', w.bucket, (rs) => new Set(rs.filter((o) => bucketKey(o.first_order_date, w.bucket) !== bucketKey(o.order_day, w.bucket)).map((o) => o.customer_id)).size),
  };
  let running = 0;
  const firstByBucket = {};
  Object.values(custMap).forEach((c) => { const k = bucketKey(c.first, w.bucket); firstByBucket[k] = (firstByBucket[k] || 0) + 1; });
  const growth = keys.map((k) => { running += firstByBucket[k] || 0; return running; });
  const repeat = custList.length ? (custList.filter((c) => c.orders > 1).length / custList.length) * 100 : null;
  const custSummary = {
    total: totals ? totals.customers : 0,
    active: custList.length,
    fresh: newCust(orders, w.from, w.to),
    repeatRate: repeat,
    ordersPerCustomer: custList.length ? orders.length / custList.length : null,
    top: custList.sort((a, b) => b.spent - a.spent || b.orders - a.orders).slice(0, 6),
  };

  // ---------- deliveries ----------
  const SUB = ['Placed', 'Assigned', 'Picked Up', 'Delivered', 'Cancelled'];
  const subStatus = SUB.map((s) => ({ status: s, n: parts.filter((p) => p.status === s).length }));
  const speedTrend = { labels, avg: series(keys, parts, 'order_day', w.bucket, (ps) => { const a = avgMin(ps); return a == null ? null : Math.round(a); }), late: series(keys, parts, 'order_day', w.bucket, (ps) => delivered(ps).filter((p) => p.is_late).length) };
  const riderStats = riders.map((r) => {
    const mine = parts.filter((p) => p.rider_id === r.rider_id);
    const del = delivered(mine);
    const ratings = mine.filter((p) => p.rider_rating != null).map((p) => Number(p.rider_rating));
    return {
      ...r,
      jobs: mine.length,
      delivered: del.length,
      avgRide: avg(del.filter((p) => p.ride_minutes != null && Number(p.ride_minutes) <= MAX_MIN).map((p) => Number(p.ride_minutes))),
      late: del.filter((p) => p.is_late).length,
      rating: avg(ratings),
    };
  }).sort((a, b) => b.delivered - a.delivered || (b.rating || 0) - (a.rating || 0));
  const busy = riders.filter((r) => r.active_jobs > 0).length;
  const deliverySummary = {
    total: parts.filter((p) => p.rider_id != null).length,
    delivered: delivered(parts).length,
    avg: avgMin(parts),
    avgRide: avg(delivered(parts).filter((p) => p.ride_minutes != null && Number(p.ride_minutes) <= MAX_MIN).map((p) => Number(p.ride_minutes))),
    stale: delivered(parts).filter((p) => Number(p.total_minutes) > MAX_MIN).length,
    late: delivered(parts).filter((p) => p.is_late).length,
    lateRate: lateRate(parts),
    riderCount: riders.length,
    available: riders.filter((r) => r.is_available && r.account_status === 'Active').length,
    busy,
    utilization: riders.length ? (busy / riders.length) * 100 : null,
    lateList: delivered(parts).filter((p) => p.is_late).sort((a, b) => (b.total_minutes - b.expected_delivery_time) - (a.total_minutes - a.expected_delivery_time)).slice(0, 5),
  };

  // ---------- businesses ----------
  const bizAgg = (ps) => {
    const m = {};
    ps.forEach((p) => {
      const b = m[p.business_id] || (m[p.business_id] = { id: p.business_id, name: p.business_name, type: p.business_type, zone: p.zone_name, parts: 0, cancelled: 0, sales: 0, ratings: [] });
      b.parts += 1;
      if (p.status === 'Cancelled') b.cancelled += 1; else b.sales += Number(p.total_price);
      if (p.business_rating != null) b.ratings.push(Number(p.business_rating));
    });
    return m;
  };
  const bNow = bizAgg(parts);
  const bPrev = bizAgg(prevParts);
  const businesses = Object.values(bNow).map((b) => ({
    ...b,
    rating: avg(b.ratings),
    cancelRate: b.parts ? (b.cancelled / b.parts) * 100 : 0,
    growth: w.hasPrev ? pct(b.sales, (bPrev[b.id] || {}).sales || 0) : null,
    share: 0,
  })).sort((a, b) => b.sales - a.sales);
  const bizTotal = sum(businesses, 'sales');
  businesses.forEach((b) => { b.share = bizTotal ? (b.sales / bizTotal) * 100 : 0; });
  const byType = ['Restaurant', 'Pharmacy'].map((t) => ({ type: t, sales: sum(businesses.filter((b) => b.type === t), 'sales'), parts: sum(businesses.filter((b) => b.type === t), 'parts') }));

  // ---------- products ----------
  const topProducts = products.slice().sort((a, b) => b.units - a.units || b.sales - a.sales).slice(0, 8);
  const catMap = {};
  products.forEach((p) => { const c = catMap[p.category] || (catMap[p.category] = { category: p.category, units: 0, sales: 0, products: 0 }); c.units += Number(p.units); c.sales += Number(p.sales); c.products += 1; });
  const categories = Object.values(catMap).sort((a, b) => b.sales - a.sales);
  const catTotal = sum(categories, 'sales');
  categories.forEach((c) => { c.share = catTotal ? (c.sales / catTotal) * 100 : 0; });
  const demand = { labels, units: series(keys, parts.filter((p) => p.status !== 'Cancelled'), 'order_day', w.bucket, (ps) => ps.length) };

  return {
    w, totals: totals || {}, periods: PERIODS, kpis, zone, zones,
    revenue: { trend, byStatus, heat, heatMax, peakHour, peakDay, multiShop: orders.length ? (parts1 / orders.length) * 100 : null, gross: sum(orders, 'gross_sales'), fees: sum(orders, 'delivery_fees'), discounts: sum(live(orders), 'discount_amount') },
    customers: { ...custSummary, newVsReturning, growth: { labels, values: growth } },
    deliveries: { ...deliverySummary, subStatus, speedTrend, riders: riderStats },
    businesses: { list: businesses, byType, total: bizTotal },
    products: { top: topProducts, categories, demand, units: sum(products, 'units') },
    empty: orders.length === 0,
  };
}

module.exports = { build, PERIODS };

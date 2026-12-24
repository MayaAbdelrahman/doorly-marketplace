// Shared discovery logic for the customer app.
// Everything here is computed from rows the database already returns
// (Milestone 2 objects + the read-only helpers in sql/Team_88.sql).
const db = require('./db');
const { fmt } = require('./helpers');

const minsOfDay = (v) => { const p = fmt.timeParts(v); return p ? p[0] * 60 + p[1] : null; };

// Arrival estimate if you order now + opening-hours flags.
function shopView(b, ride) {
  const expected = Number(b.expected_delivery_time || 30);
  const r = ride !== null && ride !== undefined ? ride : Math.max(8, Math.round(expected * 0.4));
  const total = Math.max(expected, Math.round(r) + 5);
  const now = new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();
  const o = minsOfDay(b.opening_hour), c = minsOfDay(b.closing_hour);
  let closesIn = null, opensIn = null, allDay = false, lateNight = false;
  if (o !== null && c !== null) {
    allDay = o === c;
    lateNight = allDay || c < o || c >= 23 * 60;
    if (!allDay) {
      if (b.is_open_now) closesIn = o < c ? c - nowM : (nowM >= o ? 1440 - nowM + c : c - nowM);
      else opensIn = nowM < o ? o - nowM : 1440 - nowM + o;
    }
  }
  return {
    ...b,
    etaMins: total,
    etaAt: new Date(now.getTime() + total * 60000),
    express: !!b.is_open_now && total <= 30,
    closesIn, opensIn, allDay, lateNight,
    closesSoon: closesIn !== null && closesIn <= 45 ? closesIn : null,
    openMin: o, closeMin: c,
  };
}

const MISSIONS = [
  { key: 'sick-day', label: 'Sick day kit', icon: 'thermometer', blurb: 'Medicine, soup and comfort', test: (p) => p.business_type === 'Pharmacy' || /soup|medic|vitamin|care|tea/i.test(p.category) },
  { key: 'late-night', label: 'Late night', icon: 'moon-star', blurb: 'Open past 11 PM', test: (p, s) => !!(s && s.lateNight && s.is_open_now) },
  { key: 'under-50', label: 'Under 50 EGP', icon: 'coins', blurb: 'Small treats, small bills', test: (p) => Number(p.final_price) <= 50 },
  { key: 'express', label: 'Express', icon: 'zap', blurb: 'At your door in 30 min', test: (p, s) => !!(s && s.express) },
  { key: 'deals', label: 'Deals', icon: 'badge-percent', blurb: 'Shops cut the price', test: (p) => Number(p.discount_amount) > 0 },
  { key: 'top-rated', label: 'Top rated', icon: 'award', blurb: 'Shops rated 4.5 or more', test: (p, s, r) => !!(r && r.ratings_count >= 3 && Number(r.avg_rating) >= 4.5) },
  { key: 'new', label: 'New in town', icon: 'sparkles', blurb: 'Shops without reviews yet', test: (p, s, r) => !r || !r.ratings_count },
];

async function ratingsMap() {
  const rows = await db.view('BusinessRatingsSummary');
  return Object.fromEntries(rows.map((r) => [r.business_id, r]));
}
// A zone average above this many minutes comes from stale data (for example an old
// order picked up weeks ago and marked delivered today), so it isn't used for estimates.
const MAX_RIDE = 90;
async function zoneRideTimes() {
  const perf = await db.view('ZoneDeliveryPerformance');
  return Object.fromEntries(perf.map((z) => {
    const v = z.avg_tracking_time === null ? null : Number(z.avg_tracking_time);
    return [z.zone_name, v !== null && v > 0 && v <= MAX_RIDE ? v : null];
  }));
}

// Shops + products of the customer's active zone, enriched for discovery.
async function zoneData(req) {
  const P = [['customer_id', 'int', req.session.user.id]];
  const [biz, prods, ratings, rides, t7, t30] = await Promise.all([
    db.tvf('h_ZoneBusinesses', P),
    db.tvf('h_ZoneProducts', P),
    ratingsMap(),
    zoneRideTimes(),
    db.tvf('h_ZoneTrending', [...P, ['days', 'int', 7]]),
    db.tvf('h_ZoneTrending', [...P, ['days', 'int', 30]]),
  ]);
  const ride = req.profile ? rides[req.profile.active_zone] : null;
  const shops = biz.map((b) => shopView(b, ride));
  const shopsById = Object.fromEntries(shops.map((s) => [s.business_id, s]));
  const useWeek = t7.length >= 3;
  const sold = Object.fromEntries((useWeek ? t7 : t30).map((t) => [t.product_id, Number(t.units_sold)]));
  const products = prods.map((p) => {
    const s = shopsById[p.business_id] || {};
    const r = ratings[p.business_id];
    return {
      ...p,
      sold: sold[p.product_id] || 0,
      savingsPct: Number(p.price) > 0 ? Math.round(Number(p.discount_amount) / Number(p.price) * 100) : 0,
      open: !!s.is_open_now, express: !!s.express, etaMins: s.etaMins, rating: r && r.ratings_count ? Number(r.avg_rating) : null,
      missions: MISSIONS.filter((m) => m.test(p, s, r)).map((m) => m.key),
    };
  });
  return { shops, shopsById, products, ratings, ride, rides, trendWindow: useWeek ? 'this week' : 'this month' };
}

function missionCounts(products) {
  return MISSIONS.map((m) => ({ ...m, count: products.filter((p) => p.missions.includes(m.key)).length }));
}

// "Right now" collection picked by the hour of day.
function rightNow(products, shopsById) {
  const h = new Date().getHours();
  const slot = h >= 5 && h < 11 ? { title: 'Breakfast, right now', re: /bakery|breakfast|coffee|egypt|sandwich/i, icon: 'sunrise' }
    : h >= 11 && h < 16 ? { title: 'Lunch, sorted', re: /egypt|grill|sandwich|soup|salad|pizza/i, icon: 'sun' }
      : h >= 16 && h < 22 ? { title: 'Dinner tonight', re: /grill|egypt|pizza|chicken|soup|sandwich/i, icon: 'sunset' }
        : { title: 'Late-night essentials', re: /.*/, icon: 'moon-star', late: true };
  let list = products.filter((p) => p.open && slot.re.test(p.category) && (!slot.late || (shopsById[p.business_id] || {}).lateNight));
  if (list.length < 3) list = products.filter((p) => p.open);
  return { ...slot, items: list.sort((a, b) => b.sold - a.sold || a.final_price - b.final_price).slice(0, 8) };
}

module.exports = { MAX_RIDE, shopView, MISSIONS, ratingsMap, zoneRideTimes, zoneData, missionCounts, rightNow };

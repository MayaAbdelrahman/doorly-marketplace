const router = require('express').Router();
const db = require('../db');
const { result, range, requireRole, wrap, fmt } = require('../helpers');

router.use(requireRole('rider'));

const myId = (req) => req.session.user.id;

async function activeDeliveries(req) {
  return db.tvf('My_Active_Deliveries', [['rider_id', 'int', myId(req)]], 'ORDER BY assigned_at');
}

// ---------- home: availability + active deliveries (3.4e, 3.4f) ----------
router.get('/', wrap(async (req, res) => {
  const today = fmt.isoDate();
  const [[profile], deliveries, [earnToday], history] = await Promise.all([
    db.tvf('h_RiderProfile', [['rider_id', 'int', myId(req)]]),
    activeDeliveries(req),
    db.tvf('My_Earnings', [['rider_id', 'int', myId(req)], ['from_date', 'date', today], ['to_date', 'date', today]]),
    db.tvf('My_Delivery_History', [['rider_id', 'int', myId(req)], ['from_date', 'date', fmt.daysAgo(60)], ['to_date', 'date', today]]),
  ]);
  // Today's progress and the streak of days in a row with at least one delivery.
  const dayKey = (d) => fmt.isoDate(new Date(d));
  const days = new Set(history.filter((h) => h.status === 'Delivered' && h.delivered_at).map((h) => dayKey(h.delivered_at)));
  let streak = 0;
  const cur = new Date(); cur.setHours(0, 0, 0, 0);
  if (!days.has(fmt.isoDate(cur))) cur.setDate(cur.getDate() - 1); // today not done yet: count up to yesterday
  while (days.has(fmt.isoDate(cur))) { streak += 1; cur.setDate(cur.getDate() - 1); }
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); const k = fmt.isoDate(d); return { label: d.toLocaleDateString('en-GB', { weekday: 'narrow' }), n: history.filter((h) => h.status === 'Delivered' && h.delivered_at && dayKey(h.delivered_at) === k).length, today: i === 6 }; });
  const goal = {
    done: Number(earnToday ? earnToday.completed_deliveries : 0),
    earned: Number(earnToday ? earnToday.total_earnings : 0),
    streak, doneToday: days.has(today), week,
  };
  // Picked-up deliveries come first: finish what's on the bike before collecting more.
  const ordered = [
    ...deliveries.filter((d) => d.status === 'Picked Up'),
    ...deliveries.filter((d) => d.status === 'Assigned'),
  ];
  res.page('rider/home', { title: 'My deliveries', profile, deliveries: ordered, goal });
}));

router.post('/availability', wrap(async (req, res) => {
  const on = req.body.is_available === '1';
  const code = await db.proc('Set_Rider_Availability', [['rider_id', 'int', myId(req)], ['is_available', 'bit', on]]);
  result(req, res, 'availability', code, { on }, '/rider');
}));

async function mine(req, id) {
  const list = await activeDeliveries(req);
  return list.find((d) => String(d.delivery_id) === String(id));
}

router.post('/deliveries/:id/pickup', wrap(async (req, res) => {
  const d = await mine(req, req.params.id);
  if (!d) return result(req, res, 'pickup', -1, {}, '/rider');
  const code = await db.proc('Mark_Picked_Up', [['delivery_id', 'int', d.delivery_id]]);
  result(req, res, 'pickup', code, { order: d.order_id, business: d.business_name }, '/rider');
}));

router.post('/deliveries/:id/deliver', wrap(async (req, res) => {
  const d = await mine(req, req.params.id);
  if (!d) return result(req, res, 'deliver', -1, {}, '/rider');
  const code = await db.proc('Mark_Delivered', [['delivery_id', 'int', d.delivery_id]]);
  result(req, res, 'deliver', code, { order: d.order_id }, '/rider');
}));

// ---------- performance (3.4g) ----------
router.get('/performance', wrap(async (req, res) => {
  const r = range(req.query, 30);
  const [[profile], [earn], [rating], history, zonePerf] = await Promise.all([
    db.tvf('h_RiderProfile', [['rider_id', 'int', myId(req)]]),
    db.tvf('My_Earnings', [['rider_id', 'int', myId(req)], ['from_date', 'date', r.from], ['to_date', 'date', r.to]]),
    db.tvf('My_Rating_Summary', [['rider_id', 'int', myId(req)]]),
    db.tvf('My_Delivery_History', [['rider_id', 'int', myId(req)], ['from_date', 'date', r.from], ['to_date', 'date', r.to]], 'ORDER BY assigned_at DESC'),
    db.view('ZoneDeliveryPerformance'),
  ]);
  const timed = history.filter((h) => h.status === 'Delivered' && h.tracking_time !== null);
  const mySpeed = timed.length ? timed.reduce((s, h) => s + h.tracking_time, 0) / timed.length : null;
  const zone = zonePerf.find((z) => profile && z.zone_name === profile.zone_name);
  const zoneSpeed = zone && zone.avg_tracking_time !== null ? Number(zone.avg_tracking_time) : null;
  const cancelled = history.filter((h) => h.status === 'Cancelled').length;
  res.page('rider/performance', { title: 'Performance', r, profile, earn, rating, history, mySpeed, zoneSpeed, cancelled, timed });
}));

module.exports = router;

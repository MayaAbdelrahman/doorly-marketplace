// Sample data for trying the website.
// On a fresh database (no users yet) this loads sql/seed_data.sql, the course's
// Milestone 2 seed data. Turn it off with SAMPLE_DATA=off in .env.
const fs = require('fs');
const path = require('path');

// One ready-made account per role from seed_data.sql: [username, password].
const SAMPLE = {
  admin: ['mona.hassan', 'Pass@001'],
  customer: ['ahmed.salem', 'Pass@017'],
  partner: ['tarek.fouad', 'Pass@004'],
  rider: ['ali.ibrahim', 'Pass@012'],
};

const sqlDir = path.join(__dirname, '..', 'sql');
const seedFile = () => 'seed_data.sql';
const isUseOnly = (b) => /^((--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*USE\s+\S+;?$/i.test(b);

async function ensureSampleData(pool) {
  if (String(process.env.SAMPLE_DATA || 'on').toLowerCase() === 'off') return;
  try {
    const r = await pool.request().query('SELECT COUNT(*) AS n FROM Users');
    if (r.recordset[0].n > 0) return;
    const file = seedFile();
    const batches = fs.readFileSync(path.join(sqlDir, file), 'utf8')
      .split(/^\s*GO\s*$/im).map((b) => b.trim()).filter((b) => b && !isUseOnly(b));
    for (const b of batches) await pool.request().batch(b);
    console.log(`[db] Fresh database: loaded the sample data from sql/${file}.`);
  } catch (e) {
    console.error('[db] Could not load the sample data:', e.message);
  }
}

module.exports = { ensureSampleData, SAMPLE, seedFile };

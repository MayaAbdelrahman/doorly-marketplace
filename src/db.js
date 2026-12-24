// Database access layer.
// Every page talks to SQL Server only through these four functions, so each
// website action maps 1:1 onto a Milestone 2 procedure, function or view.
//
//   view(name, where?)           -> SELECT * FROM dbo.<view>
//   tvf(name, params)            -> SELECT * FROM dbo.<function>(@a, @b, ...)
//   scalar(name, params)         -> SELECT dbo.<function>(@a, @b, ...)
//   proc(name, params)           -> EXEC dbo.<procedure> @a = ..., returns RETURN code
//
// params is an ordered array of [name, type, value]; type is one of
// 'int' | 'bit' | 'money' | 'str' | 'date' | 'time'. Dates and times are sent as
// text ('2026-11-25', '09:30') and SQL Server converts them, which avoids any
// time-zone shifting in the driver.

const sql = require('mssql');

const trusted = String(process.env.DB_TRUSTED || 'false').toLowerCase() === 'true';
let driver = sql;
let driverError = null;
if (trusted) {
  try {
    driver = require('mssql/msnodesqlv8');
  } catch (e) {
    // Keep the website up and explain on every page instead of crashing at start.
    driverError = e;
    driver = sql;
    console.error('\n[db] Windows login (DB_TRUSTED=true) needs the "msnodesqlv8" driver, and it could not load:', e.message);
    console.error('[db] Switch to a SQL login in .env (DB_TRUSTED=false, DB_USER, DB_PASSWORD).\n');
  }
}

// DB_SERVER=auto (the default) tries the usual local instances in order,
// including Visual Studio's LocalDB.
const AUTO_SERVERS = ['localhost\\SQLEXPRESS', 'localhost', '(localdb)\\MSSQLLocalDB'];
const serverSetting = (process.env.DB_SERVER || 'auto').trim();
const isAuto = serverSetting.toLowerCase() === 'auto';
let server = isAuto ? AUTO_SERVERS[0] : serverSetting;
let database = process.env.DB_NAME || 'LocalDeliveryMarketplace_Team_88';
const ODBC_DRIVERS = process.env.DB_ODBC_DRIVER
  ? [process.env.DB_ODBC_DRIVER]
  : ['ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server', 'SQL Server'];

// LocalDB (installed with Visual Studio) is reached through a named pipe that
// every ODBC driver understands, including the "SQL Server" driver built into Windows.
function localDbPipe() {
  if (process.platform !== 'win32') return null;
  const { execSync } = require('child_process');
  try {
    execSync('sqllocaldb start MSSQLLocalDB', { stdio: 'ignore', timeout: 20000 });
    const out = execSync('sqllocaldb info MSSQLLocalDB', { encoding: 'utf8', timeout: 10000 });
    const m = out.match(/np:\\\\\.\\pipe\\[^\s]+/i);
    return m ? m[0] : null;
  } catch (e) {
    return null;
  }
}

function serverCandidates() {
  if (!isAuto) return [serverSetting];
  const list = AUTO_SERVERS.slice();
  const pipe = localDbPipe();
  if (pipe) list.push(pipe);
  return list;
}

function tediousConfig(db) {
  // "localhost\\SQLEXPRESS" -> server + instanceName
  const [host, instanceName] = server.split('\\');
  const cfg = {
    server: host,
    database: db,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectionTimeout: 8000,
    requestTimeout: 120000,
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    options: {
      encrypt: String(process.env.DB_ENCRYPT || 'false') === 'true',
      trustServerCertificate: true,
      useUTC: false,
      enableArithAbort: true,
    },
  };
  if (instanceName) cfg.options.instanceName = instanceName;
  if (process.env.DB_PORT) cfg.port = Number(process.env.DB_PORT);
  return cfg;
}

function odbcConfig(odbcDriver, srv, db) {
  return {
    connectionString:
      `Driver={${odbcDriver}};Server=${srv};Database=${db};` +
      `Trusted_Connection=yes;TrustServerCertificate=yes;`,
    connectionTimeout: 8000,
    requestTimeout: 120000,
    options: { useUTC: false },
  };
}

let poolPromise = null;
let odbcDriverInUse = null;

// Open a pool on database `db` using the server/driver found earlier.
async function openPool(db) {
  const pool = new driver.ConnectionPool(trusted ? odbcConfig(odbcDriverInUse, server, db) : tediousConfig(db));
  await pool.connect();
  return pool;
}

// Find a SQL Server that answers, by connecting to "master" (it always exists).
async function findServer() {
  if (!trusted) {
    if (isAuto) server = 'localhost';
    return openPool('master');
  }
  const tried = [];
  let lastErr;
  for (const srv of serverCandidates()) {
    for (const d of ODBC_DRIVERS) {
      try {
        const pool = new driver.ConnectionPool(odbcConfig(d, srv, 'master'));
        await pool.connect();
        server = srv; odbcDriverInUse = d;
        console.log(`[db] Found SQL Server at ${srv} (Windows login, ${d}).`);
        return pool;
      } catch (e) { lastErr = e; }
    }
    tried.push(srv);
  }
  console.error(`[db] Could not find SQL Server on this computer (tried: ${tried.join(', ')}).`);
  console.error('[db] If SQL Server is installed under another name, set DB_SERVER in .env to that name.');
  throw lastErr;
}

// Split a .sql file the way SSMS does: on lines that only say GO.
function batchesOf(file) {
  const fs = require('fs');
  const path = require('path');
  const full = path.join(__dirname, '..', 'sql', file);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8').split(/^\s*GO\s*$/im).map((b) => b.trim()).filter(Boolean);
}
const isUseOnly = (b) => /^((--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*USE\s+\S+;?$/i.test(b);
const isCreateDb = (b) => /^((--[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*(CREATE|DROP)\s+DATABASE\b/i.test(b);

async function runFile(pool, file) {
  const batches = batchesOf(file);
  if (!batches) throw new Error(`sql/${file} is missing from the project folder.`);
  for (const b of batches) {
    if (isUseOnly(b) || isCreateDb(b)) continue;
    try {
      await pool.request().batch(b);
    } catch (e) {
      const where = (b.split('\n').find((l) => /\b(CREATE|ALTER|EXEC|INSERT|DECLARE)\b/i.test(l)) || b.split('\n')[0]).trim().slice(0, 90);
      e.message = `sql/${file} failed at "${where}": ${e.message}`;
      throw e;
    }
  }
}

// First run on this computer: create the database from the given script, then
// add the team helpers. Turn off with AUTO_SETUP=off in .env.
const qn = (n) => `[${n.replace(/]/g, ']]')}]`;

// A database left half-built by an interrupted first run: rebuild it, but only
// if nobody has an account in it yet.
async function repairHalfBuilt(master) {
  const r = await master.request().input('n', driver.VarChar(128), database).query('SELECT DB_ID(@n) AS id');
  if (!r.recordset[0].id) return;
  const o = await master.request().query(
    `SELECT OBJECT_ID('${database}.dbo.Users') AS users, OBJECT_ID('${database}.dbo.h_IsBusinessOpen') AS fn,` +
    ` OBJECT_ID('${database}.dbo.h_OrderSubOrders') AS last_obj`);
  const x = o.recordset[0];
  if (x.users && x.fn && x.last_obj) {
    // Complete. If it still holds Doorly's old made-up sample data (sara.customer)
    // and the course seed_data.sql is now available, rebuild it with that instead.
    const mine = (await master.request().query(`SELECT COUNT(*) AS n FROM ${qn(database)}.dbo.Users WHERE username IN ('sara.customer', 'karim.partner', 'omar.rider')`)).recordset[0].n;
    if (!mine || require('./seed').seedFile() !== 'seed_data.sql') return;
    if (String(process.env.AUTO_SETUP || 'on').toLowerCase() === 'off') return;
    console.log(`[db] "${database}" has Doorly's old sample data. Rebuilding it with sql/seed_data.sql...`);
    await master.request().batch(`ALTER DATABASE ${qn(database)} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${qn(database)};`);
    return;
  }
  let people = 0;
  if (x.users) people = (await master.request().query(`SELECT COUNT(*) AS n FROM ${qn(database)}.dbo.Users`)).recordset[0].n;
  if (people > 0 && /_Doorly$/.test(database)) {
    throw new Error(`The database "${database}" is incomplete but has accounts, so it wasn't touched. Delete it and start again.`);
  }
  if (people > 0) {
    // Most likely an older copy from Milestone 2 with its own data: leave it alone
    // and build Doorly's own copy next to it.
    const old = database;
    database = `${old}_Doorly`;
    console.log(`[db] "${old}" on this computer is an older version with its own accounts, so it was left untouched.`);
    console.log(`[db] Doorly will use its own copy, "${database}", instead.`);
    return repairHalfBuilt(master);
  }
  if (String(process.env.AUTO_SETUP || 'on').toLowerCase() === 'off') return;
  console.log(`[db] Found a half-finished "${database}" from an earlier attempt (no accounts in it). Rebuilding it...`);
  await master.request().batch(`ALTER DATABASE ${qn(database)} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${qn(database)};`);
}

async function ensureDatabase(master) {
  await repairHalfBuilt(master);
  const r = await master.request().input('n', driver.VarChar(128), database).query('SELECT DB_ID(@n) AS id');
  if (r.recordset[0].id) return false;
  if (String(process.env.AUTO_SETUP || 'on').toLowerCase() === 'off') {
    throw new Error(`Cannot open database "${database}": it doesn't exist yet (AUTO_SETUP is off).`);
  }
  if (!batchesOf('Team_88_Database.sql')) {
    throw new Error(`Cannot open database "${database}": it doesn't exist, and sql/Team_88_Database.sql isn't in the project folder to create it.`);
  }
  console.log(`[db] The database "${database}" doesn't exist yet. Creating it now (this takes a few seconds)...`);
  await master.request().batch(`CREATE DATABASE ${qn(database)}`);
  return true;
}

async function ensureHelpers(pool, created) {
  if (created) {
    await runFile(pool, 'Team_88_Database.sql');
    console.log('[db] Created the tables, procedures, functions and views from our database (Team_88_Database.sql).');
  }
  const h = await pool.request().query("SELECT OBJECT_ID('dbo.h_OrderItems') AS id");
  if (!h.recordset[0].id && String(process.env.AUTO_SETUP || 'on').toLowerCase() !== 'off') {
    const teamFile = require('fs').readdirSync(require('path').join(__dirname, '..', 'sql')).find((f) => /^Team_\d+\.sql$/i.test(f));
    if (teamFile) {
      await runFile(pool, teamFile);
      console.log(`[db] Added the team helpers (${teamFile}).`);
    }
  }
}

function getPool() {
  if (!poolPromise) {
    poolPromise = (async () => {
      if (driverError) throw driverError;
      const master = await findServer();
      let created = false;
      try { created = await ensureDatabase(master); } finally { await master.close().catch(() => {}); }
      const pool = await openPool(database);
      await ensureHelpers(pool, created);
      await require('./seed').ensureSampleData(pool);
      console.log(`[db] Connected to ${server}/${database}. Ready.`);
      try {
        const u = await pool.request().query(`SELECT TOP 8 u.username,
          CASE WHEN EXISTS (SELECT 1 FROM Admin a WHERE a.admin_id = u.user_id) THEN 'admin'
               WHEN EXISTS (SELECT 1 FROM Customer c WHERE c.customer_id = u.user_id) THEN 'customer'
               WHEN EXISTS (SELECT 1 FROM Partner p WHERE p.partner_id = u.user_id) THEN 'partner'
               WHEN EXISTS (SELECT 1 FROM Rider r WHERE r.rider_id = u.user_id) THEN 'rider' ELSE '?' END AS role
          FROM Users u ORDER BY u.user_id`);
        const list = u.recordset.map((r) => `${r.username} (${r.role})`).join(', ');
        console.log(`[db] Accounts you can log in with: ${list || 'none yet'}`);
      } catch (e) { /* not important */ }
      return pool;
    })().catch((e) => {
      poolPromise = null;
      throw e;
    });
  }
  return poolPromise;
}

function sqlType(t) {
  switch (t) {
    case 'int': return driver.Int;
    case 'bit': return driver.Bit;
    case 'money': return driver.Decimal(10, 2);
    case 'date':
    case 'time':
    case 'str':
    default: return driver.VarChar(driver.MAX);
  }
}

function clean(type, value) {
  if (value === undefined || value === '') return null;
  if (value === null) return null;
  if (type === 'int') return Number.isFinite(Number(value)) ? parseInt(value, 10) : null;
  if (type === 'money') return Number.isFinite(Number(value)) ? Number(value) : null;
  if (type === 'bit') return value === true || value === 1 || value === '1' || value === 'true' || value === 'on';
  return String(value);
}

async function request(params = []) {
  const pool = await getPool();
  const req = pool.request();
  for (const [name, type, value] of params) req.input(name, sqlType(type), clean(type, value));
  return req;
}

function argList(params) {
  return params.map(([n]) => '@' + n).join(', ');
}

const ident = /^[A-Za-z_][A-Za-z0-9_]*$/;
function safe(name) {
  if (!ident.test(name)) throw new Error('Bad object name ' + name);
  return name;
}

async function view(name, where = '', params = []) {
  const req = await request(params);
  const r = await req.query(`SELECT * FROM dbo.${safe(name)} ${where}`);
  return r.recordset;
}

async function tvf(name, params = [], tail = '') {
  const req = await request(params);
  const r = await req.query(`SELECT * FROM dbo.${safe(name)}(${argList(params)}) ${tail}`);
  return r.recordset;
}

async function scalar(name, params = []) {
  const req = await request(params);
  const r = await req.query(`SELECT dbo.${safe(name)}(${argList(params)}) AS v`);
  return r.recordset[0] ? r.recordset[0].v : null;
}

async function proc(name, params = []) {
  const req = await request(params);
  const r = await req.execute(`dbo.${safe(name)}`);
  return typeof r.returnValue === 'number' ? r.returnValue : 0;
}

module.exports = { view, tvf, scalar, proc, getPool };

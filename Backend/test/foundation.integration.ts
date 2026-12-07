import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { createService } from '../src/server.js';
import { listDevices } from '../src/modules/devices.js';
import { startPostgres } from './disposable-postgres.js';

const devicesPath = '/api/v1/devices';
const mint = () => randomBytes(32).toString('base64url');
const identities = [
  { id: 'operator', roles: ['IT Operator'] },
  { id: 'lead', roles: ['IT Lead'] },
  { id: 'admin', roles: ['System Admin'] },
  { id: 'mixed', roles: ['IT Operator', 'Auditor'] },
  { id: 'auditor', roles: ['Auditor'] },
  { id: 'no-role', roles: [] },
  { id: 'expired', roles: ['IT Operator'] },
  { id: 'revoked', roles: ['IT Operator'] },
  { id: 'inactive', roles: ['IT Operator'] },
  { id: 'foreign', roles: ['IT Operator'] },
];
const tokens = new Map(identities.map(({ id }) => [id, mint()]));
let database: Awaited<ReturnType<typeof startPostgres>> | undefined;
let reader: pg.Pool | undefined;
let service: ReturnType<typeof createService> | undefined;
let stopped = false;
let origin: string;

before(async () => {
  const db = database = await startPostgres();
  for (const file of ['001_foundation.sql', '002_readonly_access.sql']) {
    await db.owner.query(await readFile(new URL(`../../migrations/${file}`, import.meta.url), 'utf8'));
  }
  // Identifiers and password here are a fixed literal or generated lowercase hex.
  try {
    await db.owner.query(`
      REVOKE ALL ON DATABASE "${db.database}" FROM PUBLIC;
      CREATE ROLE fixture_reader LOGIN PASSWORD '${db.readerPassword}';
      GRANT CONNECT ON DATABASE "${db.database}" TO fixture_reader;
      GRANT platform_backend_read TO fixture_reader;
    `);
  } catch {
    throw new Error('Could not provision the disposable runtime reader');
  }
  await db.owner.query(`
    INSERT INTO organizations VALUES ('a'), ('b');
    INSERT INTO devices (id, organization_id, pc_name, ip, last_seen_at)
      SELECT 'a-' || lpad(i::text, 2, '0'), 'a', 'Shared PC ' || i,
             CASE WHEN i = 26 THEN '2001:db8::1a'::inet ELSE ('192.0.2.' || i)::inet END,
             CASE WHEN i = 1 THEN now() + interval '1 hour'
                  WHEN i = 2 THEN now() - interval '1 hour' END
      FROM generate_series(1,26) AS i ORDER BY i DESC;
    INSERT INTO devices (id, organization_id, pc_name, ip, last_seen_at)
      VALUES ('a-00', 'b', 'Shared PC Foreign', '198.51.100.1', now());
    INSERT INTO metric_samples (device_id, sample_id, sampled_at, cpu_pct, ram_pct, app_health)
      VALUES ('a-01', 'z', '2026-01-02Z', 0, NULL, 'unknown'),
             ('a-01', 'a', '2026-01-02Z', 89, 90, 'unknown'),
             ('a-01', 'zz', '2026-01-01Z', 91, 92, 'unknown'),
             ('a-02', 'a', '2026-01-01Z', NULL, 0, 'unknown'),
             ('a-00', 'a', '2026-01-02Z', 99, 99, 'unknown');
  `);
  for (const { id, roles } of identities) {
    await db.owner.query('INSERT INTO users VALUES ($1,$2,$1,$1,$3)',
      [id, id === 'foreign' ? 'b' : 'a', id !== 'inactive']);
    for (const role of roles) {
      await db.owner.query('INSERT INTO user_roles VALUES ($1,$2)', [id, role]);
    }
    const digest = createHash('sha256').update(tokens.get(id)!).digest('hex');
    await db.owner.query(`INSERT INTO user_sessions VALUES ($1,$2,
      now() + CASE WHEN $2 = 'expired' THEN interval '-1 hour' ELSE interval '1 hour' END,
      CASE WHEN $2 = 'revoked' THEN now() END)`, [digest, id]);
  }
  reader = new pg.Pool({ connectionString: db.readerUrl });
  reader.on('error', () => {});
  const { rows: [role] } = await reader.query(`
    SELECT current_user AS name, rolsuper, rolcreaterole, rolcreatedb, rolbypassrls
    FROM pg_roles WHERE rolname = current_user`);
  assert.deepEqual(role, {
    name: 'fixture_reader', rolsuper: false, rolcreaterole: false, rolcreatedb: false, rolbypassrls: false,
  });
  service = createService({ databaseUrl: db.readerUrl, host: '127.0.0.1', port: 0, staleSeconds: 90 });
  const address = await service.start();
  assert.equal(address.address, '127.0.0.1');
  origin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  try {
    await Promise.all([service?.close(), reader?.end(), database?.owner.end()]);
  } finally {
    if (!stopped) database?.stop();
  }
});

async function request(path: string, authorization?: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (authorization) headers.set('Authorization', authorization);
  const response = await fetch(origin + path, { ...init, headers, signal: AbortSignal.timeout(10000) });
  const body = await response.text();
  if (authorization && authorization.length >= 39) {
    assert.equal(body.includes(authorization.slice(7)), false);
  }
  for (const token of tokens.values()) {
    assert.equal(body.includes(token), false);
    assert.equal(body.includes(createHash('sha256').update(token).digest('hex')), false);
  }
  assert.equal(body.includes(database!.readerPassword), false);
  return { status: response.status, headers: response.headers, body: JSON.parse(body) };
}

const bearer = (id: string) => `Bearer ${tokens.get(id)}`;
const list = (query = '', id = 'operator', init?: RequestInit) =>
  request(devicesPath + query, bearer(id), init);

test('migration enforces references, session digests, roles, metric bounds and sample IDs', async () => {
  const invalid = [
    [`INSERT INTO devices VALUES ('bad','missing',NULL,'bad','192.0.2.1',NULL)`, '23503'],
    [`INSERT INTO user_sessions VALUES ('raw','operator',now(),NULL)`, '23514'],
    [`INSERT INTO user_roles VALUES ('operator','unknown')`, '23514'],
    [`INSERT INTO metric_samples VALUES ('a-01','bad',now(),now(),101,NULL,NULL,'unknown')`, '23514'],
    [`INSERT INTO metric_samples VALUES ('a-01','z',now(),now(),0,NULL,NULL,'unknown')`, '23505'],
  ];
  for (const [sql, code] of invalid) await assert.rejects(database!.owner.query(sql), { code });
});

test('runtime reader cannot mutate, create objects or read unrelated columns', async () => {
  for (const sql of [
    "INSERT INTO devices (id) VALUES ('blocked')",
    'UPDATE devices SET pc_name = pc_name',
    'DELETE FROM devices',
    'TRUNCATE devices CASCADE',
    'DELETE FROM user_sessions',
    'CREATE TABLE public.blocked (id int)',
    'CREATE TEMP TABLE blocked (id int)',
    'SELECT display_name FROM users',
    'SELECT disk_pct FROM metric_samples',
    'SELECT id FROM organizations',
  ]) {
    await assert.rejects(reader!.query(sql), { code: '42501' });
  }
});

test('health returns 200 with the actual reader connection', async () => {
  const result = await request('/health');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { status: 'ok' });
});

for (const [label, authorization] of [
  ['anonymous', undefined], ['malformed', 'Bearer short'], ['unknown', `Bearer ${mint()}`],
  ['expired', bearer('expired')], ['revoked', bearer('revoked')], ['inactive', bearer('inactive')],
  ['agent credential', `Bearer agent_${mint()}`],
] as const) {
  test(`${label} receives 401 and a Bearer challenge`, async () => {
    const result = await request(devicesPath, authorization);
    assert.equal(result.status, 401);
    assert.equal(result.headers.get('www-authenticate'), 'Bearer');
    assert.equal(result.body.code, 'UNAUTHENTICATED');
  });
}

for (const id of ['auditor', 'no-role']) {
  test(`${id} receives 403`, async () => {
    assert.equal((await list('', id)).status, 403);
  });
}

for (const id of ['operator', 'lead', 'admin', 'mixed']) {
  test(`${id} receives 200`, async () => {
    assert.equal((await list('', id)).status, 200);
  });
}

test('organization isolation survives query/header overrides, search and paging', async () => {
  const override = await list('?organizationId=b&q=shared', 'operator', {
    headers: { 'X-Organization-Id': 'b' },
  });
  assert.equal(override.status, 200);
  assert.equal(override.body.items.length, 25);
  assert.ok(override.body.items.every((item: { deviceId: string }) => item.deviceId !== 'a-00'));
  assert.deepEqual((await list('?q=foreign')).body, { items: [], hasMore: false });
  assert.deepEqual((await list('?q=198.51.100.1')).body, { items: [], hasMore: false });
  const foreign = await list('', 'foreign');
  assert.equal(foreign.status, 200);
  assert.deepEqual(foreign.body.items.map((item: { deviceId: string }) => item.deviceId), ['a-00']);
  assert.equal(foreign.body.hasMore, false);
  assert.deepEqual((await list('?page=2', 'foreign')).body, { items: [], hasMore: false });
});

test('fixed page size, stable order, exactly 25 hits and a 26th hit', async () => {
  const first = await list();
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.items.map((item: { deviceId: string }) => item.deviceId),
    Array.from({ length: 25 }, (_, index) => `a-${String(index + 1).padStart(2, '0')}`));
  assert.equal(first.body.hasMore, true);
  const second = await list('?page=2');
  assert.deepEqual(second.body.items.map((item: { deviceId: string }) => item.deviceId), ['a-26']);
  assert.equal(second.body.hasMore, false);
  for (const page of [3, 100000]) {
    assert.deepEqual((await list(`?page=${page}`)).body, { items: [], hasMore: false });
  }
  const offline = await list('?online=false');
  assert.equal(offline.body.items.length, 25);
  assert.equal(offline.body.hasMore, false);
});

test('name filter ignores case, IP filter matches, and stale or missing heartbeats are offline', async () => {
  const name = await list('?q=sHaReD+pC+26');
  assert.equal(name.body.items[0].deviceId, 'a-26');
  const ip = await list('?q=192.0.2.2&online=false');
  assert.equal(ip.body.items[0].deviceId, 'a-02');
  const ipv6 = await list('?q=DB8%3A%3A1A');
  assert.deepEqual(ipv6.body.items.map((item: { deviceId: string }) => item.deviceId), ['a-26']);
  const online = await list('?online=true');
  assert.deepEqual(online.body.items.map((item: { deviceId: string }) => item.deviceId), ['a-01']);
  assert.equal((await list('?q=Shared+PC+3')).body.items[0].online, false);
  assert.deepEqual((await list('?q=missing')).body, { items: [], hasMore: false });
  assert.deepEqual((await list('?q=')).body, (await list()).body);
});

test('strict query encoding rejects invalid filters and duplicate recognized keys', async () => {
  for (const query of [
    'page=', 'page=0', 'page=01', 'page=1.0', 'page=%2B1', 'page=-1', 'page=100001',
    'page=1e2', 'page=0x10', 'page=%201', 'page=1&page=2', 'page=1%0A', 'online=yes',
    'online=', 'online=true&online=false', 'q=a&q=b', `q=${'x'.repeat(201)}`,
  ]) {
    const result = await list(`?${query}`);
    assert.equal(result.status, 400, query);
    assert.equal(result.body.code, 'INVALID_INPUT');
  }
});

test('latest sample ties resolve by sample ID, preserving zero and null separately', async () => {
  const { body } = await list();
  assert.deepEqual(body.items[0], {
    deviceId: 'a-01', pcName: 'Shared PC 1', ip: '192.0.2.1', online: true,
    cpuPct: 0, ramPct: null, sampledAt: '2026-01-02T00:00:00.000Z',
    incidentId: null, allowedActions: [],
  });
  assert.equal(body.items[1].cpuPct, null);
  assert.equal(body.items[1].ramPct, 0);
  assert.equal(body.items[2].cpuPct, null);
  assert.equal(body.items[2].ramPct, null);
  assert.equal(body.items[2].sampledAt, null);
});

test('90-second boundary is inclusive, one microsecond older is offline', async () => {
  const connection = await reader!.connect();
  try {
    await connection.query('BEGIN');
    const { rows: [{ anchor }] } = await connection.query('SELECT now()::text AS anchor');
    await database!.owner.query(`
      UPDATE devices SET last_seen_at = $1::timestamptz - interval '90 seconds'
        - CASE WHEN id = 'a-25' THEN interval '1 microsecond' ELSE interval '0' END
      WHERE id IN ('a-24','a-25')`, [anchor]);
    const principal = { organizationId: 'a', userId: 'operator', roles: ['IT Operator'] };
    const result = await listDevices(connection, principal, { page: 1, q: '', online: null }, 90);
    assert.equal(result.items.find(item => item.deviceId === 'a-24')?.online, true);
    assert.equal(result.items.find(item => item.deviceId === 'a-25')?.online, false);
  } finally {
    try {
      await connection.query('ROLLBACK');
    } finally {
      connection.release();
    }
  }
});

test('unsupported methods and routes return 404 without mutation', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    assert.equal((await list('', 'admin', { method })).status, 404);
  }
  for (const path of ['/api/v1/sessions', '/api/v1/agents/telemetry', '/api/v1/requests/a/decision']) {
    assert.equal((await request(path, bearer('admin'), { method: 'POST' })).status, 404);
  }
  assert.equal((await request('/health', undefined, { method: 'POST' })).status, 404);
  assert.equal((await request('/api/v1/health')).status, 404);
  assert.equal((await request('/api/v1/devices/a-01', bearer('admin'))).status, 404);
  const { rows: [{ count }] } = await database!.owner.query('SELECT count(*)::int AS count FROM devices');
  assert.equal(count, 27);
});

test('stopping the verified database produces sanitized 503 responses without logging credentials', async t => {
  const log = t.mock.method(console, 'log', () => {});
  const warn = t.mock.method(console, 'warn', () => {});
  const error = t.mock.method(console, 'error', () => {});
  database!.stop();
  stopped = true;
  for (const result of [await request('/health'), await list()]) {
    assert.equal(result.status, 503);
    assert.deepEqual(Object.keys(result.body).sort(), ['code', 'message', 'traceId']);
    assert.equal(result.body.code, 'UNAVAILABLE');
    assert.equal(result.body.message, 'Database unavailable');
    assert.match(result.body.traceId, /^[0-9a-f-]{36}$/);
  }
  for (const method of [log, warn, error]) assert.equal(method.mock.callCount(), 0);
});

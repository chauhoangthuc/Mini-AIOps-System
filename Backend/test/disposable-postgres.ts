import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import pg from 'pg';

const image = 'docker.io/library/postgres:17.12@sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9';
const dataPath = '/var/lib/postgresql/data';
const localDocker = process.platform === 'win32'
  ? 'npipe:////./pipe/dockerDesktopLinuxEngine'
  : 'unix:///var/run/docker.sock';

function docker(args: string[], env = {}) {
  try {
    return execFileSync('docker', [`--host=${localDocker}`, ...args], {
      encoding: 'utf8',
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30000,
    }).trim();
  } catch {
    throw new Error(`Disposable PostgreSQL Docker step failed: ${args[0]}`);
  }
}

export async function startPostgres() {
  assert.equal(process.env.PLATFORM_TEST_DOCKER === '1', true,
    'Set PLATFORM_TEST_DOCKER=1 to authorize a disposable local Docker database');
  const id = randomBytes(12).toString('hex');
  const database = `platform_test_${id}`;
  const ownerPassword = randomBytes(32).toString('hex');
  const readerPassword = randomBytes(32).toString('hex');
  const name = `platform-test-${id}`;

  docker(['image', 'inspect', image]);
  docker(['network', 'create', name]);
  let container: string | undefined;
  const stop = () => {
    try {
      if (container) docker(['stop', '--time', '5', container]);
    } finally {
      docker(['network', 'rm', name]);
    }
  };
  let owner: pg.Pool | undefined;
  try {
    const containerId = container = docker([
      'run', '--rm', '-d', '--pull=never', '--name', name,
      '--network', name, '--tmpfs', dataPath, '-p', '127.0.0.1::5432',
      '-e', 'POSTGRES_PASSWORD', '-e', `POSTGRES_DB=${database}`, image,
    ], { POSTGRES_PASSWORD: ownerPassword });
    // Inspect before sending any database queries and pin the connection to this port.
    const inspect = (field: string) =>
      JSON.parse(docker(['inspect', '--format', `{{json .${field}}}`, containerId]));
    assert.equal(inspect('Config.Image'), image);
    assert.equal(inspect('HostConfig.AutoRemove'), true);
    assert.equal(inspect('HostConfig.Privileged'), false);
    assert.deepEqual(inspect('HostConfig.Binds') ?? [], []);
    assert.ok(inspect('HostConfig.Tmpfs')[dataPath] !== undefined);
    assert.ok(inspect('Mounts').every((mount: { Type: string }) => mount.Type === 'tmpfs'));
    assert.deepEqual(Object.keys(inspect('NetworkSettings.Networks')), [name]);
    const ports = inspect('NetworkSettings.Ports');
    assert.deepEqual(Object.keys(ports), ['5432/tcp']);
    const [binding] = ports['5432/tcp'];
    assert.equal(ports['5432/tcp'].length, 1);
    assert.equal(binding.HostIp, '127.0.0.1');
    assert.match(binding.HostPort, /^[0-9]+$/);
    const url = (user: string, password: string) =>
      `postgres://${user}:${password}@127.0.0.1:${binding.HostPort}/${database}`;
    owner = new pg.Pool({
      connectionString: url('postgres', ownerPassword),
      connectionTimeoutMillis: 1000,
      query_timeout: 5000,
    });
    owner.on('error', () => {});
    for (let attempt = 0; ; attempt++) {
      try {
        const { rows: [identity] } = await owner.query(
          'SELECT current_database() AS db, current_user AS role, version() AS version');
        assert.equal(identity.db, database);
        assert.equal(identity.role, 'postgres');
        assert.match(identity.version, /^PostgreSQL 17\.12\b/);
        console.log('Verified PostgreSQL 17.12, pinned image, loopback-only port and tmpfs storage');
        break;
      } catch (error) {
        if (error instanceof assert.AssertionError) throw error;
        if (attempt === 39) throw new Error('Disposable PostgreSQL did not become ready');
        await setTimeout(250);
      }
    }
    return { owner, stop, database, readerPassword, readerUrl: url('fixture_reader', readerPassword) };
  } catch (error) {
    try {
      await owner?.end();
    } finally {
      stop();
    }
    throw error;
  }
}

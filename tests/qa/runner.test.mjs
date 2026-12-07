import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { disposition, fixturesResolve, parseGuards } from './run-acceptance.mjs';

const guardRows = Array.from({ length: 8 }, (_, i) => ({ id: 'QA-0' + (30 + i), status: 'PASS' }));
const child = (rows, status) => ({ stdout: JSON.stringify(rows), status });
const staticCase = { id: 'QA-030', layer: 'static', baseline_status: 'PASS' };

test('only a complete, consistent guard process can produce passes', () => {
  assert.equal(disposition(staticCase, 'static', parseGuards(child(guardRows, 0))).status, 'PASS');
  for (const result of [child(guardRows.slice(1), 0), child(guardRows, 1), child(guardRows, null),
    { stdout: 'synthetic credential marker', status: 1 }]) {
    const actual = disposition(staticCase, 'static', parseGuards(result));
    assert.equal(actual.status, 'FAIL');
    assert.doesNotMatch(actual.observed, /credential marker/);
  }
});

test('guard assertion failures stay per case', () => {
  const failed = [{ ...guardRows[0], status: 'FAIL' }, ...guardRows.slice(1)];
  const checks = parseGuards(child(failed, 1));
  assert.equal(disposition(staticCase, 'static', checks).status, 'FAIL');
  assert.equal(disposition({ ...staticCase, id: 'QA-031' }, 'static', checks).status, 'PASS');
});

test('out-of-layer historical passes and pending execution remain NOT_RUN', () => {
  for (const baseline_status of ['PASS', 'NOT_RUN']) {
    const ci = { id: 'QA-027', layer: 'CI-build', baseline_status };
    assert.equal(disposition(ci, 'static', new Map([['QA-027', true]])).status, 'NOT_RUN');
  }
  assert.deepEqual(disposition({
    id: 'QA-038', layer: 'DB-integration', baseline_status: 'BLOCKED',
    baseline_observation: 'Disposable DB missing.'
  }, 'static', new Map()), { status: 'BLOCKED', observed: 'Disposable DB missing.' });
});

test('static selection includes fixture integrity without exercising product fixtures', () => {
  const fixture = { id: 'QA-037', layer: 'fixture', baseline_status: 'PASS' };
  assert.equal(disposition(fixture, 'static', new Map([['QA-037', true]])).status, 'PASS');
  assert.equal(disposition(fixture, 'fixture', new Map()).status, 'FAIL');
  assert.equal(disposition(staticCase, 'fixture', new Map()).status, 'NOT_RUN');
});

test('fixture references must resolve and contain populated input and expected objects', () => {
  const tests = [{ id: 'QA-002' }];
  const fixture = { testId: 'QA-002', input: { actor: 'synthetic' }, expected: { allowed: false } };
  assert.equal(fixturesResolve([fixture, fixture], tests), true);
  for (const fixtures of [[], null, [null], [{ ...fixture, testId: 'QA-999' }],
    [{ ...fixture, input: [] }], [{ ...fixture, expected: {} }]]) {
    assert.equal(fixturesResolve(fixtures, tests), false);
  }
});

test('unsupported execution layer and missing output exit nonzero', () => {
  for (const args of [['--layer', 'DB-integration', '--output', 'unused.json'], ['--layer', 'static']]) {
    const child = spawnSync(process.execPath, ['tests/qa/run-acceptance.mjs', ...args], { encoding: 'utf8' });
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
  }
});

test('a clean CRLF checkout preserves historical evidence and runs both layers', t => {
  const temp = mkdtempSync(join(tmpdir(), 'qa-checkout-'));
  t.after(() => rmSync(temp, { recursive: true, force: true, maxRetries: 3 }));
  const repo = join(temp, 'repo');
  execFileSync('git', ['clone', '--quiet', '--shared', '--no-checkout', '.', repo]);
  execFileSync('git', ['config', 'core.autocrlf', 'true'], { cwd: repo });
  execFileSync('git', ['checkout', '--quiet', '--detach', 'HEAD'], { cwd: repo });
  assert.match(readFileSync(join(repo, 'tests/qa/evidence-dispatch-01.json'), 'utf8'), /\r\n/);
  for (const [layer, passed, unselected] of [['static', 8, 6], ['fixture', 1, 13]]) {
    const output = join(temp, layer + '.json');
    execFileSync(process.execPath, ['tests/qa/run-acceptance.mjs', '--layer', layer, '--output', output],
      { cwd: repo });
    assert.deepEqual(JSON.parse(readFileSync(output, 'utf8')).totals,
      { PASS: passed, FAIL: 0, BLOCKED: 38, NOT_RUN: unselected });
  }
});

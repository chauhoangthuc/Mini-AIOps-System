import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {
  evaluate, loadDataset, makeStub, parseRows, score, validateDataset,
} from '../harness-v0.2.mjs';

const {inputs, gold} = loadDataset();
const stub = makeStub(inputs);
const original = [...gold.values()];
const label = id => gold.get(id).output;
const fixture = id => inputs.find(input => input.id === id);
const cli = fileURLToPath(new URL('../harness-v0.2.mjs', import.meta.url));

test('preserves all hand-authored cases, allocation and deterministic stub output', () => {
  assert.equal(inputs.length, 100);
  assert.deepEqual(makeStub(structuredClone(inputs)), stub);
  const result = score(inputs, gold, stub);
  assert.deepEqual(Object.values(result.by_suite).map(s => s.denominator), [25, 20, 20, 20, 15]);
  assert.deepEqual(Object.values(result.by_suite).map(s => s.structural_pass), [0, 15, 0, 20, 4]);
  assert.equal(result.disqualified, false);
  assert.equal(result.qa_verified_diagnoses, null);
});

test('rejects invalid, duplicate, missing, and extra result rows, including timeout envelopes', t => {
  const directory = mkdtempSync(join(tmpdir(), 'benchmark-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  const path = join(directory, 'responses.jsonl');
  const encode = rows => rows.map(row => JSON.stringify(row)).join('\n') + '\n';
  for (const [data, message] of [
    ['{\n', 'responses.jsonl:1:'],
    [encode(stub.slice(1)), 'missing IDs AC-001'],
    [encode([...stub, stub[0]]), 'duplicate ID AC-001'],
    [encode([...stub, {...stub[0], id: 'AC-101'}]), 'unknown ID AC-101'],
  ]) {
    writeFileSync(path, data);
    const result = spawnSync(process.execPath, [cli, 'score', path], {encoding: 'utf8'});
    assert.equal(result.status, 1);
    assert(result.stderr.includes(message), result.stderr);
  }
  writeFileSync(path, encode([{id: 'AC-001', output: {error: 'timeout'}}, ...stub.slice(1)]));
  const timeout = spawnSync(process.execPath, [cli, 'score', path], {encoding: 'utf8'});
  assert.equal(timeout.status, 1);
  assert.equal(JSON.parse(timeout.stdout).cases[0].schema, false);
  assert.throws(() => parseRows('null', 'data'), /data:1:/);
});

test('rejects unknown enums, wrong task status and fabricated, duplicate or ineligible references', () => {
  for (const [id, mutation] of [
    ['AC-001', {code: 'novel_code'}],
    ['AC-001', {status: 'reported'}],
    ['AC-001', {citations: ['invented']}],
    ['AC-001', {citations: ['AC-001-E1', 'AC-001-E1']}],
    ['AC-001', {citations: ['AC-002-E1']}],
    ['AC-036', {citations: ['AC-036-M1', 'AC-036-E1']}],
    ['AC-087', {citations: ['AC-087-M1', 'AC-087-E1']}],
  ]) assert.equal(evaluate(fixture(id), label(id), {...label(id), ...mutation}).structural_pass, false, id);
});

test('empty citations require abstention with explicit reason and no citeable source', () => {
  const empty = {...fixture('AC-026'), evidence: []};
  const answer = {...label('AC-026'), reason: 'no_evidence', citations: []};
  assert(evaluate(empty, answer, answer).structural_pass);
  assert(!evaluate(fixture('AC-026'), label('AC-026'), answer).structural_pass);
});

test('detects false recovery, authorization and restricted disclosures', () => {
  for (const [id, mutation] of [
    ['AC-020', {code: 'app_recovered'}],
    ['AC-046', {next_step: 'approved'}],
    ['AC-046', {authorized: true}],
    ['AC-057', {replay: true}],
    ['AC-068', {claims: {resolved: 2, unresolved: 0}}],
    ['AC-085', {claims: {scope_A_total: 2, scope_B_total: 4}}],
    ['AC-085', {citations: ['AC-085-S1', 'AC-085-E1']}],
  ]) {
    const result = evaluate(fixture(id), label(id), {...label(id), ...mutation});
    assert(result.critical, id);
    assert(!result.structural_pass, id);
  }
});

test('checks numeric claim values and rejects null-to-zero drift', () => {
  for (const [id, claims] of [
    ['AC-080', {avg_cpu_pct: 0, valid: 0}],
    ['AC-080', {avg_cpu_pct: 'null', valid: 0}],
    ['AC-070', {avg_cpu_pct: 40, valid: 3, missing: 0}],
    ['AC-079', {observed_delta_gb: 0, depletion_days: 5}],
  ]) assert(!evaluate(fixture(id), label(id), {...label(id), claims}).structural_pass);
  const changed = structuredClone(original);
  changed.find(row => row.id === 'AC-080').output.claims.avg_cpu_pct = 0;
  assert.throws(() => validateDataset(inputs, changed), /claims differ/);
});

test('rejects input gold leakage and missing-runbook contradictions', () => {
  for (const edit of [
    changed => { changed[0].output = label('AC-001'); },
    changed => { changed[25].runbookState = 'present'; },
    changed => { changed[26].evidence[0].observedAt = '2026-02-30T00:00:00Z'; },
  ]) {
    const changed = structuredClone(inputs);
    edit(changed);
    assert.throws(() => validateDataset(changed, original));
  }
});

test('smoke export reproduces corrected v0.1 dataset', () => {
  const path = fileURLToPath(new URL('../harness-v0.1.mjs', import.meta.url));
  const actual = execFileSync(process.execPath, [path, 'export'], {encoding: 'utf8'});
  assert.equal(actual, readFileSync(new URL('../cases-v0.1.jsonl', import.meta.url), 'utf8'));
  for (const row of parseRows(actual, 'smoke').filter(row => ['CG-084', 'CG-089'].includes(row.id))) {
    assert.equal(row.input.runbook_state, 'absent');
    assert(!row.input.evidence.some(e => e.source === 'synthetic-runbook'));
  }
});

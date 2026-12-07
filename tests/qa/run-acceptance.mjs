import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const qa = 'tests/qa/';
const matrixPath = qa + 'acceptance-matrix.v0.2.json';
const fixturePath = qa + 'fixtures.v0.1.json';
const schemaPath = qa + 'result.schema.v0.2.json';
const guardPath = qa + 'source-guards.mjs';
const apiPath = 'ChatOps/Services/GuardianApi.cs';
const dtoPath = 'ChatOps/Model/Contracts.cs';
const archiveSha = 'bb905a85a89907d3f8ede052de742c0f649065ca';
const statuses = ['PASS', 'FAIL', 'BLOCKED', 'NOT_RUN'];
const layers = ['source', 'static', 'fixture', 'unit', 'CI-build', 'DB-integration',
  'Windows-runtime', 'live-pilot', 'model-evaluation'];
const numbered = (prefix, count, width = 2) =>
  Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(width, '0'));
const staticIds = numbered('QA-', 36, 3).slice(29);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const requireCheck = (ok, label) => {
  if (!ok) throw new Error(label);
};

function validateMatrix(matrix, archived, evidence) {
  const { tests, historical } = matrix;
  requireCheck(matrix.version === '0.2.0' && isDeepStrictEqual(
    tests.map(test => test.id), numbered('QA-', 52, 3)), 'matrix version or case IDs');
  const requirements = numbered('Q', 22);
  const products = numbered('A', 22);
  for (const test of tests) {
    requireCheck(test.requirements.length && test.requirements.every(q => requirements.includes(q)) &&
      new Set(test.requirements).size === test.requirements.length &&
      test.product_ids.every(a => products.includes(a)) &&
      new Set(test.product_ids).size === test.product_ids.length &&
      (test.id === 'QA-037' || test.product_ids.length) &&
      layers.includes(test.layer) && statuses.includes(test.baseline_status) &&
      [test.scenario, test.expected, test.baseline_observation, test.owner].every(
        value => typeof value === 'string' && value.trim()), 'matrix case metadata');
  }
  requireCheck(requirements.every(q => tests.some(test => test.requirements.includes(q))) &&
    products.every(a => tests.some(test => test.product_ids.includes(a))), 'traceability coverage');
  requireCheck(historical.archive_sha === archiveSha &&
    historical.matrix_path === qa + 'acceptance-matrix.v0.1.json' &&
    historical.evidence_path === qa + 'evidence-dispatch-01.json', 'historical archive references');
  requireCheck(archived.tests.length === 37 && archived.tests.every((test, index) =>
    test.id === tests[index].id &&
    isDeepStrictEqual(test.requirements, tests[index].requirements) &&
    test.status.toUpperCase().replace(' ', '_') === tests[index].baseline_status),
  'historical case mapping');
  requireCheck(isDeepStrictEqual(
    statuses.map(status => tests.filter(test => test.baseline_status === status).length),
    [9, 0, 38, 5]), 'historical status totals');
  requireCheck(evidence.baseline === archived.baseline && evidence.build.head === archived.ciHead &&
    evidence.build.status === 'PASS' &&
    isDeepStrictEqual(evidence.results.map(result => result.id), [...staticIds, 'QA-037']) &&
    evidence.results.every(result => result.status === 'PASS') &&
    isDeepStrictEqual(tests.filter(test => test.layer === 'static').map(test => test.id), staticIds) &&
    isDeepStrictEqual(tests.filter(test => test.layer === 'fixture').map(test => test.id), ['QA-037']),
  'historical evidence mapping or execution layers');
}

export function fixturesResolve(fixtures, tests) {
  const ids = new Set(tests.map(test => test.id));
  const populatedRecord = value => value !== null && typeof value === 'object' &&
    !Array.isArray(value) && Object.keys(value).length > 0;
  return Array.isArray(fixtures) && fixtures.length > 0 && fixtures.every(fixture =>
    fixture && ids.has(fixture.testId) && populatedRecord(fixture.input) &&
    populatedRecord(fixture.expected));
}

export function parseGuards(child) {
  try {
    const results = JSON.parse(child.stdout);
    requireCheck(isDeepStrictEqual(results.map(result => result.id), [...staticIds, 'QA-037']) &&
      results.every(result => ['PASS', 'FAIL'].includes(result.status)) &&
      child.status === Number(results.some(result => result.status === 'FAIL')), 'guard output');
    return new Map(results.map(result => [result.id, result.status === 'PASS']));
  } catch {
    return new Map();
  }
}

export function disposition(test, selectedLayer, checks) {
  if (test.layer === selectedLayer || (selectedLayer === 'static' && test.layer === 'fixture')) {
    const passed = checks.get(test.id);
    return {
      status: passed === true ? 'PASS' : 'FAIL',
      observed: passed === undefined ? 'Selected check produced no valid result.' :
        passed ? 'Offline assertion matched the expected condition.' :
          'Offline assertion did not match the expected condition.'
    };
  }
  return test.baseline_status === 'BLOCKED'
    ? { status: 'BLOCKED', observed: test.baseline_observation }
    : { status: 'NOT_RUN', observed: 'Outside the selected offline layer.' };
}

function run(layer) {
  const started = new Date().toISOString();
  const testedSha = git('rev-parse', 'HEAD').trim();
  const inputs = [matrixPath, fixturePath, schemaPath, guardPath, apiPath, dtoPath,
    qa + 'run-acceptance.mjs', qa + 'acceptance-matrix.v0.1.json', qa + 'evidence-dispatch-01.json'];
  git('ls-files', '--error-unmatch', '--', ...inputs);
  git('diff', '--quiet', testedSha, '--', ...inputs);
  const matrix = json(matrixPath);
  const { matrix_path: matrixArchive, evidence_path: evidenceArchive } = matrix.historical;
  requireCheck(matrixArchive === qa + 'acceptance-matrix.v0.1.json' &&
    evidenceArchive === qa + 'evidence-dispatch-01.json', 'archive path');
  const archived = path => {
    // The clean-input checks guard the working tree. Compare committed blobs
    // here so checkout line endings cannot change the archive identity.
    requireCheck(git('rev-parse', testedSha + ':' + path) ===
      git('rev-parse', archiveSha + ':' + path), 'archive content changed');
    const historical = git('show', archiveSha + ':' + path);
    return JSON.parse(historical);
  };
  const oldMatrix = archived(matrixArchive);
  const oldEvidence = archived(evidenceArchive);
  validateMatrix(matrix, oldMatrix, oldEvidence);

  const checks = layer === 'static'
    ? parseGuards(spawnSync(process.execPath, [guardPath], { encoding: 'utf8' }))
    : new Map();
  const fixtureValid = fixturesResolve(json(fixturePath), matrix.tests);
  checks.set('QA-037', fixtureValid && (layer === 'fixture' || checks.get('QA-037') === true));
  requireCheck(git('rev-parse', 'HEAD').trim() === testedSha, 'HEAD changed during run');
  git('diff', '--quiet', testedSha, '--', ...inputs);

  const finished = new Date().toISOString();
  const results = matrix.tests.map((test, index) => {
    const result = disposition(test, layer, checks);
    const executed = result.status === 'PASS' || result.status === 'FAIL';
    return {
      test_id: test.id,
      requirements: test.requirements,
      product_ids: test.product_ids,
      layer: test.layer,
      tested_sha: executed ? testedSha : null,
      dependency_shas: [],
      environment: { platform: process.platform, architecture: process.arch },
      runtime_versions: { node: process.version },
      started_at: executed ? started : null,
      finished_at: executed ? finished : null,
      command: executed ? (layer === 'static' ? ['node', guardPath] :
        ['node', qa + 'run-acceptance.mjs', '--layer', 'fixture', '--output', '<local-evidence-file>']) : null,
      expected: test.expected,
      ...result,
      evidence_uri: '#/results/' + index,
      source_refs: executed ? (test.layer === 'fixture' ? [matrixPath, fixturePath] :
        [guardPath, Number(test.id.slice(3)) < 35 ? apiPath : dtoPath]) : [],
      reviewer: null,
      authorization_ref: null
    };
  });
  const totals = Object.fromEntries(statuses.map(status =>
    [status, results.filter(result => result.status === status).length]));
  return { schema_version: '0.2.0', matrix_version: matrix.version, layer, run_sha: testedSha,
    historical: matrix.historical, totals, results };
}

function main() {
  try {
    const { values } = parseArgs({ options: { layer: { type: 'string' }, output: { type: 'string' } } });
    requireCheck(['static', 'fixture'].includes(values.layer) && values.output,
      'usage: node tests/qa/run-acceptance.mjs --layer static|fixture --output <local-evidence-file>');
    const report = run(values.layer);
    writeFileSync(values.output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify({ sha: report.run_sha, layer: report.layer, ...report.totals }));
    return Number(report.totals.FAIL > 0);
  } catch {
    console.error('Acceptance run could not complete. Check arguments, exact committed inputs, matrix/archive references, and that the output path is writable and unused.');
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}

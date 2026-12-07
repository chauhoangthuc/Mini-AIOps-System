const assert = require('node:assert/strict');
const { test } = require('node:test');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const SwaggerParser = require('@apidevtools/swagger-parser');

const api = require('./openapi.json');
const fixtures = require('./fixtures.json');
const cases = require('./schema-cases.json');

test('only the public health probe declares a root server', () => {
  assert.deepEqual(api.servers.map(server => server.url), ['/api/v1']);
  const probe = api.paths['/health'].get;
  assert.deepEqual(probe.servers.map(server => server.url), ['/api/v1', '/']);
  assert.deepEqual(probe.security, []);
  for (const [path, operations] of Object.entries(api.paths)) {
    if (path === '/health') continue;
    assert.equal(operations.servers, undefined, path);
    for (const operation of Object.values(operations)) assert.equal(operation.servers, undefined, path);
  }
});

test('fixture/schema traceability and validation', async t => {
  const operations = new Map(Object.entries(api.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, operation]) =>
      [operation.operationId, { path, method, operation }])));
  const resolved = await SwaggerParser.dereference(structuredClone(api));
  const ajv = new Ajv({ allErrors: true, strict: true });
  addFormats(ajv, { mode: 'full' });
  // OAS password is a rendering hint with no string-format constraints.
  ajv.addFormat('password', true);

  const { metadata, errors, ...payloads } = fixtures;
  for (const [status, payload] of Object.entries(errors)) payloads[`errors.${status}`] = payload;
  assert.equal(Object.keys(payloads).length, 24);
  assert.deepEqual(Object.keys(cases.baseline).sort(), Object.keys(payloads).sort());

  for (const [group, entries] of Object.entries(cases)) {
    for (const [id, entry] of Object.entries(entries)) {
      await t.test(`${group} ${id}`, () => {
        const { path, method, operation } = operations.get(entry.operationId);
        const message = op => entry.status ? op.responses[entry.status] : op.requestBody;
        assert.equal(message(operation).content['application/json'].schema.$ref,
          `#/components/schemas/${entry.schema}`);
        const schema = message(resolved.paths[path][method]).content['application/json'].schema;
        const validate = ajv.compile(schema);
        const payload = group === 'baseline' ? payloads[id] : entry.payload;
        const valid = validate(payload);
        if (group === 'negative') {
          assert.equal(valid, false, 'Invalid payload unexpectedly passed');
          assert.ok(validate.errors.some(({ instancePath, keyword }) =>
            instancePath === entry.error.instancePath && keyword === entry.error.keyword),
          JSON.stringify(validate.errors));
        } else {
          assert.equal(valid, true, JSON.stringify(validate.errors));
        }
      });
    }
  }
});

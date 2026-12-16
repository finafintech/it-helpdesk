import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

function page(api) {
  const source = readFileSync(new URL('../pages/admin/projects.vue', import.meta.url), 'utf8')
    .match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1];
  const { code: outputText } = transformSync(`${source}\nexports.page = { openNew, save, toggleProject, state, formError, modalOpen };`, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022',
  });
  const context = {
    exports: {}, require: createRequire(import.meta.url),
    definePageMeta() {}, onMounted() {},
    ref: value => ({ value }), reactive: value => value,
    useApi: () => api, useToast: () => ({ add() {} }),
    apiErrorMessage: error => error.message,
  };
  runInNewContext(outputText, context);
  return context.exports.page;
}

test('new project submits its name and refreshes the admin list', async () => {
  const calls = [];
  const view = page(async (...args) => { calls.push(args); return []; });
  view.openNew();
  view.state.name = 'Customer Portal';
  await view.save();
  assert.equal(calls[0][0], '/projects');
  assert.equal(calls[0][1].method, 'POST');
  assert.equal(calls[0][1].body.name, 'Customer Portal');
  assert.equal(calls[1][1].query.includeInactive, 'true');
  assert.equal(view.modalOpen.value, false);
});

test('failed project creation keeps the form and name for correction', async () => {
  const view = page(async () => { throw new Error('That project already exists'); });
  view.openNew();
  view.state.name = 'Digital';
  await view.save();
  assert.equal(view.modalOpen.value, true);
  assert.equal(view.state.name, 'Digital');
  assert.equal(view.formError.value, 'That project already exists');
});

test('projects can be deactivated and reactivated without deleting records', async () => {
  const calls = [];
  const view = page(async (...args) => { calls.push(args); return []; });
  for (const isActive of [true, false]) {
    await view.toggleProject({ key: 'customer-portal', isActive });
    const call = calls.at(-2);
    assert.equal(call[0], '/projects/customer-portal');
    assert.equal(call[1].method, 'PATCH');
    assert.equal(call[1].body.isActive, !isActive);
  }
});

test('environment creation still uses its project endpoint', async () => {
  const calls = [];
  const view = page(async (...args) => { calls.push(args); return []; });
  view.openNew('customer-portal');
  view.state.name = 'Staging';
  await view.save();
  assert.equal(calls[0][0], '/projects/customer-portal/environments');
  assert.equal(calls[0][1].method, 'POST');
});

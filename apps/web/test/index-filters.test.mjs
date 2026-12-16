import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { ref, reactive, computed, watch } from 'vue';
import { transformSync } from 'esbuild';

function page(api) {
  const source = readFileSync(new URL('../pages/index.vue', import.meta.url), 'utf8').match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1];
  const { code: outputText } = transformSync(`${source}\nexports.page = { load, filters, projectItems, categoryItems, environmentItems, loadError };`, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022',
  });
  const context = {
    exports: {}, require: createRequire(import.meta.url), ref, reactive, computed, watch,
    onMounted() {}, useApi: () => api, useAuth: () => ({ user: ref({ role: 'admin' }) }),
    useToast: () => ({ add() {} }), apiErrorMessage: error => error.message,
    STATUS_ORDER: [], STATUS_META: {},
    PRIORITY_META: Object.fromEntries(['low', 'medium', 'high', 'critical'].map(key => [key, { label: key }])),
    activeProjectOptions: projects => projects.filter(p => p.isActive).map(p => ({ label: p.name, value: p.key })),
  };
  runInNewContext(outputText, context);
  return context.exports.page;
}

const project = (key, environment) => ({ key, name: key, isActive: true, environments: [{ key: environment, name: environment, isActive: true }] });

test('index loads every returned project and scopes dependent filters to the selection', async () => {
  const projects = [project('portal', 'staging'), project('payments', 'sandbox')];
  const categories = [{ id: 1, name: 'Portal access', project: 'portal' }, { id: 2, name: 'Payment errors', project: 'payments' }];
  const queries = [];
  const view = page(async (path, options) => {
    if (path === '/projects') return structuredClone(projects);
    if (path === '/categories') return structuredClone(categories);
    queries.push(options.query);
    return { data: [], total: 0 };
  });
  await view.load();
  assert.equal(view.projectItems.value.length, 3);
  view.filters.project = 'portal';
  assert.equal(view.environmentItems.value[1].value, 'staging');
  assert.equal(view.environmentItems.value.length, 2);
  assert.equal(view.categoryItems.value[1].value, '1');
  assert.equal(view.categoryItems.value.length, 2);
  view.filters.environment = 'staging';
  view.filters.categoryId = '1';
  view.filters.project = 'payments';
  assert.equal(view.filters.environment, 'all');
  assert.equal(view.filters.categoryId, 'all');
  assert.equal(view.environmentItems.value[1].value, 'sandbox');
  assert.equal(view.categoryItems.value[1].value, '2');
  await view.load();
  assert.equal(queries.at(-1).project, 'payments');
  assert.equal(queries.at(-1).categoryId, undefined);
  projects.push(project('new-project', 'testing'));
  categories.push({ id: 3, name: 'New category', project: 'new-project' });
  await view.load();
  assert.equal(view.projectItems.value.length, 4);
  view.filters.project = 'new-project';
  assert.equal(view.categoryItems.value[1].value, '3');
  view.filters.project = 'all';
  assert.equal(view.categoryItems.value.length, 4);
});

test('metadata failures are visible instead of silently showing incomplete filters', async () => {
  const view = page(async () => { throw new Error('Could not load project data'); });
  await view.load();
  assert.equal(view.loadError.value, 'Could not load project data');
});

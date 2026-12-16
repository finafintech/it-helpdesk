import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

test('navigation selects only the matching issue workflow', () => {
  const source = readFileSync(new URL('../components/AppNav.vue', import.meta.url), 'utf8')
    .match(/<script setup lang="ts">([\s\S]*?)<\/script>/)[1];
  const { code: outputText } = transformSync(`${source}\nexports.isActive = isActive;`, {
    loader: 'ts',
    format: 'cjs',
    target: 'es2022',
  });
  const route = { path: '/issues/new' };
  const context = {
    exports: {}, defineProps: () => ({ role: 'admin' }), defineEmits() {},
    useRoute: () => route, computed: fn => ({ get value() { return fn(); } }),
  };
  runInNewContext(outputText, context);
  const active = context.exports.isActive;
  assert.equal(active('/'), false);
  assert.equal(active('/issues/new'), true);
  route.path = '/issues/123';
  assert.equal(active('/'), true);
  assert.equal(active('/issues/new'), false);
  route.path = '/admin/projects';
  assert.equal(active('/admin/projects'), true);
  assert.equal(active('/'), false);
});

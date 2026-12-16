import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { transformSync } from 'esbuild';

const source = readFileSync(new URL('../utils/projects.ts', import.meta.url), 'utf8');
const { code: outputText } = transformSync(source, { loader: 'ts', format: 'cjs', target: 'es2022' });
const context = { exports: {}, module: { exports: {} } };
runInNewContext(outputText, context);
const { activeProjectOptions, projectLabel } = context.module.exports;

test('project selectors use database names and exclude inactive projects', () => {
  const projects = [
    { key: 'customer-portal', name: 'Customer Portal', isActive: true },
    { key: 'legacy', name: 'Legacy system', isActive: false },
  ];
  assert.equal(JSON.stringify(activeProjectOptions(projects)), JSON.stringify([{ label: 'Customer Portal', value: 'customer-portal' }]));
  assert.equal(projectLabel(projects, 'legacy'), 'Legacy system');
  assert.equal(projectLabel(projects, 'unknown'), 'unknown');
  assert.equal(activeProjectOptions([]).length, 0);
});

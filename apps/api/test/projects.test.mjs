import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CategoriesService } from '../dist/categories/categories.service.js';
import { IssuesService } from '../dist/issues/issues.service.js';
import { ShareService } from '../dist/share/share.service.js';
import { JiraService } from '../dist/jira/jira.service.js';

test('category creation validates a dynamic project with a bound SQL parameter', async () => {
  const calls = [];
  const service = new CategoriesService({ query: async (sql, params) => {
    calls.push({ sql, params });
    return { rows: [{ id: 1, project: 'customer-portal' }] };
  } });
  const category = await service.create({ name: 'Support', project: 'customer-portal' });
  assert.equal(category.project, 'customer-portal');
  assert.match(calls[0].sql, /key = \$1 AND is_active = true/);
  assert.deepEqual(calls[0].params, ['customer-portal']);
});

test('inactive projects cannot receive categories', async () => {
  const service = new CategoriesService({ query: async () => ({ rows: [] }) });
  await assert.rejects(service.create({ name: 'Support', project: 'inactive-project' }), /invalid or inactive/);
});

test('issue and intake environment checks also require an active parent project', async () => {
  for (const Service of [IssuesService, ShareService]) {
    const service = new Service({ query: async (sql, params) => {
      assert.match(sql, /JOIN projects p/);
      assert.match(sql, /p.is_active = true/);
      assert.deepEqual(params, ['staging', 'customer-portal']);
      return { rows: [] };
    } });
    await assert.rejects(service.assertActiveEnvironment('staging', 'customer-portal'), /invalid|inactive/i);
  }
});

test('Jira lists and availability include new active projects', async () => {
  const service = new JiraService({ query: async sql => {
    if (sql.includes('FROM projects')) {
      assert.match(sql, /is_active = true/);
      return { rows: [{ key: 'customer-portal' }] };
    }
    return { rows: [] };
  } });
  assert.equal((await service.list())[0].project, 'customer-portal');
  assert.deepEqual(await service.availability(), [{ project: 'customer-portal', available: false, projectKey: null }]);
});

test('public intake accepts a dynamic project but cannot change its assigned project', async () => {
  const service = new ShareService({ query: async () => { throw new Error('validated dynamic project'); } });
  service.resolve = async () => ({ status: 'draft', project: 'customer-portal' });
  const body = { subject: 'Need help', description: 'Please investigate this issue', categoryId: 1, priority: 'medium', environment: 'staging', project: 'customer-portal' };
  await assert.rejects(service.submitIntake('token', body), /validated dynamic project/);
  await assert.rejects(service.submitIntake('token', { ...body, project: 'other-project' }), /must match/);
});

test('issue listings return the database project name even for inactive projects', async () => {
  let name = 'Customer Portal';
  const service = new IssuesService({ query: async sql => {
    if (sql.includes('count(*)')) return { rows: [{ total: 1 }] };
    assert.match(sql, /JOIN projects p ON p.key = i.project/);
    assert.match(sql, /p.name AS project_name/);
    assert.doesNotMatch(sql, /p.is_active = true/);
    return { rows: [{ id: 1, project: 'customer-portal', project_name: name }] };
  } });
  const user = { id: 1, role: 'admin' };
  assert.equal((await service.list(user, {})).data[0].projectName, 'Customer Portal');
  name = 'Renamed Portal';
  assert.equal((await service.list(user, {})).data[0].projectName, 'Renamed Portal');
});

import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IssuesService } from '../dist/issues/issues.service.js';

test('issue summary counts every filtered issue and reuses the list filters', async () => {
  const calls = [];
  const service = new IssuesService(
    {
      query: async (sql, params) => {
        calls.push({ sql, params });
        if (!sql.includes('GROUP BY')) return { rows: [{ total: 4 }] };
        if (sql.includes('GROUP BY i.status')) return { rows: [{ key: 'submitted', label: 'submitted', count: 4 }] };
        if (sql.includes('GROUP BY i.priority')) return { rows: [{ key: 'high', label: 'high', count: 4 }] };
        if (sql.includes('GROUP BY i.project')) return { rows: [{ key: 'portal', label: 'Portal', count: 4 }] };
        return { rows: [{ key: '1', label: 'Access', count: 4 }] };
      },
    },
    {},
  );

  const summary = await service.summary({ id: 7, role: 'requester' }, { project: 'portal' });

  assert.equal(summary.total, 4);
  assert.equal(summary.byStatus[0].count, 4);
  assert.equal(summary.byProject[0].label, 'Portal');
  assert.equal(summary.byCategory[0].label, 'Access');
  assert.ok(calls.every((call) => call.sql.includes('i.requester_id = $1')));
  assert.ok(calls.every((call) => call.sql.includes("i.status <> 'draft'")));
  assert.ok(calls.every((call) => call.sql.includes('i.project = $2')));
  assert.deepEqual(calls[0].params, [7, 'portal']);
});

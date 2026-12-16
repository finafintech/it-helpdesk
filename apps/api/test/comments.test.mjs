import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IssuesService } from '../dist/issues/issues.service.js';

const actor = { id: 2, name: 'Morgan Agent', email: 'agent@example.com', role: 'pjowner' };

test('an agent note is stored with the signed-in user name', async () => {
  const calls = [];
  const service = new IssuesService({
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.includes('SELECT id, requester_id, status')) {
        return { rows: [{ id: 4, requester_id: 7, status: 'in_progress' }] };
      }
      return {
        rows: [{ id: 12, authorName: actor.name, body: 'Replaced the network cable.', createdAt: '2026-12-14T08:00:00Z' }],
      };
    },
  });

  const comment = await service.addComment(4, actor, { body: '  Replaced the network cable.  ' });

  assert.equal(comment.authorName, actor.name);
  assert.equal(comment.body, 'Replaced the network cable.');
  const insert = calls.find((call) => call.sql.includes('INSERT INTO issue_comments'));
  assert.deepEqual(insert.params, [4, actor.name, 'Replaced the network cable.']);
});

test('draft tickets reject agent notes before submission', async () => {
  const service = new IssuesService({
    query: async () => ({ rows: [{ id: 4, requester_id: 7, status: 'draft' }] }),
  });

  await assert.rejects(
    service.addComment(4, actor, { body: 'Trying too early' }),
    (error) => error.getStatus?.() === 400,
  );
});

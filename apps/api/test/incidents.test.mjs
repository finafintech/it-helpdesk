import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IncidentsService } from '../dist/incidents/incidents.service.js';

const body = {
  project: 'digital',
  title: 'Payment gateway outage',
  startedAt: '2026-12-09T08:00:00.000Z',
  endedAt: '2026-12-09T09:30:00.000Z',
  systemEffect: 'full_outage',
  customerEffect: 'critical',
  reportStatus: 'closed',
  incidentTypes: ['system', 'security'],
  impactLevel: 'highest',
  reputationImpacts: ['customer'],
  hasCost: true,
  costAmount: 1250.5,
  notes: 'Checkout failed for all customers.',
  preventionNotes: 'Add a second payment route.',
  relatedTeams: ['finance', 'it'],
  impactAssessment: {
    customer: { impact: 'Checkout failed for customers.', scope: '25 customers' },
    finance: { impact: 'Settlement mismatch.', scope: '4,000,000 LAK' },
  },
};

const user = { id: 2, role: 'pjowner' };
const mail = { incidentCreated: async () => {} };

// zod issues live in the HTTP response message, not Error.message.
function rejectsWith(text) {
  return (error) => JSON.stringify(error.getResponse()).includes(text);
}

test('incident creation stores impact, times and the loss amount', async () => {
  const calls = [];
  const service = new IncidentsService({
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.includes('FROM projects')) return { rows: [{ exists: 1 }] };
      if (sql.includes('INSERT INTO incidents')) return { rows: [{ id: 7 }] };
      return {
        rows: [{
          id: 7, reference: 'OPS-2026-007', project: 'digital', project_name: 'Digital', title: body.title,
          started_at: body.startedAt, ended_at: body.endedAt,
          system_effect: body.systemEffect, customer_effect: body.customerEffect,
          has_cost: body.hasCost, cost_amount: String(body.costAmount), notes: body.notes,
          prevention_notes: body.preventionNotes,
          impact_assessment: body.impactAssessment,
          related_teams: body.relatedTeams,
          created_by_name: 'Morgan Agent', created_at: body.startedAt, updated_at: body.startedAt,
        }],
      };
    },
  }, mail);

  const incident = await service.create(user, body);
  assert.equal(incident.reference, 'OPS-2026-007');
  assert.deepEqual(incident.relatedTeams, ['finance', 'it']);
  assert.equal(incident.preventionNotes, 'Add a second payment route.');
  assert.equal(incident.impactAssessment.customer.scope, '25 customers');
  assert.equal(incident.costAmount, 1250.5);
  const insert = calls.find((call) => call.sql.includes('INSERT INTO incidents'));
  assert.deepEqual(insert.params.slice(0, 2), ['digital', body.title]);
  assert.equal(insert.params[7], 1250.5);
  assert.deepEqual(insert.params[9], ['finance', 'it']);
  assert.equal(insert.params[10], 'Add a second payment route.');
  assert.deepEqual(JSON.parse(insert.params[11]), {
    customer: { impact: 'Checkout failed for customers.', scope: '25 customers' },
    finance: { impact: 'Settlement mismatch.', scope: '4,000,000 LAK' },
  });
  assert.equal(insert.params[12], 'closed');
  assert.deepEqual(insert.params[13], ['system', 'security']);
  assert.equal(insert.params[14], 'highest');
  assert.deepEqual(insert.params[15], ['customer']);
});

test('incident without a loss clears the amount', async () => {
  const calls = [];
  const service = new IncidentsService({
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.includes('FROM projects')) return { rows: [{ exists: 1 }] };
      if (sql.includes('INSERT INTO incidents')) return { rows: [{ id: 8 }] };
      return { rows: [{ id: 8, project: 'digital', project_name: 'Digital', title: body.title, started_at: body.startedAt, ended_at: null, system_effect: 'none', customer_effect: 'none', has_cost: false, cost_amount: null, notes: null, created_by_name: null, created_at: body.startedAt, updated_at: body.startedAt }] };
    },
  }, mail);

  await service.create(user, { ...body, hasCost: false, costAmount: 999, endedAt: null });
  const insert = calls.find((call) => call.sql.includes('INSERT INTO incidents'));
  assert.equal(insert.params[7], null);
});

test('incident rejects an end time before the start time', async () => {
  const service = new IncidentsService({ query: async () => { throw new Error('database should not be called'); } });
  await assert.rejects(
    service.create(user, { ...body, endedAt: '2026-12-09T07:00:00.000Z' }),
    rejectsWith('End time must be after start time'),
  );
});

test('incident rejects a loss without an amount', async () => {
  const service = new IncidentsService({ query: async () => { throw new Error('database should not be called'); } });
  await assert.rejects(service.create(user, { ...body, costAmount: undefined }), rejectsWith('Enter the loss amount'));
});

test('incident list filters on the selected project with a bound parameter', async () => {
  const calls = [];
  const service = new IncidentsService({
    query: async (sql, params) => {
      calls.push({ sql, params });
      return { rows: [] };
    },
  });

  await service.list({ project: 'cbs' });
  assert.match(calls[0].sql, /WHERE i\.project = \$1/);
  assert.deepEqual(calls[0].params, ['cbs']);
});

const incidentRow = {
  id: 7,
  reference: 'OPS-2026-007',
  project: 'digital',
  project_name: 'Digital',
  title: 'Payment gateway outage',
  started_at: '2026-12-09T08:00:00.000Z',
  ended_at: null,
  system_effect: 'none',
  customer_effect: 'none',
  report_status: 'draft',
  incident_types: [],
  impact_level: 'low',
  reputation_impacts: [],
  has_cost: false,
  cost_amount: null,
  notes: null,
  prevention_notes: null,
  impact_assessment: {},
  related_teams: [],
  created_by_name: null,
  created_at: '2026-12-09T08:00:00.000Z',
  updated_at: '2026-12-09T08:00:00.000Z',
};

test('incident share link is created and resolves to the incident', async () => {
  const calls = [];
  const service = new IncidentsService({
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.includes('FROM incident_share_links')) return { rows: [] };
      if (sql.includes('INSERT INTO incident_share_links')) return { rows: [{ expires_at: '2027-01-08T00:00:00.000Z' }] };
      return { rows: [incidentRow] };
    },
  });

  const link = await service.createShareLink(7, { id: 1, role: 'admin' });
  assert.match(link.path, /^\/share\/incident\/[A-Za-z0-9_-]+$/);
  const insert = calls.find((call) => call.sql.includes('INSERT INTO incident_share_links'));
  assert.equal(insert.params[0], 7);
  assert.equal(insert.params[3], 1);
});

test('shared incident link rejects an expired token', async () => {
  const service = new IncidentsService({
    query: async (sql) => {
      if (sql.includes('FROM incident_share_links')) return { rows: [] };
      return { rows: [incidentRow] };
    },
  });

  await assert.rejects(service.getSharedIncident('expired'), (error) => error.getStatus?.() === 410);
});


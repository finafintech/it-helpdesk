import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShareService } from '../dist/share/share.service.js';

const gone = error => error.getStatus?.() === 410 && /shared links have expired/.test(error.message);
const intake = { subject: 'Need help', description: 'Please investigate this issue', categoryId: 1, priority: 'medium', environment: 'staging', project: 'portal' };

for (const status of ['resolved', 'closed']) {
  for (const vendor_enabled of [false, true]) {
    test(`${status} ticket rejects all ${vendor_enabled ? 'vendor' : 'requester'} link access`, async () => {
      const service = new ShareService({ query: async () => ({ rows: [{ issue_id: 1, status, vendor_enabled }] }) });
      for (const action of [
        () => service.getTicket('token'),
        () => service.submitIntake('token', intake),
        () => service.addVendorNote('token', { authorName: 'Vendor', body: 'An update' }),
        () => service.updateVendorStatus('token', { status: 'in_progress' }),
        () => service.addIntakeAttachments('token', []),
        () => service.getTicketAttachment('token', 1),
      ]) await assert.rejects(action(), gone);
    });
  }
  test(`${status} ticket cannot generate or enable shared links`, async () => {
    let queries = 0;
    const service = new ShareService({ query: async () => {
      queries++;
      return { rows: [{ id: 1, status }] };
    } });
    const actor = { id: 1, role: 'admin' };
    await assert.rejects(service.createShareLink(1, actor), gone);
    await assert.rejects(service.createShareLink(1, actor, true), gone);
    await assert.rejects(service.enableVendorAccess(1, actor), gone);
    assert.equal(queries, 3);
  });
}

test('a vendor can resolve an open ticket, after which the same link expires', async () => {
  const ticket = { issue_id: 1, status: 'in_progress', vendor_enabled: true };
  const service = new ShareService({
    query: async () => ({ rows: [ticket] }),
    transaction: async fn => fn({ query: async (sql, params) => {
      if (sql.startsWith('UPDATE issues')) ticket.status = params[1];
      return { rows: [] };
    } }),
  }, undefined, { ticketStatus: async () => {} });
  assert.deepEqual(await service.updateVendorStatus('token', { status: 'resolved' }), { status: 'resolved' });
  await assert.rejects(service.getTicket('token'), gone);
});

test('an open requester link still works', async () => {
  const service = new ShareService({ query: async () => ({ rows: [{ status: 'submitted', vendor_enabled: false, reference: 'ISS-000001' }] }) });
  assert.equal((await service.getTicket('token')).stage, 'waiting');
});

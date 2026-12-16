import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MailService } from '../dist/mail/mail.service.js';

const storedSettings = JSON.stringify({
  host: 'smtp.example.com',
  port: 587,
  secure: false,
  user: '',
  passwordEncrypted: null,
  mailFrom: 'Helpdesk <helpdesk@example.com>',
  appUrl: 'http://helpdesk.test',
});

function serviceWith(responses) {
  const service = new MailService({
    query: async (sql) => {
      if (sql.includes('app_settings')) return { rows: [{ value: storedSettings }] };
      return responses.shift();
    },
  });
  const sent = [];
  service.deliver = async (_, to, subject, text) => {
    sent.push({ to: to.join(', '), subject, text });
  };
  return { service, sent };
}

test('ticket mail goes to the requester with the ticket details', async () => {
  const { service, sent } = serviceWith([{
    rows: [{
      id: 3, reference: 'ISS-000003', subject: 'VPN is down', status: 'submitted',
      priority: 'high', project_name: 'Digital', requester_name: 'Rita',
      requester_email: 'rita@example.com',
    }],
  }]);

  await service.ticketCreated(3);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'rita@example.com');
  assert.match(sent[0].subject, /Ticket created/);
  assert.match(sent[0].text, /ISS-000003/);
  assert.match(sent[0].text, /http:\/\/helpdesk\.test\/issues\/3/);
});

test('no ticket mail is sent for a draft ticket', async () => {
  const draft = serviceWith([{ rows: [{
    id: 4, reference: 'ISS-000004', subject: 'Draft', status: 'draft', priority: 'low',
    project_name: 'Digital', requester_name: 'Rita', requester_email: 'rita@example.com',
  }] }]);
  await draft.service.ticketCreated(4);
  assert.equal(draft.sent.length, 0);
});

test('incident mail goes to active admins and project owners', async () => {
  const { service, sent } = serviceWith([
    { rows: [{ reference: '0007.26/IT', title: 'Payment outage', project_name: 'Digital', impact_level: 'highest', started_at: '2026-12-14T08:00:00Z' }] },
    { rows: [{ email: 'admin@example.com' }, { email: 'owner@example.com' }] },
  ]);

  await service.incidentCreated(7);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'admin@example.com, owner@example.com');
  assert.match(sent[0].subject, /New incident/);
  assert.match(sent[0].text, /0007\.26\/IT/);
});

test('saved mail settings never return or store the password in clear text', async () => {
  let stored = null;
  const service = new MailService({
    query: async (sql, params) => {
      if (sql.includes('INSERT INTO app_settings')) {
        stored = params[0];
        return { rows: [] };
      }
      if (sql.includes('SELECT value')) return { rows: stored ? [{ value: stored }] : [] };
      if (sql.includes('SELECT updated_at')) return { rows: stored ? [{ updated_at: '2026-12-14T00:00:00Z' }] : [] };
      return { rows: [] };
    },
  });

  await service.saveSettings({
    host: 'smtp.example.com',
    port: 587,
    secure: false,
    user: 'helpdesk@example.com',
    password: 'super-secret',
    mailFrom: 'Helpdesk <helpdesk@example.com>',
    appUrl: 'https://helpdesk.example.com',
  });
  const settings = await service.getSettings();

  assert.equal(settings.source, 'settings');
  assert.equal(settings.hasPassword, true);
  assert.equal('password' in settings, false);
  assert.notEqual(JSON.parse(stored).passwordEncrypted, 'super-secret');
});

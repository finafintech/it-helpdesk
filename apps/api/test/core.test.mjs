import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canTransition } from '../dist/issues/issue.types.js';
import { canViewIssue, canEditIssue } from '../dist/issues/issue-access.js';
import { hashPassword, verifyPassword } from '../dist/auth/password.js';

test('allowed issue transitions', () => {
  assert.equal(canTransition('submitted', 'in_progress'), true);
  assert.equal(canTransition('in_progress', 'resolved'), true);
  assert.equal(canTransition('resolved', 'closed'), true);
  assert.equal(canTransition('resolved', 'in_progress'), false);
});

test('blocked issue transitions', () => {
  assert.equal(canTransition('submitted', 'closed'), false);
  assert.equal(canTransition('closed', 'in_progress'), false);
  assert.equal(canTransition('cancelled', 'submitted'), false);
  assert.equal(canTransition('submitted', 'submitted'), true);
});

test('requesters only see their own issues', () => {
  const requester = { id: 7, role: 'requester' };
  const pjowner = { id: 2, role: 'pjowner' };
  assert.equal(canViewIssue({ requester_id: 7, status: 'submitted' }, requester), true);
  assert.equal(canViewIssue({ requester_id: 8, status: 'submitted' }, requester), false);
  assert.equal(canViewIssue({ requester_id: 7, status: 'draft' }, requester), false);
  assert.equal(canViewIssue({ requester_id: 8, status: 'submitted' }, pjowner), true);
  assert.equal(canViewIssue({ requester_id: 8, status: 'draft' }, pjowner), true);
});

test('resolved, closed and cancelled issues are frozen', () => {
  const pjowner = { id: 2, role: 'pjowner' };
  const admin = { id: 1, role: 'admin' };
  const requester = { id: 7, role: 'requester' };
  for (const status of ['resolved', 'closed', 'cancelled']) {
    assert.equal(canEditIssue({ requester_id: 7, status }, pjowner), false);
    assert.equal(canEditIssue({ requester_id: 7, status }, admin), false);
    assert.equal(canEditIssue({ requester_id: 7, status }, requester), false);
  }
  assert.equal(canEditIssue({ requester_id: 7, status: 'submitted' }, pjowner), true);
});

test('password hashes verify and reject wrong passwords', async () => {
  const hash = await hashPassword('Correct123!');
  assert.equal(await verifyPassword('Correct123!', hash), true);
  assert.equal(await verifyPassword('Wrong123!', hash), false);
  assert.equal(await verifyPassword('anything', 'garbage'), false);
});

test('jira tokens are encrypted at rest and decrypt back', async () => {
  process.env.JIRA_ENCRYPTION_KEY = 'a'.repeat(64);
  const { encryptToken, decryptToken } = await import('../dist/jira/jira-crypto.js');
  const encrypted = encryptToken('jira-secret-token');
  assert.notEqual(encrypted, 'jira-secret-token');
  assert.equal(decryptToken(encrypted), 'jira-secret-token');

  const tampered = encrypted.slice(0, -2) + (encrypted.endsWith('A') ? 'BB' : 'AA');
  assert.throws(() => decryptToken(tampered));
});

test('jira encryption settings are encrypted before storage', async () => {
  const { decryptSettingValue, encryptSettingValue, parseJiraKey } = await import('../dist/jira/jira-crypto.js');
  const raw = 'b'.repeat(64);
  const encrypted = encryptSettingValue(raw);
  assert.notEqual(encrypted, raw);
  assert.equal(decryptSettingValue(encrypted), raw);
  assert.equal(parseJiraKey(raw).length, 32);
  assert.throws(() => parseJiraKey('too-short'));
});

test('share tokens are random and only their hash is stored', async () => {
  const { generateShareToken, hashShareToken } = await import('../dist/share/share.tokens.js');
  const first = generateShareToken();
  const second = generateShareToken();
  assert.notEqual(first, second);
  assert.equal(first.length > 30, true);
  assert.match(hashShareToken(first), /^[a-f0-9]{64}$/);
  assert.notEqual(hashShareToken(first), first);
});

test('share tokens are encrypted for re-display and decrypt back', async () => {
  const { encryptShareToken, decryptShareToken } = await import('../dist/share/share.crypto.js');
  const token = 'single-ticket-link-token';
  const encrypted = encryptShareToken(token);
  assert.notEqual(encrypted, token);
  assert.equal(decryptShareToken(encrypted), token);
});

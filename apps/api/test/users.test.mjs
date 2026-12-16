import 'reflect-metadata';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UsersService } from '../dist/users/users.service.js';
import { UsersController } from '../dist/users/users.controller.js';
import { verifyPassword } from '../dist/auth/password.js';

const actor = { id: 1, role: 'admin' };
function service(query) { return new UsersService({ query, transaction: fn => fn({ query }) }); }

test('user management endpoints require admin while assignment lists remain available to pjowner', () => {
  for (const name of ['list', 'create', 'update']) {
    assert.deepEqual(Reflect.getMetadata('roles', UsersController.prototype[name]), ['admin']);
  }
  assert.deepEqual(Reflect.getMetadata('roles', UsersController.prototype.assignable), ['pjowner', 'admin']);
});

test('new users get normalized email and a hashed password, never returned credentials', async () => {
  let values;
  const users = service(async (sql, params) => {
    if (sql.startsWith('INSERT')) {
      values = params;
      assert.doesNotMatch(sql.split('RETURNING')[1], /password/);
      return { rows: [{ id: 2, email: params[1] }] };
    }
    return { rows: [] };
  });
  const result = await users.create({ name: 'New User', email: 'NEW@example.com', role: 'pjowner', password: 'A long password 123!' });
  assert.equal(result.email, 'new@example.com');
  assert.notEqual(values[3], 'A long password 123!');
  assert.equal(await verifyPassword('A long password 123!', values[3]), true);
  assert.equal(result.password_hash, undefined);
});

test('invalid users are rejected before database writes', async () => {
  const users = service(async () => { assert.fail('Unexpected database access'); });
  for (const body of [
    { name: 'User', email: 'bad', role: 'pjowner', password: 'long-password' },
    { name: 'User', email: 'user@example.com', role: 'owner', password: 'long-password' },
    { name: 'User', email: 'user@example.com', role: 'pjowner', password: 'short' },
  ]) await assert.rejects(users.create(body), error => error.getStatus() === 400);
  await assert.rejects(users.update(2, actor, { password_hash: 'injected' }), error => error.getStatus() === 400);
});

test('self-deactivation and self-demotion are blocked', async () => {
  const users = service(async () => { assert.fail('Unexpected database access'); });
  await assert.rejects(users.update(1, actor, { isActive: false }), /own account/);
  await assert.rejects(users.update(1, actor, { role: 'pjowner' }), /admin role/);
});

test('last active admin is protected inside a serialized transaction', async () => {
  const calls = [];
  const users = service(async sql => {
    calls.push(sql);
    return { rows: sql.startsWith('SELECT role') ? [{ role: 'admin', is_active: true }] : [] };
  });
  await assert.rejects(users.update(2, actor, { isActive: false }), /At least one active administrator/);
  assert.equal(calls[0], 'LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
  assert.equal(calls.some(sql => sql.startsWith('UPDATE')), false);
});

test('email edits reject case-insensitive duplicates', async () => {
  const users = service(async sql => ({ rows: sql.startsWith('SELECT role') ? [{ role: 'pjowner', is_active: true }] : sql.includes('lower(email)') ? [{ id: 3 }] : [] }));
  await assert.rejects(users.update(2, actor, { email: 'Existing@example.com' }), error => error.getStatus() === 409);
});

test('deactivation updates the account without deleting ticket history', async () => {
  const users = service(async (sql, params) => {
    assert.doesNotMatch(sql, /DELETE/);
    if (sql.startsWith('SELECT role')) return { rows: [{ role: 'pjowner', is_active: true }] };
    if (sql.startsWith('UPDATE')) {
      assert.match(sql, /is_active = \$1/);
      assert.deepEqual(params, [false, 2]);
      return { rows: [{ id: 2, isActive: false }] };
    }
    return { rows: [] };
  });
  assert.equal((await users.update(2, actor, { isActive: false })).isActive, false);
});

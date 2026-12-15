import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readVerifiedSession, tokenExpiresAt } from '../../client/src/utils/session.js';

const profile = { id: '507f1f77bcf86cd799439011', username: 'Customer', email: 'customer@example.com', image: '', role: 'user' };
const storageWith = entries => {
    const values = new Map(Object.entries(entries));
    return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};
const verifiedApi = { get: async () => ({ data: { success: true, user: profile } }) };

test('a cached profile without a token never authenticates', async () => {
    const storage = storageWith({ user: JSON.stringify({ ...profile, role: 'hotelOwner' }) });
    const session = await readVerifiedSession({ storage, api: { get: () => { throw new Error('Must not call API'); } }, url: '/api/get-user' });
    assert.equal(session.user, null);
    assert.equal(storage.getItem('user'), null);
});

test('malformed cached JSON is ignored and replaced by the server profile', async () => {
    const storage = storageWith({ token: 'valid-token', user: '{invalid json' });
    const session = await readVerifiedSession({ storage, api: verifiedApi, url: '/api/get-user' });
    assert.deepEqual(session.user, profile);
    assert.deepEqual(JSON.parse(storage.getItem('user')), profile);
});

test('a forged cached owner role never overrides the server customer role', async () => {
    const storage = storageWith({ token: 'valid-token', user: JSON.stringify({ ...profile, role: 'hotelOwner' }) });
    const session = await readVerifiedSession({ storage, api: verifiedApi, url: '/api/get-user' });
    assert.equal(session.user.role, 'user');
});

test('invalid or expired server sessions clear both stored token and profile', async () => {
    const storage = storageWith({ token: 'expired', user: JSON.stringify(profile) });
    const api = { get: async () => { throw { response: { status: 401 } }; } };
    const session = await readVerifiedSession({ storage, api, url: '/api/get-user' });
    assert.equal(session.user, null);
    assert.equal(storage.getItem('token'), null);
    assert.equal(storage.getItem('user'), null);
});

test('a network or database outage preserves the token for retry without authenticating cached data', async () => {
    const storage = storageWith({ token: 'valid-token', user: JSON.stringify(profile) });
    const api = { get: async () => { throw new Error('Temporary failure'); } };
    await assert.rejects(readVerifiedSession({ storage, api, url: '/api/get-user' }), /Temporary failure/);
    assert.equal(storage.getItem('token'), 'valid-token');
});

test('a response for an old token cannot overwrite a newer session', async () => {
    const storage = storageWith({ token: 'old-token', user: 'new-profile' });
    const api = { get: async () => {
        storage.setItem('token', 'new-token');
        return { data: { success: true, user: profile } };
    } };
    assert.equal((await readVerifiedSession({ storage, api, url: '/api/get-user' })).stale, true);
    assert.equal(storage.getItem('user'), 'new-profile');
});

test('an old unauthorized response cannot log out a newer session', async () => {
    const storage = storageWith({ token: 'old-token', user: 'new-profile' });
    const api = { get: async () => {
        storage.setItem('token', 'new-token');
        throw { response: { status: 401 } };
    } };
    assert.equal((await readVerifiedSession({ storage, api, url: '/api/get-user' })).stale, true);
    assert.equal(storage.getItem('token'), 'new-token');
});

test('cancelled verification cannot overwrite a profile updated by onboarding', async () => {
    const storage = storageWith({ token: 'same-token', user: 'owner-profile' });
    const controller = new AbortController();
    const api = { get: async () => { controller.abort(); return { data: { success: true, user: profile } }; } };
    assert.equal((await readVerifiedSession({ storage, api, url: '/api/get-user', signal: controller.signal })).stale, true);
    assert.equal(storage.getItem('user'), 'owner-profile');
});

test('expiry metadata is parsed safely and never used as a source of roles', () => {
    const token = `header.${Buffer.from(JSON.stringify({ exp: 2000000000, role: 'admin' })).toString('base64url')}.signature`;
    assert.equal(tokenExpiresAt(token), 2000000000000);
    assert.equal(tokenExpiresAt('invalid'), null);
});

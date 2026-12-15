import assert from 'node:assert/strict';
import { test } from 'node:test';
import { subscribe } from '../controllers/newsletterController.js';
import Subscriber from '../models/Subscriber.js';

const call = async (body, t, updateOne) => {
    t.mock.method(Subscriber, 'updateOne', updateOne || (async () => ({})));
    const res = { statusCode: 200 };
    res.status = code => { res.statusCode = code; return res; };
    res.json = payload => { res.body = payload; return res; };
    await subscribe({ body }, res);
    return res;
};

test('a valid email is saved once, normalised to lower case', async t => {
    let saved;
    const res = await call({ email: '  Guest@Example.COM ' }, t, async (filter) => { saved = filter.email; return {}; });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(saved, 'guest@example.com');
});

test('invalid emails are rejected without saving', async t => {
    let called = false;
    const res = await call({ email: 'not-an-email' }, t, async () => { called = true; });
    assert.equal(res.statusCode, 400);
    assert.equal(called, false);
});

test('subscribing twice is not an error', async t => {
    const res = await call({ email: 'guest@example.com' }, t, async () => { throw Object.assign(new Error('dup'), { code: 11000 }); });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
});

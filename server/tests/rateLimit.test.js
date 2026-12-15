import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRateLimiter } from '../middleware/rateLimit.js';

const fakeResponse = () => {
    const res = { statusCode: 200, headers: {}, body: null };
    res.status = code => { res.statusCode = code; return res; };
    res.json = body => { res.body = body; return res; };
    res.set = (name, value) => { res.headers[name] = value; return res; };
    return res;
};

const run = (limiter, ip) => {
    const res = fakeResponse();
    let passed = false;
    limiter({ ip }, res, () => { passed = true; });
    return { passed, res };
};

test('requests over the limit are rejected with 429 until the window resets', () => {
    let time = 0;
    const limiter = createRateLimiter({ windowMs: 1000, max: 2, message: 'Slow down', now: () => time });
    assert.equal(run(limiter, '1.1.1.1').passed, true);
    assert.equal(run(limiter, '1.1.1.1').passed, true);
    const blocked = run(limiter, '1.1.1.1');
    assert.equal(blocked.passed, false);
    assert.equal(blocked.res.statusCode, 429);
    assert.equal(blocked.res.body.message, 'Slow down');
    assert.equal(blocked.res.headers['Retry-After'], '1');

    // Other visitors are counted separately.
    assert.equal(run(limiter, '2.2.2.2').passed, true);

    time = 1000;
    assert.equal(run(limiter, '1.1.1.1').passed, true);
});

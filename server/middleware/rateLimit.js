// Small in-memory limiter for the login and signup endpoints. It is per process,
// which is enough for a single Render instance and needs no extra service.
export const createRateLimiter = ({ windowMs, max, message, now = () => Date.now() }) => {
    const hits = new Map();

    return function rateLimit(req, res, next) {
        const time = now();
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        let entry = hits.get(key);
        if (!entry || entry.resetAt <= time) {
            entry = { count: 0, resetAt: time + windowMs };
            hits.set(key, entry);
        }
        entry.count++;

        // Drop expired entries now and then so the map cannot grow without bound.
        if (hits.size > 10000) {
            for (const [ip, value] of hits) if (value.resetAt <= time) hits.delete(ip);
        }

        if (entry.count > max) {
            res.set('Retry-After', String(Math.ceil((entry.resetAt - time) / 1000)));
            return res.status(429).json({ success: false, message });
        }
        next();
    };
};

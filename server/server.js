import express from 'express';
import mongoose from 'mongoose';
import 'dotenv/config';
import cors from 'cors';
import connectDB, { databaseStatus } from './configs/db.js';
import connectCloudinary from './configs/cloudinary.js';
import userRouter from './routes/userRoutes.js';
import roomRouter from './routes/roomRoutes.js';
import bookingRouter from './routes/bookingRoutes.js';
import newsletterRouter from './routes/newsletterRoutes.js';
import { createRateLimiter } from './middleware/rateLimit.js';

// Connect to services
connectDB();
connectCloudinary();

if (!process.env.JWT_SECRET) console.error('JWT_SECRET is not set. Login and protected endpoints will fail.');

const app = express();

// Render sits behind a proxy; trust it so req.ip is the visitor's address for rate limiting.
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Basic security headers for a JSON API.
app.use((req, res, next) => {
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'cross-origin'
    });
    if (process.env.NODE_ENV === 'production') res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    next();
});

// Comma-separated list of sites allowed to call the API, e.g.
// CORS_ORIGINS=https://hotel-booking-teal-phi.vercel.app,http://localhost:5173
const allowedOrigins = (process.env.CORS_ORIGINS || 'https://hotel-booking-teal-phi.vercel.app,http://localhost:5173')
    .split(',').map(origin => origin.trim().replace(/\/$/, '')).filter(Boolean);
app.use(cors({ origin: allowedOrigins, credentials: true }));

app.use(express.json({ limit: '100kb' }));

app.get('/', (req, res) => res.send('API Working'));

// Health check for Render and for debugging deployments: shows whether MongoDB is reachable.
app.get('/health', (req, res) => {
    const database = databaseStatus();
    res.status(database.connected ? 200 : 503).json({ success: database.connected, database });
});

// Answer quickly when the database is down instead of letting each request hang and time out.
app.use('/api', (req, res, next) => {
    if (databaseStatus().connected) return next();
    res.status(503).json({ success: false, message: 'The service is temporarily unavailable. Please try again shortly.' });
});

const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000, max: 20,
    message: 'Too many attempts. Please wait a few minutes and try again.'
});
app.use(['/api/login', '/api/signup'], authLimiter);
app.use('/api/newsletter', createRateLimiter({
    windowMs: 60 * 60 * 1000, max: 10,
    message: 'Too many signups from this connection. Please try again later.'
}));

app.use('/api', userRouter);
app.use('/api/rooms', roomRouter);
app.use('/api/bookings', bookingRouter);
app.use('/api/newsletter', newsletterRouter);

app.use((req, res) => res.status(404).json({ success: false, message: 'Not found.' }));

app.use((err, req, res, next) => {
    console.error('Unhandled server error:', err);
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ success: false, message: 'Invalid request body.' });
    }
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ success: false, message: 'Request is too large.' });
    }
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
});

const PORT = process.env.PORT || 3001;
const server = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

// Render sends SIGTERM before replacing an instance: finish open requests, then close MongoDB.
const shutdown = signal => {
    console.log(`${signal} received, shutting down.`);
    server.close(async () => {
        await mongoose.disconnect().catch(() => {});
        process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

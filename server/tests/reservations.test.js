import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import roomRouter from '../routes/roomRoutes.js';
import bookingRouter from '../routes/bookingRoutes.js';
import userRouter from '../routes/userRoutes.js';
import Room from '../models/Room.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { getBookingToday } from '../utils/bookingValidation.js';
import { v2 as cloudinary } from 'cloudinary';
import { Writable } from 'node:stream';
import { MAX_IMAGE_BYTES } from '../middleware/multer.js';
import bcrypt from 'bcrypt';

// Always use a fresh local replica set; never load the project's .env or connect to Atlas.
let mongoProcess, mongoClient, databaseDirectory, server, baseUrl, fixture;
const testSecret = 'isolated-reservation-test-secret';
const baseDay = new Date(getBookingToday()).getTime();
const relativeDate = dayOffset => new Date(baseDay + dayOffset * 86400000).toISOString().slice(0, 10);

const availablePort = async () => {
    const listener = net.createServer();
    listener.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const { port } = listener.address();
    await new Promise(resolve => listener.close(resolve));
    return port;
};

before(async () => {
    process.env.JWT_SECRET = testSecret;
    databaseDirectory = await mkdtemp(path.join(os.tmpdir(), 'roomin-reservation-tests-'));
    const port = await availablePort();
    const logPath = path.join(databaseDirectory, 'mongod.log');
    mongoProcess = spawn(process.env.MONGOD_BINARY || 'mongod', [
        '--replSet', 'roomin_tests', '--bind_ip', '127.0.0.1', '--port', String(port),
        '--dbpath', databaseDirectory, '--logpath', logPath, '--nounixsocket',
        '--oplogSize', '16', '--wiredTigerCacheSizeGB', '0.25',
        '--setParameter', 'diagnosticDataCollectionEnabled=false'
    ], { stdio: 'ignore' });
    let startupError;
    mongoProcess.on('error', error => { startupError = error; });

    const directUri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
    const deadline = Date.now() + 15000;
    while (true) {
        if (startupError || mongoProcess.exitCode !== null) {
            const log = await readFile(logPath, 'utf8').catch(() => '');
            throw new Error(`Unable to start test MongoDB. Install mongod or set MONGOD_BINARY. ${startupError?.message || log}`);
        }
        mongoClient = new mongoose.mongo.MongoClient(directUri, { serverSelectionTimeoutMS: 250 });
        try {
            await mongoClient.connect();
            break;
        } catch (error) {
            await mongoClient.close();
            if (Date.now() > deadline) throw error;
        }
    }
    await mongoClient.db('admin').command({
        replSetInitiate: { _id: 'roomin_tests', members: [{ _id: 0, host: `127.0.0.1:${port}` }] }
    });
    await mongoClient.close();
    await mongoose.connect(`mongodb://127.0.0.1:${port}/roomin_tests?replicaSet=roomin_tests`, {
        serverSelectionTimeoutMS: 15000
    });
    await Promise.all([Room.init(), Booking.init(), User.init()]);

    const app = express();
    app.use(express.json());
    app.use('/api', userRouter);
    app.use('/api/rooms', roomRouter);
    app.use('/api/bookings', bookingRouter);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
}, { timeout: 45000 });

after(async () => {
    if (server) {
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
    }
    await mongoose.disconnect();
    await mongoClient?.close();
    if (mongoProcess?.pid && mongoProcess.exitCode === null) {
        const stopped = once(mongoProcess, 'exit');
        mongoProcess.kill('SIGTERM');
        const timer = setTimeout(() => mongoProcess.kill('SIGKILL'), 5000);
        await stopped;
        clearTimeout(timer);
    }
    if (databaseDirectory) await rm(databaseDirectory, { recursive: true, force: true });
});

const tokenFor = user => jwt.sign({ id: user._id.toString() }, testSecret);
const request = async (route, { user = fixture.customer, method = 'GET', body, token = user ? tokenFor(user) : null } = {}) => {
    const multipart = body instanceof FormData;
    const response = await fetch(baseUrl + route, {
        method,
        headers: { ...(token ? { token } : {}), ...(body && !multipart ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: multipart ? body : JSON.stringify(body) } : {})
    });
    return { status: response.status, body: await response.json() };
};
const roomData = owner => ({
    name: 'Deluxe', description: 'Test room', price: 5000, hotelName: 'Test Hotel',
    address: 'Test Address', city: 'Mumbai', capacity: 2, amenities: ['Free WiFi'],
    image: 'https://example.com/room.jpg', ownerId: owner._id
});
const bookingData = (overrides = {}) => ({
    roomId: fixture.room._id.toString(), checkInDate: relativeDate(10),
    checkOutDate: relativeDate(12), guests: 1, ...overrides
});
const createBooking = (body = bookingData()) => request('/api/bookings/create', { method: 'POST', body });

const pngImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8xkAAAAASUVORK5CYII=', 'base64');
const imageForm = ({ fields = roomData(fixture.owner), bytes = pngImage, type = 'image/png', name = 'room.png', image = true } = {}) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
        if (Array.isArray(value)) value.forEach(item => form.append(key, String(item)));
        else if (value !== undefined) form.append(key, String(value));
    }
    if (image) form.append('image', new Blob([bytes], { type }), name);
    return form;
};

// Exercise Cloudinary's actual stream interface without external calls or real assets.
const mockImageHosting = (t, { error, failAt } = {}) => {
    const buffers = [], results = [];
    const upload = t.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => {
        assert.equal(options.resource_type, 'image');
        const chunks = [];
        return new Writable({
            write(chunk, encoding, done) { chunks.push(chunk); done(); },
            final(done) {
                buffers.push(Buffer.concat(chunks));
                const result = { secure_url: `https://res.cloudinary.com/test/image/upload/new-${buffers.length}.png`, public_id: `test/new-${buffers.length}` };
                results.push(result);
                const failure = error || (buffers.length === failAt ? new Error('Simulated gallery upload failure') : null);
                callback(failure, failure ? undefined : result);
                done();
            }
        });
    });
    const destroy = t.mock.method(cloudinary.uploader, 'destroy', async () => ({ result: 'ok' }));
    return { upload, destroy, buffers, results };
};

const search = filters => request(`/api/rooms/all-rooms?${new URLSearchParams(filters)}`, { user: null });
const reserveFixtureRoom = (overrides = {}) => Booking.create({
    ...bookingData(), userId: fixture.customer._id, totalPrice: 10000, ...overrides
});

beforeEach(async () => {
    await Promise.all([Booking.deleteMany({}), Room.deleteMany({}), User.deleteMany({})]);
    const [owner, otherOwner, customer] = await User.create([
        { username: 'Owner', email: 'owner@example.com', password: 'test-only', role: 'hotelOwner' },
        { username: 'Other owner', email: 'other@example.com', password: 'test-only', role: 'hotelOwner' },
        { username: 'Customer', email: 'customer@example.com', password: 'test-only', role: 'user' }
    ]);
    fixture = { owner, otherOwner, customer, room: await Room.create(roomData(owner)) };
});

test('an owner cannot fetch another owner\'s edit form', async () => {
    const result = await request(`/api/rooms/edit/${fixture.room._id}`, { user: fixture.otherOwner });
    assert.equal(result.status, 404);
    assert.equal(result.body.success, false);
    assert.equal(result.body.room, undefined);
});

test('an owner cannot update another owner\'s room, including with a forged userId', async () => {
    const result = await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.otherOwner,
        body: { ...roomData(fixture.owner), userId: fixture.owner._id, price: 1 }
    });
    assert.equal(result.status, 404);
    assert.equal((await Room.findById(fixture.room._id)).price, 5000);
});

test('only the owning account can delete a room', async () => {
    const route = `/api/rooms/delete/${fixture.room._id}`;
    assert.equal((await request(route, { method: 'DELETE', user: fixture.otherOwner })).status, 404);
    assert.ok(await Room.exists({ _id: fixture.room._id }));
    assert.equal((await request(route, { method: 'DELETE', user: fixture.owner })).body.success, true);
    assert.equal((await Room.findById(fixture.room._id).select('+isDeleted')).isDeleted, true);
    assert.equal((await request(`/api/rooms/${fixture.room._id}`, { user: null })).status, 404);
    assert.equal((await request(route, { method: 'DELETE', user: fixture.owner })).status, 404);
});

test('the owner can still fetch and update their own room', async () => {
    assert.equal((await request(`/api/rooms/edit/${fixture.room._id}`, { user: fixture.owner })).body.room.name, 'Deluxe');
    const result = await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: { ...roomData(fixture.owner), price: 6500 }
    });
    assert.equal(result.body.success, true);
    assert.equal((await Room.findById(fixture.room._id)).price, 6500);
});

test('booking needs no preliminary availability call or browser price', async () => {
    const result = await createBooking(bookingData({ userId: fixture.otherOwner._id }));
    assert.equal(result.status, 200);
    assert.equal(result.body.totalPrice, 10000);
    const booking = await Booking.findById(result.body.bookingId);
    assert.equal(booking.userId.toString(), fixture.customer._id.toString());
    assert.equal(booking.totalPrice, 10000);
    assert.equal(booking.bookingStatus, 'Confirmed');
    assert.equal(booking.paymentStatus, 'Pending');
});

test('browser prices and totals, including negative values, are ignored', async () => {
    for (const [index, price] of [1, -100, 0].entries()) {
        const result = await createBooking(bookingData({
            checkInDate: relativeDate(10 + index * 2),
            checkOutDate: relativeDate(12 + index * 2), roomPrice: price, totalPrice: price
        }));
        assert.equal(result.body.success, true);
        assert.equal(result.body.totalPrice, 10000);
    }
});

test('booking uses the latest database price even after an earlier availability check', async () => {
    const checked = await request('/api/bookings/check', { method: 'POST', body: bookingData() });
    assert.equal(checked.body.roomPrice, 5000);
    await Room.updateOne({ _id: fixture.room._id }, { $set: { price: 6500 } });
    const booked = await createBooking(bookingData({ roomPrice: 5000, totalPrice: 10000 }));
    assert.equal(booked.body.totalPrice, 13000);
    assert.equal((await Booking.findById(booked.body.bookingId)).totalPrice, 13000);
});

test('every kind of confirmed date overlap is rejected without another booking', async () => {
    assert.equal((await createBooking()).body.success, true);
    for (const [checkInDate, checkOutDate] of [
        [relativeDate(10), relativeDate(12)], [relativeDate(9), relativeDate(11)],
        [relativeDate(11), relativeDate(13)], [relativeDate(9), relativeDate(13)],
        [relativeDate(10), relativeDate(11)]
    ]) {
        const result = await createBooking(bookingData({ checkInDate, checkOutDate }));
        assert.equal(result.status, 409);
        assert.equal(result.body.success, false);
    }
    assert.equal(await Booking.countDocuments(), 1);
    assert.equal((await Room.findById(fixture.room._id).select('+bookingVersion')).bookingVersion, 1);
});

test('adjacent stays can check in on another booking\'s checkout date', async () => {
    await createBooking();
    for (const [checkInDate, checkOutDate] of [
        [relativeDate(8), relativeDate(10)], [relativeDate(12), relativeDate(14)]
    ]) {
        assert.equal((await createBooking(bookingData({ checkInDate, checkOutDate }))).body.success, true);
    }
    assert.equal(await Booking.countDocuments(), 3);
});

test('cancelled reservations do not block a new booking', async () => {
    await Booking.create({ ...bookingData(), userId: fixture.customer._id, totalPrice: 10000, bookingStatus: 'Cancelled' });
    assert.equal((await createBooking()).body.success, true);
    assert.equal(await Booking.countDocuments({ bookingStatus: 'Confirmed' }), 1);
});

test('eight simultaneous requests for the same room produce exactly one reservation', async () => {
    const results = await Promise.all(Array.from({ length: 8 }, () => createBooking()));
    assert.equal(results.filter(result => result.body.success).length, 1);
    assert.equal(results.filter(result => result.status === 409).length, 7);
    assert.equal(await Booking.countDocuments(), 1);
});

test('different rooms remain independently bookable for the same dates', async () => {
    const otherRoom = await Room.create(roomData(fixture.owner));
    const results = await Promise.all([
        createBooking(), createBooking(bookingData({ roomId: otherRoom._id.toString() }))
    ]);
    assert.ok(results.every(result => result.body.success));
    assert.equal(await Booking.countDocuments(), 2);
});

test('nonexistent rooms are rejected by creation and availability checking', async () => {
    const body = bookingData({ roomId: new mongoose.Types.ObjectId().toString() });
    assert.equal((await createBooking(body)).status, 404);
    assert.equal((await request('/api/bookings/check', { method: 'POST', body })).status, 404);
    assert.equal(await Booking.countDocuments(), 0);
});

test('invalid IDs and date ranges are rejected before booking writes', async () => {
    for (const overrides of [
        { roomId: 'invalid' }, { checkInDate: 'invalid' }, { checkInDate: null },
        { checkOutDate: relativeDate(9) }, { checkOutDate: relativeDate(10) }
    ]) {
        const body = bookingData(overrides);
        assert.equal((await createBooking(body)).status, 400);
        assert.equal((await request('/api/bookings/check', { method: 'POST', body })).status, 400);
    }
    assert.equal(await Booking.countDocuments(), 0);
});

test('a failed booking save rolls back the room write and leaves the room bookable', async t => {
    t.mock.method(console, 'error', () => {});
    t.mock.method(Booking.prototype, 'save', async () => { throw new Error('Simulated save failure'); });
    assert.equal((await createBooking()).status, 500);
    assert.equal(await Booking.countDocuments(), 0);
    assert.equal((await Room.findById(fixture.room._id).select('+bookingVersion')).bookingVersion, 0);
    t.mock.restoreAll();
    assert.equal((await createBooking()).body.success, true);
});

test('existing rooms without a bookingVersion need no data migration', async () => {
    await Room.collection.updateOne({ _id: fixture.room._id }, { $unset: { bookingVersion: '' } });
    assert.equal((await createBooking()).body.success, true);
    assert.equal((await Room.collection.findOne({ _id: fixture.room._id })).bookingVersion, 1);
    assert.equal((await request(`/api/rooms/${fixture.room._id}`)).body.room.bookingVersion, undefined);
});

test('an invalid stored price cannot create a negative or zero-value reservation', async () => {
    await Room.updateOne({ _id: fixture.room._id }, { $set: { price: -100 } });
    assert.equal((await createBooking()).status, 409);
    assert.equal(await Booking.countDocuments(), 0);
});

test('past check-ins are rejected by both booking endpoints without saving', async () => {
    const body = bookingData({ checkInDate: relativeDate(-1), checkOutDate: relativeDate(1) });
    for (const result of [
        await createBooking(body), await request('/api/bookings/check', { method: 'POST', body })
    ]) {
        assert.equal(result.status, 400);
        assert.match(result.body.message, /past/);
    }
    assert.equal(await Booking.countDocuments(), 0);
});

test('impossible dates and non-calendar inputs are rejected by both endpoints', async () => {
    for (const value of ['2030-02-30', '2030-02-29', '2030-04-31', '2030-13-01',
        '2030-01-10T00:00:00Z', '01/10/2030', '2030-1-10', 1894233600000, true, {}, []]) {
        for (const field of ['checkInDate', 'checkOutDate']) {
            const body = bookingData({ [field]: value });
            assert.equal((await createBooking(body)).status, 400);
            assert.equal((await request('/api/bookings/check', { method: 'POST', body })).status, 400);
        }
    }
    assert.equal(await Booking.countDocuments(), 0);
});

test('today is a valid check-in and the room can be booked at its exact capacity', async () => {
    const today = getBookingToday();
    const tomorrow = new Date(new Date(today).getTime() + 86400000).toISOString().slice(0, 10);
    const result = await createBooking(bookingData({ checkInDate: today, checkOutDate: tomorrow, guests: 2 }));
    assert.equal(result.body.success, true);
    assert.equal(result.body.totalPrice, 5000);
    assert.equal((await Booking.findById(result.body.bookingId)).guests, 2);
});

test('missing, nonnumeric, fractional, and nonpositive guest counts cannot be booked', async () => {
    for (const guests of [undefined, null, 0, -1, 1.5, '2', true, {}, [], Number.MAX_SAFE_INTEGER + 1]) {
        const body = bookingData({ guests });
        const result = await createBooking(body);
        assert.equal(result.status, 400);
        assert.match(result.body.message, /positive whole number/);
        const checked = await request('/api/bookings/check', { method: 'POST', body });
        // The existing date-only availability contract still permits omitting guests.
        assert.equal(checked.status, guests === undefined ? 200 : 400);
    }
    assert.equal(await Booking.countDocuments(), 0);
});

test('over-capacity requests are rejected and their room write is rolled back', async () => {
    const body = bookingData({ guests: 3 });
    assert.equal((await createBooking(body)).status, 400);
    assert.equal((await request('/api/bookings/check', { method: 'POST', body })).status, 400);
    assert.equal(await Booking.countDocuments(), 0);
    assert.equal((await Room.findById(fixture.room._id).select('+bookingVersion')).bookingVersion, 0);
});

test('creation checks the latest room capacity after a successful availability check', async () => {
    const body = bookingData({ guests: 2 });
    assert.equal((await request('/api/bookings/check', { method: 'POST', body })).body.success, true);
    await Room.updateOne({ _id: fixture.room._id }, { $set: { capacity: 1 } });
    assert.equal((await createBooking(body)).status, 400);
    assert.equal(await Booking.countDocuments(), 0);
    assert.equal((await createBooking(bookingData({ guests: 1 }))).body.success, true);
});

test('invalid stored room capacities cannot produce reservations', async () => {
    for (const capacity of [0, -1, 1.5]) {
        await Room.updateOne({ _id: fixture.room._id }, { $set: { capacity } });
        assert.equal((await createBooking()).status, 409);
        assert.equal((await request('/api/bookings/check', { method: 'POST', body: bookingData() })).status, 409);
    }
    assert.equal(await Booking.countDocuments(), 0);
    assert.equal((await Room.findById(fixture.room._id).select('+bookingVersion')).bookingVersion, 0);
});

test('a room deleted after availability checking cannot receive a booking', async () => {
    assert.equal((await request('/api/bookings/check', { method: 'POST', body: bookingData() })).body.success, true);
    assert.equal((await request(`/api/rooms/delete/${fixture.room._id}`, {
        method: 'DELETE', user: fixture.owner
    })).body.success, true);
    assert.equal((await createBooking()).status, 404);
    assert.equal((await request('/api/bookings/check', { method: 'POST', body: bookingData() })).status, 404);
    assert.equal(await Booking.countDocuments(), 0);
});

test('upload authentication and roles are checked before parsing multipart files', async t => {
    const hosting = mockImageHosting(t);
    for (const [route, method] of [['/api/rooms/add-room', 'POST'], [`/api/rooms/update/${fixture.room._id}`, 'PUT']]) {
        for (const [user, status] of [[null, 401], [fixture.customer, 403]]) {
            const result = await request(route, {
                user, method, body: imageForm({ bytes: Buffer.from('<svg/>'), type: 'image/svg+xml' })
            });
            assert.equal(result.status, status);
            assert.equal(result.body.success, false);
        }
    }
    assert.equal(hosting.upload.mock.calls.length, 0);
    assert.equal(await Room.countDocuments(), 1);
});

test('a valid image still cannot be uploaded with an invalid token', async t => {
    const hosting = mockImageHosting(t);
    const response = await fetch(baseUrl + '/api/rooms/add-room', {
        method: 'POST', headers: { token: 'invalid' }, body: imageForm()
    });
    assert.equal(response.status, 401);
    assert.equal(hosting.upload.mock.calls.length, 0);
});

test('unsupported types, forged image content, and empty files are rejected', async t => {
    const hosting = mockImageHosting(t);
    for (const options of [
        { bytes: Buffer.from('<svg/>'), type: 'image/svg+xml' },
        { bytes: Buffer.from('not an image'), type: 'image/png', name: 'fake.png' },
        { bytes: pngImage, type: 'image/jpeg' }, { bytes: Buffer.alloc(0), type: 'image/png' }
    ]) {
        const result = await request('/api/rooms/add-room', { method: 'POST', user: fixture.owner, body: imageForm(options) });
        assert.equal(result.status, 400);
    }
    assert.equal(hosting.upload.mock.calls.length, 0);
    assert.equal(await Room.countDocuments(), 1);
});

test('images larger than 5 MB are rejected without an external upload', async t => {
    const hosting = mockImageHosting(t);
    const bytes = Buffer.alloc(MAX_IMAGE_BYTES + 1);
    pngImage.copy(bytes);
    const result = await request('/api/rooms/add-room', {
        method: 'POST', user: fixture.owner, body: imageForm({ bytes })
    });
    assert.equal(result.status, 413);
    assert.match(result.body.message, /5 MB/);
    assert.equal(hosting.upload.mock.calls.length, 0);
});

test('duplicate legacy cover files and excessive multipart fields are rejected before hosting', async t => {
    const hosting = mockImageHosting(t);
    const multiple = imageForm();
    multiple.append('image', new Blob([pngImage], { type: 'image/png' }), 'second.png');
    assert.equal((await request('/api/rooms/add-room', { method: 'POST', user: fixture.owner, body: multiple })).status, 400);
    const tooManyFields = imageForm();
    for (let index = 0; index < 33; index++) tooManyFields.append(`extra${index}`, 'value');
    assert.equal((await request('/api/rooms/add-room', { method: 'POST', user: fixture.owner, body: tooManyFields })).status, 400);
    assert.equal(hosting.upload.mock.calls.length, 0);
});

test('room creation streams a valid image and uses the verified multipart owner identity', async t => {
    const hosting = mockImageHosting(t);
    const result = await request('/api/rooms/add-room', {
        method: 'POST', user: fixture.owner,
        body: imageForm({ fields: { ...roomData(fixture.owner), userId: fixture.otherOwner._id } })
    });
    assert.equal(result.body.success, true);
    const room = await Room.findOne({ image: hosting.results[0].secure_url }).select('+imagePublicId');
    assert.equal(room.ownerId.toString(), fixture.owner._id.toString());
    assert.equal(room.imagePublicId, hosting.results[0].public_id);
    assert.deepEqual(hosting.buffers[0], pngImage);
    assert.equal(hosting.destroy.mock.calls.length, 0);
});

test('missing room details are rejected before creating a Cloudinary asset', async t => {
    const hosting = mockImageHosting(t);
    t.mock.method(console, 'log', () => {});
    const fields = roomData(fixture.owner);
    delete fields.description;
    const result = await request('/api/rooms/add-room', {
        method: 'POST', user: fixture.owner, body: imageForm({ fields })
    });
    assert.equal(result.status, 400);
    assert.equal(hosting.upload.mock.calls.length, 0);
});

test('image replacement stores the hosted URL and removes the previous tracked image', async t => {
    const hosting = mockImageHosting(t);
    await Room.updateOne({ _id: fixture.room._id }, { $set: { imagePublicId: 'test/old' } });
    const result = await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: imageForm()
    });
    assert.equal(result.body.success, true);
    const room = await Room.findById(fixture.room._id).select('+imagePublicId');
    assert.equal(room.image, hosting.results[0].secure_url);
    assert.equal(room.imagePublicId, hosting.results[0].public_id);
    assert.equal(hosting.destroy.mock.calls[0].arguments[0], 'test/old');
});

test('editing without a new file preserves the stored image and ignores submitted image URLs', async t => {
    const hosting = mockImageHosting(t);
    const fields = { ...roomData(fixture.owner), image: 'https://attacker.example/fake.png', price: 6500 };
    const result = await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: imageForm({ fields, image: false })
    });
    assert.equal(result.body.success, true);
    const room = await Room.findById(fixture.room._id);
    assert.equal(room.image, fixture.room.image);
    assert.equal(room.price, 6500);
    assert.equal(hosting.upload.mock.calls.length, 0);
});

test('another owner cannot upload a replacement for a room they do not own', async t => {
    const hosting = mockImageHosting(t);
    const result = await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.otherOwner,
        body: imageForm({ fields: { ...roomData(fixture.owner), userId: fixture.owner._id } })
    });
    assert.equal(result.status, 404);
    assert.equal(hosting.upload.mock.calls.length, 0);
    assert.equal((await Room.findById(fixture.room._id)).image, fixture.room.image);
});

test('a hosting failure leaves the existing image and room details intact', async t => {
    const hosting = mockImageHosting(t, { error: new Error('Simulated hosting failure') });
    const result = await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: imageForm({ fields: { ...roomData(fixture.owner), price: 1 } })
    });
    assert.equal(result.status, 500);
    const room = await Room.findById(fixture.room._id);
    assert.equal(room.image, fixture.room.image);
    assert.equal(room.price, 5000);
    assert.equal(hosting.destroy.mock.calls.length, 0);
});

test('a database failure cleans up the newly hosted image and retains the previous image', async t => {
    const hosting = mockImageHosting(t);
    await Room.updateOne({ _id: fixture.room._id }, { $set: { imagePublicId: 'test/old' } });
    t.mock.method(Room, 'findOneAndUpdate', () => ({ select: async () => { throw new Error('Simulated database failure'); } }));
    const result = await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: imageForm()
    });
    assert.equal(result.status, 500);
    assert.equal((await Room.findById(fixture.room._id)).image, fixture.room.image);
    assert.equal(hosting.destroy.mock.calls.length, 1);
    assert.equal(hosting.destroy.mock.calls[0].arguments[0], hosting.results[0].public_id);
});

test('unfiltered browsing remains public and returns all listings', async () => {
    await Room.create({ ...roomData(fixture.owner), city: 'Delhi' });
    await reserveFixtureRoom();
    const result = await search({});
    assert.equal(result.body.success, true);
    assert.equal(result.body.rooms.length, 2);
    assert.equal(result.body.rooms[0].imagePublicId, undefined);
});

test('city search is exact, case-insensitive, trimmed, and treats regex characters literally', async () => {
    await Room.create({ ...roomData(fixture.owner), city: 'Delhi' });
    const literalRoom = await Room.create({ ...roomData(fixture.owner), city: 'City[1].+(a)$' });
    const mumbai = await search({ city: ' mUmBaI ' });
    assert.deepEqual(mumbai.body.rooms.map(room => room._id), [fixture.room._id.toString()]);
    assert.equal((await search({ city: '.*' })).body.rooms.length, 0);
    assert.equal((await search({ city: 'Mumbai|Delhi' })).body.rooms.length, 0);
    assert.deepEqual((await search({ city: 'City[1].+(a)$' })).body.rooms.map(room => room._id), [literalRoom._id.toString()]);
});

test('guest capacity is a minimum and combines with the city filter', async () => {
    const large = await Room.create({ ...roomData(fixture.owner), capacity: 6 });
    await Room.create({ ...roomData(fixture.owner), capacity: 1 });
    await Room.create({ ...roomData(fixture.owner), city: 'Delhi', capacity: 6 });
    const result = await search({ city: 'Mumbai', capacity: '3' });
    assert.deepEqual(result.body.rooms.map(room => room._id), [large._id.toString()]);
    const boundary = await search({ city: 'Mumbai', capacity: '2' });
    assert.equal(boundary.body.rooms.length, 2);
    assert.equal((await search({ city: 'Mumbai', capacity: '7' })).body.rooms.length, 0);
});

test('city, guest capacity, and date availability are all applied together', async () => {
    const available = await Room.create({ ...roomData(fixture.owner), capacity: 3 });
    await Room.create({ ...roomData(fixture.owner), capacity: 1 });
    await Room.create({ ...roomData(fixture.owner), city: 'Delhi', capacity: 3 });
    await reserveFixtureRoom();
    const result = await search({ city: 'Mumbai', capacity: '2', checkIn: relativeDate(10), checkOut: relativeDate(12) });
    assert.deepEqual(result.body.rooms.map(room => room._id), [available._id.toString()]);
});

test('search excludes overlapping confirmed stays and allows adjacent stays', async () => {
    await reserveFixtureRoom();
    for (const [start, end] of [[10, 12], [9, 11], [11, 13], [9, 13], [10, 11]]) {
        const result = await search({ checkIn: relativeDate(start), checkOut: relativeDate(end) });
        assert.equal(result.body.rooms.length, 0);
    }
    for (const [start, end] of [[8, 10], [12, 14]]) {
        const result = await search({ checkIn: relativeDate(start), checkOut: relativeDate(end) });
        assert.equal(result.body.rooms.length, 1);
    }
});

test('cancelled reservations do not hide rooms from date-filtered search', async () => {
    await reserveFixtureRoom({ bookingStatus: 'Cancelled' });
    const result = await search({ checkIn: relativeDate(10), checkOut: relativeDate(12) });
    assert.equal(result.body.rooms.length, 1);
});

test('invalid or incomplete search filters return clear validation errors', async () => {
    for (const filters of [
        { city: ' ' }, { capacity: '0' }, { capacity: '-1' }, { capacity: '1.5' },
        { capacity: 'NaN' }, { capacity: String(Number.MAX_SAFE_INTEGER + 1) },
        { checkIn: relativeDate(10) }, { checkOut: relativeDate(12) },
        { checkIn: relativeDate(10), checkOut: relativeDate(10) },
        { checkIn: relativeDate(12), checkOut: relativeDate(10) },
        { checkIn: relativeDate(-1), checkOut: relativeDate(1) },
        { checkIn: '2030-02-30', checkOut: relativeDate(12) }
    ]) {
        const result = await search(filters);
        assert.equal(result.status, 400);
        assert.equal(result.body.success, false);
        assert.equal(typeof result.body.message, 'string');
    }
    assert.equal((await request('/api/rooms/all-rooms?capacity=2&capacity=3', { user: null })).status, 400);
});

test('session verification returns current MongoDB profile fields without credentials', async () => {
    await User.updateOne({ _id: fixture.customer._id }, { $set: { username: 'Updated customer', role: 'hotelOwner' } });
    const result = await request('/api/get-user');
    assert.equal(result.body.user.id, fixture.customer._id.toString());
    assert.equal(result.body.user.username, 'Updated customer');
    assert.equal(result.body.user.role, 'hotelOwner');
    assert.equal(result.body.user.password, undefined);
    assert.equal(result.body.userData.name, 'Updated customer');
});

test('owner dashboard rejects visitors and customers, even if a customer owns legacy room data', async () => {
    await Room.create(roomData(fixture.customer));
    assert.equal((await request('/api/bookings/dashboard-stats', { user: null })).status, 401);
    assert.equal((await request('/api/bookings/dashboard-stats')).status, 403);
    assert.equal((await request('/api/bookings/dashboard-stats', { user: fixture.owner })).status, 200);
});

test('deleted accounts cannot use any existing authenticated endpoint', async () => {
    await User.deleteOne({ _id: fixture.customer._id });
    for (const [route, method, body] of [
        ['/api/get-user', 'GET'], ['/api/bookings/my-bookings', 'GET'],
        ['/api/bookings/create', 'POST', bookingData()], ['/api/become-owner', 'POST', {}]
    ]) {
        assert.equal((await request(route, { method, body })).status, 401);
    }
    assert.equal(await Booking.countDocuments(), 0);
    assert.equal((await request('/api/rooms/all-rooms', { user: null })).status, 200);
});

test('expired and malformed signed tokens cannot authenticate', async () => {
    for (const claims of [{ id: fixture.customer._id.toString(), exp: 1 }, { id: 'invalid' }, { role: 'hotelOwner' }]) {
        const token = jwt.sign(claims, testSecret);
        assert.equal((await request('/api/get-user', { token })).status, 401);
    }
    const forgedRole = jwt.sign({ id: fixture.customer._id.toString(), role: 'hotelOwner' }, testSecret);
    assert.equal((await request('/api/bookings/dashboard-stats', { token: forgedRole })).status, 403);
});

test('role changes and owner account deletion are enforced with the original token', async () => {
    await User.updateOne({ _id: fixture.owner._id }, { $set: { role: 'user' } });
    assert.equal((await request('/api/bookings/dashboard-stats', { user: fixture.owner })).status, 403);
    assert.equal((await request('/api/rooms/my-rooms', { user: fixture.owner })).status, 403);
    assert.equal((await request('/api/get-user', { user: fixture.owner })).body.user.role, 'user');
    await User.deleteOne({ _id: fixture.owner._id });
    assert.equal((await request('/api/bookings/dashboard-stats', { user: fixture.owner })).status, 401);
});

test('a database outage during verification is a server error rather than an invalid-token response', async t => {
    t.mock.method(User, 'findById', () => ({ select: async () => { throw new Error('Simulated outage'); } }));
    assert.equal((await request('/api/get-user')).status, 500);
});

test('customers and owners can register, log in, and receive the correct account role', async () => {
    for (const [index, role] of ['user', 'hotelOwner'].entries()) {
        const body = { username: 'New account', email: `signup-${index}@example.com`, password: 'valid-password', role };
        const signup = await request('/api/signup', { method: 'POST', user: null, body });
        assert.equal(signup.status, 201);
        assert.equal(signup.body.user.role, role);
        assert.equal(signup.body.user.password, undefined);
        const login = await request('/api/login', { method: 'POST', user: null, body: { email: body.email, password: body.password } });
        assert.equal(login.body.user.role, role);
        const dashboard = await request('/api/bookings/dashboard-stats', { token: login.body.token });
        assert.equal(dashboard.status, role === 'hotelOwner' ? 200 : 403);
    }
    const invalid = await request('/api/signup', {
        method: 'POST', user: null, body: { username: 'Invalid role', email: 'admin@example.com', password: 'valid-password', role: 'admin' }
    });
    assert.equal(invalid.status, 400);
    assert.equal(await User.exists({ email: 'admin@example.com' }), null);
});

test('an existing customer can become an owner while retaining reservations and identity', async () => {
    const booked = await createBooking();
    const promoted = await request('/api/become-owner', { method: 'POST', body: { role: 'admin', userId: fixture.otherOwner._id } });
    assert.equal(promoted.body.user.id, fixture.customer._id.toString());
    assert.equal(promoted.body.user.role, 'hotelOwner');
    assert.equal((await User.findById(fixture.otherOwner._id)).role, 'hotelOwner');
    assert.equal((await request('/api/bookings/my-bookings')).body.bookings[0]._id, booked.body.bookingId);
    assert.equal((await request('/api/bookings/dashboard-stats')).status, 200);
    assert.equal((await request('/api/become-owner', { method: 'POST', body: {} })).body.user.role, 'hotelOwner');
    assert.equal((await request('/api/become-owner', { method: 'POST', body: {}, user: null })).status, 401);
});

test('bookings capture original room details and owner independently of submitted snapshots', async () => {
    const result = await createBooking(bookingData({ ownerId: fixture.otherOwner._id, roomSnapshot: { name: 'Forged', price: 1 } }));
    const booking = await Booking.findById(result.body.bookingId);
    assert.equal(booking.ownerId.toString(), fixture.owner._id.toString());
    assert.equal(booking.roomSnapshot.name, 'Deluxe');
    assert.equal(booking.roomSnapshot.price, 5000);
    await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: { ...roomData(fixture.owner), name: 'Renamed room', address: 'New address', price: 6500 }
    });
    const history = (await request('/api/bookings/my-bookings')).body.bookings[0];
    assert.equal(history.roomId.name, 'Renamed room');
    assert.equal(history.roomSnapshot.name, 'Deluxe');
    assert.equal(history.roomSnapshot.address, 'Test Address');
    assert.equal(history.totalPrice, 10000);
});

test('removing a booked room preserves customer history and owner dashboard totals', async () => {
    await createBooking();
    const before = (await request('/api/bookings/dashboard-stats', { user: fixture.owner })).body.data.stats;
    assert.equal((await request(`/api/rooms/delete/${fixture.room._id}`, { method: 'DELETE', user: fixture.owner })).body.success, true);
    assert.equal((await search({})).body.rooms.length, 0);
    assert.equal((await request('/api/rooms/my-rooms', { user: fixture.owner })).body.rooms.length, 0);
    assert.equal((await request(`/api/rooms/edit/${fixture.room._id}`, { user: fixture.owner })).status, 404);
    assert.equal((await createBooking()).status, 404);
    const history = (await request('/api/bookings/my-bookings')).body.bookings[0];
    assert.equal(history.roomId.isDeleted, true);
    assert.equal(history.roomSnapshot.name, 'Deluxe');
    const dashboard = (await request('/api/bookings/dashboard-stats', { user: fixture.owner })).body.data;
    assert.deepEqual(dashboard.stats, before);
    assert.equal(dashboard.recentBookings[0].roomSnapshot.name, 'Deluxe');
});

test('legacy bookings capture available room details before editing or removal', async () => {
    await reserveFixtureRoom();
    await request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: { ...roomData(fixture.owner), name: 'Updated room' }
    });
    assert.equal((await Booking.findOne()).roomSnapshot.name, 'Deluxe');
    await request(`/api/rooms/delete/${fixture.room._id}`, { method: 'DELETE', user: fixture.owner });
    const booking = await Booking.findOne();
    assert.equal(booking.roomSnapshot.name, 'Deluxe');
    assert.equal(booking.ownerId.toString(), fixture.owner._id.toString());
});

test('a room image referenced by booking history is retained during replacement', async t => {
    const hosting = mockImageHosting(t);
    await Room.updateOne({ _id: fixture.room._id }, { $set: { imagePublicId: 'test/old' } });
    await reserveFixtureRoom();
    const result = await request(`/api/rooms/update/${fixture.room._id}`, { method: 'PUT', user: fixture.owner, body: imageForm() });
    assert.equal(result.body.success, true);
    assert.equal((await Booking.findOne()).roomSnapshot.image, fixture.room.image);
    assert.equal(hosting.destroy.mock.calls.length, 0);
    assert.equal((await Room.findById(fixture.room._id)).image, hosting.results[0].secure_url);
});

test('snapshots retain owner totals even if a room is physically deleted outside the app', async () => {
    await createBooking();
    await Room.deleteOne({ _id: fixture.room._id });
    const history = (await request('/api/bookings/my-bookings')).body.bookings[0];
    assert.equal(history.roomId, null);
    assert.equal(history.roomSnapshot.name, 'Deluxe');
    const dashboard = (await request('/api/bookings/dashboard-stats', { user: fixture.owner })).body.data;
    assert.equal(dashboard.stats.totalBookings, 1);
    assert.equal(dashboard.stats.totalRevenue, 0);
    assert.equal(dashboard.stats.bookingValue, 10000);
    assert.equal(dashboard.recentBookings[0].roomSnapshot.name, 'Deluxe');
});

test('existing orphaned legacy bookings remain readable without fabricated details', async () => {
    await reserveFixtureRoom();
    await Room.deleteOne({ _id: fixture.room._id });
    const result = await request('/api/bookings/my-bookings');
    assert.equal(result.body.success, true);
    assert.equal(result.body.bookings[0].roomId, null);
    assert.equal(result.body.bookings[0].totalPrice, 10000);
});

test('historical owner snapshots cannot be reassigned by later room ownership changes', async () => {
    await createBooking();
    await Room.updateOne({ _id: fixture.room._id }, { $set: { ownerId: fixture.otherOwner._id } });
    assert.equal((await request('/api/bookings/dashboard-stats', { user: fixture.owner })).body.data.stats.totalBookings, 1);
    assert.equal((await request('/api/bookings/dashboard-stats', { user: fixture.otherOwner })).body.data.stats.totalBookings, 0);
});

test('a history backfill failure rolls back room removal', async t => {
    await reserveFixtureRoom();
    t.mock.method(Booking, 'updateMany', () => { throw new Error('Simulated backfill failure'); });
    assert.equal((await request(`/api/rooms/delete/${fixture.room._id}`, { method: 'DELETE', user: fixture.owner })).status, 500);
    assert.equal((await Room.findById(fixture.room._id).select('+isDeleted')).isDeleted, false);
    assert.equal((await Booking.findOne()).roomSnapshot, undefined);
});

test('a deleted customer remains readable in owner booking history', async () => {
    await createBooking();
    await User.deleteOne({ _id: fixture.customer._id });
    const dashboard = (await request('/api/bookings/dashboard-stats', { user: fixture.owner })).body.data;
    assert.equal(dashboard.recentBookings[0].userId, null);
    assert.equal(dashboard.recentBookings[0].roomSnapshot.name, 'Deluxe');
});

const manageBooking = (id, action, options = {}) => request(`/api/bookings/${id}/${action}`, {
    method: 'POST', body: {}, ...options
});
const ownerStats = async () => (await request('/api/bookings/dashboard-stats', { user: fixture.owner })).body.data.stats;

test('only the listing owner can record payment and the amount cannot be changed', async () => {
    const { bookingId } = (await createBooking()).body;
    assert.equal((await ownerStats()).totalRevenue, 0);
    assert.equal((await ownerStats()).pendingPayments, 10000);
    assert.equal((await manageBooking(bookingId, 'mark-paid')).status, 403);
    assert.equal((await manageBooking(bookingId, 'mark-paid', { user: null })).status, 401);
    assert.equal((await manageBooking(bookingId, 'mark-paid', { user: fixture.otherOwner })).status, 404);
    const result = await manageBooking(bookingId, 'mark-paid', {
        user: fixture.owner, body: { totalPrice: 1, paidBy: fixture.otherOwner._id }
    });
    assert.equal(result.body.booking.paymentStatus, 'Completed');
    assert.equal(result.body.booking.totalPrice, 10000);
    assert.equal(result.body.booking.paidBy, fixture.owner._id.toString());
    assert.equal((await ownerStats()).totalRevenue, 10000);
    assert.equal((await ownerStats()).pendingPayments, 0);
    const repeated = await manageBooking(bookingId, 'mark-paid', { user: fixture.owner });
    assert.equal(repeated.body.booking.paidAt, result.body.booking.paidAt);
    assert.equal((await request('/api/bookings/my-bookings')).body.bookings[0].paymentStatus, 'Completed');
});

test('cancelling an unpaid booking retains history and releases its dates', async () => {
    const { bookingId } = (await createBooking()).body;
    const result = await manageBooking(bookingId, 'cancel');
    assert.equal(result.body.booking.bookingStatus, 'Cancelled');
    assert.equal(result.body.booking.paymentStatus, 'Pending');
    assert.equal(result.body.booking.cancelledBy, fixture.customer._id.toString());
    assert.equal((await ownerStats()).pendingPayments, 0);
    assert.equal((await request('/api/bookings/check', { method: 'POST', body: bookingData() })).body.success, true);
    assert.equal((await search({ checkIn: relativeDate(10), checkOut: relativeDate(12) })).body.rooms.length, 1);
    assert.equal((await manageBooking(bookingId, 'cancel')).body.booking.cancelledAt, result.body.booking.cancelledAt);
    assert.equal((await createBooking()).body.success, true);
    assert.equal(await Booking.countDocuments(), 2);
});

test('paid cancellation creates a refund liability until the owner confirms its return', async () => {
    const { bookingId } = (await createBooking()).body;
    await manageBooking(bookingId, 'mark-paid', { user: fixture.owner });
    assert.equal((await manageBooking(bookingId, 'refund', { user: fixture.owner })).status, 409);
    const cancelled = await manageBooking(bookingId, 'cancel');
    assert.equal(cancelled.body.booking.paymentStatus, 'RefundPending');
    assert.equal((await ownerStats()).totalRevenue, 0);
    assert.equal((await ownerStats()).refundsDue, 10000);
    assert.equal((await manageBooking(bookingId, 'refund')).status, 403);
    assert.equal((await manageBooking(bookingId, 'refund', { user: fixture.otherOwner })).status, 404);
    const refunded = await manageBooking(bookingId, 'refund', { user: fixture.owner });
    assert.equal(refunded.body.booking.paymentStatus, 'Refunded');
    assert.equal(refunded.body.booking.refundedBy, fixture.owner._id.toString());
    assert.equal((await ownerStats()).refundsDue, 0);
    assert.equal((await manageBooking(bookingId, 'refund', { user: fixture.owner })).body.booking.refundedAt, refunded.body.booking.refundedAt);
    assert.equal((await manageBooking(bookingId, 'cancel')).body.booking.paymentStatus, 'Refunded');
});

test('invalid payment transitions and amounts are rejected without changing records', async () => {
    const { bookingId } = (await createBooking()).body;
    await manageBooking(bookingId, 'cancel');
    assert.equal((await manageBooking(bookingId, 'mark-paid', { user: fixture.owner })).status, 409);
    assert.equal((await manageBooking(bookingId, 'refund', { user: fixture.owner })).status, 409);
    const invalid = await reserveFixtureRoom({ totalPrice: -100 });
    assert.equal((await manageBooking(invalid._id, 'mark-paid', { user: fixture.owner })).status, 409);
    await Booking.updateOne({ _id: invalid._id }, { $set: { bookingStatus: 'Cancelled', paymentStatus: 'Completed' } });
    assert.equal((await manageBooking(invalid._id, 'refund', { user: fixture.owner })).status, 409);
    assert.equal((await ownerStats()).totalRevenue, 0);
    assert.equal((await ownerStats()).refundsDue, 0);
});

test('cancellation requires the booking customer or its listing owner', async () => {
    const { bookingId } = (await createBooking()).body;
    assert.equal((await manageBooking(bookingId, 'cancel', { user: fixture.otherOwner, body: { userId: fixture.customer._id } })).status, 404);
    assert.equal((await manageBooking(bookingId, 'cancel', { user: null })).status, 401);
    assert.equal((await manageBooking(bookingId, 'cancel', { user: fixture.owner })).body.booking.cancelledBy, fixture.owner._id.toString());
    const personal = await request('/api/bookings/create', { method: 'POST', user: fixture.otherOwner, body: bookingData() });
    assert.equal((await manageBooking(personal.body.bookingId, 'mark-paid', { user: fixture.otherOwner })).status, 404);
    assert.equal((await manageBooking(personal.body.bookingId, 'cancel', { user: fixture.otherOwner })).body.success, true);
});

test('cancellations are allowed through check-in day but not after that day', async () => {
    const started = await reserveFixtureRoom({ checkInDate: relativeDate(-2), checkOutDate: relativeDate(0) });
    assert.equal((await manageBooking(started._id, 'cancel')).status, 409);
    assert.equal((await Booking.findById(started._id)).bookingStatus, 'Confirmed');
    const current = await createBooking(bookingData({ checkInDate: relativeDate(0), checkOutDate: relativeDate(1) }));
    assert.equal((await manageBooking(current.body.bookingId, 'cancel')).body.success, true);
});

test('concurrent payment and cancellation cannot lose a received payment or refund liability', async () => {
    const { bookingId } = (await createBooking()).body;
    const [paid, cancelled] = await Promise.all([
        manageBooking(bookingId, 'mark-paid', { user: fixture.owner }), manageBooking(bookingId, 'cancel')
    ]);
    assert.equal(cancelled.status, 200);
    assert.ok([200, 409].includes(paid.status));
    const booking = await Booking.findById(bookingId);
    assert.equal(booking.bookingStatus, 'Cancelled');
    assert.equal(booking.paymentStatus, paid.body.success ? 'RefundPending' : 'Pending');
    const stats = await ownerStats();
    assert.equal(stats.totalRevenue, 0);
    assert.equal(stats.pendingPayments, 0);
    assert.equal(stats.refundsDue, paid.body.success ? 10000 : 0);
});

test('simultaneous repeated payment requests record one payment timestamp and one revenue amount', async () => {
    const { bookingId } = (await createBooking()).body;
    const results = await Promise.all(Array.from({ length: 8 }, () => manageBooking(bookingId, 'mark-paid', { user: fixture.owner })));
    assert.ok(results.every(result => result.body.success));
    assert.equal(new Set(results.map(result => result.body.booking.paidAt)).size, 1);
    assert.equal((await ownerStats()).totalRevenue, 10000);
    assert.equal(await Booking.countDocuments(), 1);
});

test('booking history can still be paid, cancelled, and refunded after listing removal', async () => {
    const { bookingId } = (await createBooking()).body;
    await request(`/api/rooms/delete/${fixture.room._id}`, { method: 'DELETE', user: fixture.owner });
    assert.equal((await manageBooking(bookingId, 'mark-paid', { user: fixture.owner })).body.success, true);
    assert.equal((await ownerStats()).totalRevenue, 10000);
    await manageBooking(bookingId, 'cancel');
    await manageBooking(bookingId, 'refund', { user: fixture.owner });
    const history = (await request('/api/bookings/my-bookings')).body.bookings[0];
    assert.equal(history.roomId.isDeleted, true);
    assert.equal(history.paymentStatus, 'Refunded');
    assert.equal(history.roomSnapshot.name, 'Deluxe');
});

test('revenue excludes pending and cancelled bookings and tracks refunds separately', async () => {
    for (const [bookingStatus, paymentStatus, totalPrice] of [
        ['Confirmed', 'Completed', 200], ['Confirmed', 'Pending', 300],
        ['Cancelled', 'Pending', 400], ['Cancelled', 'RefundPending', 500],
        ['Cancelled', 'Completed', 600], ['Cancelled', 'Refunded', 700]
    ]) await reserveFixtureRoom({ bookingStatus, paymentStatus, totalPrice });
    const stats = await ownerStats();
    assert.equal(stats.totalBookings, 6);
    assert.equal(stats.bookingValue, 2700);
    assert.equal(stats.totalRevenue, 200);
    assert.equal(stats.pendingPayments, 300);
    assert.equal(stats.refundsDue, 1100);
});

test('legacy paid cancellations can be refunded without a data migration', async () => {
    const booking = await reserveFixtureRoom({ bookingStatus: 'Cancelled', paymentStatus: 'Completed' });
    assert.equal((await ownerStats()).totalRevenue, 0);
    assert.equal((await ownerStats()).refundsDue, 10000);
    assert.equal((await manageBooking(booking._id, 'refund', { user: fixture.owner })).body.booking.paymentStatus, 'Refunded');
    assert.equal((await ownerStats()).refundsDue, 0);
});

test('owners can page through older bookings and manage records beyond the recent five', async () => {
    for (let index = 0; index < 12; index++) await reserveFixtureRoom();
    const first = await request('/api/bookings/owner-bookings?page=1&limit=5', { user: fixture.owner });
    const second = await request('/api/bookings/owner-bookings?page=2&limit=5', { user: fixture.owner });
    const third = await request('/api/bookings/owner-bookings?page=3&limit=5', { user: fixture.owner });
    assert.equal(first.body.bookings.length, 5);
    assert.equal(third.body.bookings.length, 2);
    assert.equal(first.body.pagination.total, 12);
    assert.equal(first.body.pagination.pages, 3);
    assert.equal(new Set([...first.body.bookings, ...second.body.bookings, ...third.body.bookings].map(booking => booking._id)).size, 12);
    assert.equal((await manageBooking(third.body.bookings[0]._id, 'mark-paid', { user: fixture.owner })).body.success, true);
    assert.equal((await ownerStats()).totalRevenue, 10000);
    assert.equal((await request('/api/bookings/owner-bookings')).status, 403);
    assert.equal((await request('/api/bookings/owner-bookings', { user: null })).status, 401);
    assert.equal((await request('/api/bookings/owner-bookings', { user: fixture.otherOwner })).body.pagination.total, 0);
});

test('invalid IDs, missing bookings, and invalid pagination are rejected', async () => {
    for (const action of ['cancel', 'mark-paid', 'refund']) {
        assert.equal((await manageBooking('invalid', action, { user: fixture.owner })).status, 400);
        assert.equal((await manageBooking(new mongoose.Types.ObjectId(), action, { user: fixture.owner })).status, 404);
    }
    for (const query of ['page=0', 'page=-1', 'page=x', 'limit=51', 'limit=0', 'page=2&page=3']) {
        assert.equal((await request(`/api/bookings/owner-bookings?${query}`, { user: fixture.owner })).status, 400);
    }
});

test('a failed payment update leaves payment status and revenue unchanged', async t => {
    const { bookingId } = (await createBooking()).body;
    t.mock.method(console, 'error', () => {});
    t.mock.method(Booking, 'findOneAndUpdate', () => { throw new Error('Simulated payment save failure'); });
    assert.equal((await manageBooking(bookingId, 'mark-paid', { user: fixture.owner })).status, 500);
    assert.equal((await Booking.findById(bookingId)).paymentStatus, 'Pending');
    assert.equal((await ownerStats()).totalRevenue, 0);
    t.mock.restoreAll();
    assert.equal((await manageBooking(bookingId, 'mark-paid', { user: fixture.owner })).body.success, true);
});

test('becoming an owner does not let a customer attest payment to another hotel', async () => {
    const { bookingId } = (await createBooking()).body;
    await request('/api/become-owner', { method: 'POST', body: {} });
    assert.equal((await manageBooking(bookingId, 'mark-paid')).status, 404);
    assert.equal((await manageBooking(bookingId, 'refund')).status, 404);
    assert.equal((await manageBooking(bookingId, 'cancel')).body.success, true);
});

const galleryForm = (files, fields = roomData(fixture.owner), order) => {
    const form = imageForm({ fields, image: false });
    files.forEach((bytes, index) => form.append('images', new Blob([bytes], { type: 'image/png' }), `photo-${index}.png`));
    if (order !== undefined) form.append('imageOrder', JSON.stringify(order));
    return form;
};

test('room numeric validation rejects bad values before hosting or updating', async t => {
    const hosting = mockImageHosting(t);
    t.mock.method(console, 'log', () => {});
    for (const patch of [{ price: 0 }, { price: -1 }, { price: 'Infinity' }, { price: '1.234' },
        { capacity: 0 }, { capacity: -1 }, { capacity: 1.5 }, { capacity: 'true' }]) {
        const fields = { ...roomData(fixture.owner), ...patch };
        assert.equal((await request('/api/rooms/add-room', { method: 'POST', user: fixture.owner, body: imageForm({ fields }) })).status, 400);
        assert.equal((await request(`/api/rooms/update/${fixture.room._id}`, { method: 'PUT', user: fixture.owner, body: fields })).status, 400);
    }
    for (const price of [null, true, [], {}]) {
        assert.equal((await request(`/api/rooms/update/${fixture.room._id}`, {
            method: 'PUT', user: fixture.owner, body: { ...roomData(fixture.owner), price }
        })).status, 400);
    }
    assert.equal(hosting.upload.mock.calls.length, 0);
    assert.equal((await Room.findById(fixture.room._id)).price, 5000);
    assert.equal(await Room.countDocuments(), 1);
});

test('decimal room prices calculate exact booking totals in currency units', async () => {
    const room = await Room.create({ ...roomData(fixture.owner), price: 0.1 });
    const booked = await createBooking(bookingData({ roomId: room._id.toString(), checkOutDate: relativeDate(13) }));
    assert.equal(booked.body.totalPrice, 0.3);
});

test('amenities clear to an empty array and valid values are trimmed and deduplicated', async () => {
    const update = amenities => request(`/api/rooms/update/${fixture.room._id}`, {
        method: 'PUT', user: fixture.owner, body: { ...roomData(fixture.owner), amenities }
    });
    for (const amenities of [undefined, null, [], '', [' ', '']]) {
        assert.equal((await update(amenities)).body.success, true);
        assert.deepEqual((await Room.findById(fixture.room._id)).amenities, []);
    }
    assert.equal((await update([' Free WiFi ', 'AC', 'AC'])).body.success, true);
    assert.deepEqual((await Room.findById(fixture.room._id)).amenities, ['Free WiFi', 'AC']);
    assert.equal((await update([{}])).status, 400);
});

test('signup normalizes names and emails and case-insensitive login preserves identity', async () => {
    const body = { username: '  New customer  ', email: '  New.Customer+tag@Example.COM  ', password: 'valid-password' };
    const registered = await request('/api/signup', { user: null, method: 'POST', body });
    assert.equal(registered.status, 201);
    assert.equal(registered.body.user.username, 'New customer');
    assert.equal(registered.body.user.email, 'new.customer+tag@example.com');
    const loggedIn = await request('/api/login', { user: null, method: 'POST', body: { email: ' NEW.CUSTOMER+TAG@example.com ', password: body.password } });
    assert.equal(loggedIn.body.user.id, registered.body.user.id);
    assert.equal((await User.findById(registered.body.user.id)).password, undefined);
    const duplicate = await request('/api/signup', { user: null, method: 'POST', body: { ...body, email: 'new.customer+tag@EXAMPLE.COM', role: 'hotelOwner' } });
    assert.equal(duplicate.status, 409);
    assert.equal((await User.findById(registered.body.user.id)).role, 'user');
});

test('malformed account inputs return validation errors without database queries', async t => {
    const find = t.mock.method(User, 'find', () => { throw new Error('Unexpected login query'); });
    const findOne = t.mock.method(User, 'findOne', () => { throw new Error('Unexpected signup query'); });
    const base = { username: 'Account', email: 'valid@example.com', password: 'valid-password' };
    for (const patch of [{ email: {} }, { email: ['valid@example.com'] }, { email: 42 }, { email: 'a@' },
        { email: 'a@@example.com' }, { email: 'a..b@example.com' }, { email: 'a@-example.com' },
        { password: null }, { password: {} }, { password: 'short' }, { password: 'x'.repeat(73) }, { password: '🔒'.repeat(19) }]) {
        for (const route of ['/api/signup', '/api/login']) {
            assert.equal((await request(route, { user: null, method: 'POST', body: { ...base, ...patch } })).status, 400);
        }
    }
    assert.equal((await request('/api/signup', { user: null, method: 'POST', body: { ...base, username: ' ' } })).status, 400);
    assert.equal(find.mock.calls.length, 0);
    assert.equal(findOne.mock.calls.length, 0);
});

test('concurrent case-variant registrations create only one account', async () => {
    const base = { username: 'Concurrent', password: 'valid-password' };
    const results = await Promise.all(['Same@Example.com', 'same@example.COM'].map(email => request('/api/signup', {
        user: null, method: 'POST', body: { ...base, email }
    })));
    assert.equal(results.filter(result => result.status === 201).length, 1);
    assert.equal(results.filter(result => result.status === 409).length, 1);
    assert.equal(await User.countDocuments({ email: 'same@example.com' }), 1);
});

test('legacy email casing remains usable and ambiguous legacy identities are not merged', async () => {
    const password = await bcrypt.hash('valid-password', 10);
    const legacy = await User.collection.insertOne({ username: 'Legacy', email: ' Legacy+tag@Example.COM ', password, role: 'hotelOwner' });
    const login = await request('/api/login', { user: null, method: 'POST', body: { email: 'legacy+TAG@example.com', password: 'valid-password' } });
    assert.equal(login.body.user.id, legacy.insertedId.toString());
    assert.equal(login.body.user.role, 'hotelOwner');
    await User.collection.insertMany([
        { username: 'First', email: 'duplicate@example.com', password, role: 'user' },
        { username: 'Second', email: 'DUPLICATE@example.com', password, role: 'hotelOwner' }
    ]);
    const ambiguous = await request('/api/login', { user: null, method: 'POST', body: { email: 'duplicate@example.com', password: 'valid-password' } });
    assert.equal(ambiguous.status, 409);
    assert.equal(ambiguous.body.token, undefined);
});

test('four selected photos are saved with the cover and private hosting IDs', async t => {
    const hosting = mockImageHosting(t);
    const result = await request('/api/rooms/add-room', { user: fixture.owner, method: 'POST', body: galleryForm(Array(4).fill(pngImage)) });
    assert.equal(result.body.success, true);
    const urls = hosting.results.map(image => image.secure_url);
    const room = await Room.findOne({ image: urls[0] }).select('+imagePublicId +imagePublicIds');
    assert.deepEqual(room.images, urls);
    assert.deepEqual(room.imagePublicIds, hosting.results.map(image => image.public_id));
    assert.equal(room.image, urls[0]);
    const published = (await request(`/api/rooms/${room._id}`, { user: null })).body.room;
    assert.deepEqual(published.images, urls);
    assert.equal(published.imagePublicIds, undefined);
});

test('gallery edits retain, replace, remove, and order photos without losing their hosting IDs', async t => {
    const hosting = mockImageHosting(t);
    await request('/api/rooms/add-room', { user: fixture.owner, method: 'POST', body: galleryForm(Array(4).fill(pngImage)) });
    const urls = hosting.results.map(image => image.secure_url);
    const room = await Room.findOne({ image: urls[0] });
    const order = [{ upload: 0 }, { url: urls[1] }, { upload: 1 }, { url: urls[3] }];
    const edited = await request(`/api/rooms/update/${room._id}`, { user: fixture.owner, method: 'PUT', body: galleryForm([pngImage, pngImage], roomData(fixture.owner), order) });
    assert.equal(edited.body.success, true);
    const expected = [hosting.results[4].secure_url, urls[1], hosting.results[5].secure_url, urls[3]];
    assert.deepEqual((await Room.findById(room._id)).images, expected);
    assert.deepEqual(hosting.destroy.mock.calls.map(call => call.arguments[0]).sort(), ['test/new-1', 'test/new-3']);
    const legacyEdit = await request(`/api/rooms/update/${room._id}`, { user: fixture.owner, method: 'PUT', body: imageForm() });
    assert.equal(legacyEdit.body.success, true);
    assert.deepEqual((await Room.findById(room._id)).images.slice(1), expected.slice(1));
    const removed = await request(`/api/rooms/update/${room._id}`, { user: fixture.owner, method: 'PUT',
        body: galleryForm([], roomData(fixture.owner), [{ url: urls[3] }]) });
    assert.equal(removed.body.success, true);
    assert.deepEqual((await Room.findById(room._id)).images, [urls[3]]);
});

test('gallery validation rejects extra files, foreign URLs, duplicate entries, and unreferenced uploads', async t => {
    const hosting = mockImageHosting(t);
    assert.equal((await request('/api/rooms/add-room', { user: fixture.owner, method: 'POST', body: galleryForm(Array(5).fill(pngImage)) })).status, 400);
    for (const order of [[], [{ url: 'https://foreign.example/image.png' }], [{ url: fixture.room.image }, { url: fixture.room.image }], [{ upload: 1 }]]) {
        assert.equal((await request(`/api/rooms/update/${fixture.room._id}`, { user: fixture.owner, method: 'PUT', body: galleryForm([], roomData(fixture.owner), order) })).status, 400);
    }
    assert.equal((await request(`/api/rooms/update/${fixture.room._id}`, { user: fixture.owner, method: 'PUT',
        body: galleryForm([pngImage], roomData(fixture.owner), [{ url: fixture.room.image }]) })).status, 400);
    assert.equal(hosting.upload.mock.calls.length, 0);
});

test('partial gallery upload failure cleans completed uploads without saving a room', async t => {
    const hosting = mockImageHosting(t, { failAt: 2 });
    t.mock.method(console, 'log', () => {});
    const result = await request('/api/rooms/add-room', { user: fixture.owner, method: 'POST', body: galleryForm([pngImage, pngImage, pngImage]) });
    assert.equal(result.status, 500);
    assert.equal(await Room.countDocuments(), 1);
    assert.equal(hosting.destroy.mock.calls.length, 1);
    assert.equal(hosting.destroy.mock.calls[0].arguments[0], 'test/new-1');
});

test('booking snapshots retain every original photo when the active gallery changes', async t => {
    const hosting = mockImageHosting(t);
    await request('/api/rooms/add-room', { user: fixture.owner, method: 'POST', body: galleryForm(Array(4).fill(pngImage)) });
    const urls = hosting.results.map(image => image.secure_url);
    const room = await Room.findOne({ image: urls[0] });
    const booked = await createBooking(bookingData({ roomId: room._id.toString() }));
    await request(`/api/rooms/update/${room._id}`, { user: fixture.owner, method: 'PUT', body: galleryForm([], roomData(fixture.owner), [{ url: urls[0] }]) });
    assert.deepEqual((await Booking.findById(booked.body.bookingId)).roomSnapshot.images, urls);
    assert.equal(hosting.destroy.mock.calls.length, 0);
});

test('booking addresses are available for legacy records and preserved in snapshots', async () => {
    await reserveFixtureRoom();
    const legacy = (await request('/api/bookings/my-bookings')).body.bookings[0];
    assert.equal(legacy.roomId.address, 'Test Address');
    await request(`/api/rooms/update/${fixture.room._id}`, { user: fixture.owner, method: 'PUT', body: { ...roomData(fixture.owner), address: 'Updated address' } });
    const history = (await request('/api/bookings/my-bookings')).body.bookings[0];
    assert.equal(history.roomSnapshot.address, 'Test Address');
    assert.equal(history.roomId.address, 'Updated address');
});

test('malformed room IDs return 404 rather than a server error', async () => {
    const publicView = await request('/api/rooms/not-a-room-id', { user: null });
    assert.equal(publicView.status, 404);
    assert.equal(publicView.body.success, false);
    for (const [route, method] of [
        ['/api/rooms/edit/not-a-room-id', 'GET'],
        ['/api/rooms/delete/not-a-room-id', 'DELETE']
    ]) {
        const response = await request(route, { user: fixture.owner, method });
        assert.equal(response.status, 404, route);
        assert.equal(response.body.success, false);
    }
    const update = await request('/api/rooms/update/not-a-room-id', {
        user: fixture.owner, method: 'PUT', body: imageForm({ image: false })
    });
    assert.equal(update.status, 404);
});

test('room city suggestions list each listed city once and skip removed rooms', async () => {
    await Room.create({ ...roomData(fixture.owner), city: 'Goa' });
    await Room.create({ ...roomData(fixture.owner), city: 'Udaipur', isDeleted: true });
    const response = await request('/api/rooms/cities', { user: null });
    assert.equal(response.status, 200);
    assert.ok(response.body.cities.includes('Goa'));
    assert.ok(!response.body.cities.includes('Udaipur'));
    assert.equal(new Set(response.body.cities).size, response.body.cities.length);
});

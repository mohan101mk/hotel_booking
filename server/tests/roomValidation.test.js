import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose from 'mongoose';
import Room from '../models/Room.js';
import { roomImageUrls, roomImageEditPayload } from '../../client/src/utils/roomImages.js';

test('room schema enforces valid currency prices and whole-number capacities', () => {
    const fields = { name: 'Room', description: 'Description', hotelName: 'Hotel', address: 'Address', city: 'Mumbai', image: 'https://example.com/room.png', price: 100, capacity: 2, ownerId: new mongoose.Types.ObjectId() };
    for (const price of [-1, 0, Infinity, 1.234]) assert.ok(new Room({ ...fields, price }).validateSync()?.errors.price);
    for (const capacity of [-1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) assert.ok(new Room({ ...fields, capacity }).validateSync()?.errors.capacity);
    assert.equal(new Room({ ...fields, price: 19.99, capacity: 1 }).validateSync(), undefined);
});

test('legacy covers and ordered galleries provide the correct public photos', () => {
    assert.deepEqual(roomImageUrls({ image: 'cover' }), ['cover']);
    assert.deepEqual(roomImageUrls({ image: 'cover', images: ['cover', 'second', 'second'] }), ['cover', 'second']);
});

test('the edit form includes all selected files while preserving retained photo positions', () => {
    const first = { name: 'replacement.png' }, third = { name: 'extra.png' };
    const payload = roomImageEditPayload(['cover', 'second', 'third', 'fourth'], { 1: first, 3: third }, { 4: true });
    assert.deepEqual(payload.files, [first, third]);
    assert.deepEqual(payload.order, [{ upload: 0 }, { url: 'second' }, { upload: 1 }]);
});

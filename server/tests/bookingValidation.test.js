import assert from 'node:assert/strict';
import { test } from 'node:test';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import { BookingError, getBookingToday, parseBookingDates } from '../utils/bookingValidation.js';

test('the India calendar day changes at 18:30 UTC, independently of the host timezone', () => {
    assert.equal(getBookingToday(new Date('2026-11-24T18:29:59.999Z')), '2026-11-24');
    assert.equal(getBookingToday(new Date('2026-11-24T18:30:00.000Z')), '2026-11-25');
    assert.equal(getBookingToday(new Date('2026-12-31T18:30:00.000Z')), '2027-01-01');
});

test('a check-in becomes past when India crosses midnight, even if UTC has not', () => {
    assert.doesNotThrow(() => parseBookingDates('2026-11-24', '2026-11-25', new Date('2026-11-24T18:29:59Z')));
    assert.throws(() => parseBookingDates('2026-11-24', '2026-11-25', new Date('2026-11-24T18:30:00Z')),
        error => error instanceof BookingError && error.status === 400 && /past/.test(error.message));
    assert.doesNotThrow(() => parseBookingDates('2026-11-25', '2026-11-26', new Date('2026-11-24T18:30:00Z')));
});

test('valid leap days and month boundaries preserve exact whole-night durations', () => {
    const now = new Date('2026-11-25T12:00:00Z');
    const leapStay = parseBookingDates('2028-02-28', '2028-03-01', now);
    assert.equal((leapStay.checkOut - leapStay.checkIn) / 86400000, 2);
    assert.equal(leapStay.checkIn.toISOString(), '2028-02-28T00:00:00.000Z');
    assert.doesNotThrow(() => parseBookingDates('2028-02-29', '2028-03-01', now));
    assert.throws(() => parseBookingDates('2027-02-29', '2027-03-01', now), BookingError);
});

test('booking schema rejects nonpositive and fractional guest counts', () => {
    const fields = {
        userId: new mongoose.Types.ObjectId(), roomId: new mongoose.Types.ObjectId(),
        checkInDate: '2030-01-10', checkOutDate: '2030-01-12', totalPrice: 5000
    };
    for (const guests of [undefined, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
        assert.ok(new Booking({ ...fields, guests }).validateSync()?.errors.guests);
    }
    assert.equal(new Booking({ ...fields, guests: 2 }).validateSync(), undefined);
});

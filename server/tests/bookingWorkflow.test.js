import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginDestination, bookingFormFromLocation } from '../../client/src/utils/navigation.js';
import { canCancelBooking, paymentLabel, mergeBookingUpdate } from '../../client/src/utils/bookingActions.js';

test('login returns customers and owners to supported local destinations', () => {
    const room = '/rooms/507f1f77bcf86cd799439011?checkIn=2030-01-10&checkOut=2030-01-12&capacity=2';
    assert.equal(loginDestination(room, 'user'), room);
    assert.equal(loginDestination('/owner/edit-room/507f1f77bcf86cd799439011', 'hotelOwner'), '/owner/edit-room/507f1f77bcf86cd799439011');
    assert.equal(loginDestination('/owner/bookings', 'user'), '/my-bookings');
    assert.equal(loginDestination(null, 'hotelOwner'), '/owner');
});

test('login rejects external, malformed, and unsupported return destinations', () => {
    for (const destination of ['https://example.com', '//example.com', '/\\example.com', '/unknown', '/login', '/rooms/invalid', '/\nrooms']) {
        assert.equal(loginDestination(destination, 'user'), '/my-bookings');
    }
});

test('booking selections survive the login round trip and override stale query selections', () => {
    const saved = { checkInDate: '2030-01-10', checkOutDate: '2030-01-12', guests: 2 };
    assert.deepEqual(bookingFormFromLocation({ search: '?capacity=1', state: { bookingForm: saved } }), saved);
    assert.deepEqual(bookingFormFromLocation({ search: '?checkIn=2030-01-10&checkOut=2030-01-12&capacity=2' }), saved);
    assert.deepEqual(bookingFormFromLocation({ search: '?checkIn=invalid&capacity=-1' }), { checkInDate: '', checkOutDate: '', guests: 1 });
});

test('payment labels distinguish due payments, cancellations, and refunds', () => {
    assert.equal(paymentLabel({ bookingStatus: 'Confirmed', paymentStatus: 'Pending' }), 'Pending');
    assert.equal(paymentLabel({ bookingStatus: 'Confirmed', paymentStatus: 'Completed' }), 'Paid');
    assert.equal(paymentLabel({ bookingStatus: 'Cancelled', paymentStatus: 'Pending' }), 'Not due');
    assert.equal(paymentLabel({ bookingStatus: 'Cancelled', paymentStatus: 'Completed' }), 'Refund due');
    assert.equal(paymentLabel({ bookingStatus: 'Cancelled', paymentStatus: 'RefundPending' }), 'Refund due');
    assert.equal(paymentLabel({ bookingStatus: 'Cancelled', paymentStatus: 'Refunded' }), 'Refunded');
});

test('cancellation controls respect the check-in day and confirmed status', () => {
    const booking = { bookingStatus: 'Confirmed', checkInDate: '2030-01-10T00:00:00Z' };
    assert.equal(canCancelBooking(booking, '2030-01-10'), true);
    assert.equal(canCancelBooking(booking, '2030-01-11'), false);
    assert.equal(canCancelBooking({ ...booking, bookingStatus: 'Cancelled' }, '2030-01-09'), false);
});

test('status updates preserve populated room details and booking snapshots', () => {
    const roomId = { name: 'Original room' }, roomSnapshot = { name: 'Booked room' };
    const merged = mergeBookingUpdate({ roomId, roomSnapshot, totalPrice: 10000 }, {
        roomId: 'raw-id', paymentStatus: 'RefundPending', bookingStatus: 'Cancelled'
    });
    assert.equal(merged.roomId, roomId);
    assert.equal(merged.roomSnapshot, roomSnapshot);
    assert.equal(merged.totalPrice, 10000);
    assert.equal(merged.paymentStatus, 'RefundPending');
});

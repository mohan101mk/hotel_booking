import { BookingError, parseBookingDates } from './bookingValidation.js';

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const parseRoomSearch = query => {
    const filter = { isDeleted: { $ne: true } };
    if (query.city !== undefined) {
        if (typeof query.city !== 'string' || !query.city.trim() || query.city.trim().length > 100) {
            throw new BookingError(400, 'Provide a valid city.');
        }
        filter.city = new RegExp(`^${escapeRegExp(query.city.trim())}$`, 'i');
    }
    if (query.capacity !== undefined) {
        if (typeof query.capacity !== 'string' || !/^[1-9]\d*$/.test(query.capacity)) {
            throw new BookingError(400, 'Guest capacity must be a positive whole number.');
        }
        const capacity = Number(query.capacity);
        if (!Number.isSafeInteger(capacity)) {
            throw new BookingError(400, 'Guest capacity must be a positive whole number.');
        }
        filter.capacity = { $gte: capacity };
    }
    const hasCheckIn = query.checkIn !== undefined;
    const hasCheckOut = query.checkOut !== undefined;
    if (hasCheckIn !== hasCheckOut) {
        throw new BookingError(400, 'Provide both check-in and check-out dates.');
    }
    const dates = hasCheckIn ? parseBookingDates(query.checkIn, query.checkOut) : null;
    return { filter, dates };
};

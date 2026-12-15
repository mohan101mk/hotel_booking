import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Room from '../models/Room.js';
import { BookingError } from './bookingValidation.js';

export const ownerBookingFilter = async userId => {
    const rooms = await Room.find({ ownerId: userId }).select('_id');
    return { $or: [
        { ownerId: new mongoose.Types.ObjectId(userId) },
        { ownerId: null, roomId: { $in: rooms.map(room => room._id) } }
    ] };
};

export const changeBooking = async ({ bookingId, userId, role, ownerOnly = false, transition }) => {
    if (!mongoose.isObjectIdOrHexString(bookingId)) throw new BookingError(400, 'Invalid booking ID.');
    if (ownerOnly && role !== 'hotelOwner') throw new BookingError(403, 'Access Denied. Owners Only.');
    const ownedBookings = role === 'hotelOwner' ? await ownerBookingFilter(userId) : null;
    const scope = ownerOnly ? ownedBookings : ownedBookings ? { $or: [{ userId }, ownedBookings] } : { userId };

    // Payment, cancellation, and refund all write the same booking. Competing
    // transactions retry and re-evaluate the latest state rather than overwrite it.
    return mongoose.connection.transaction(async session => {
        const booking = await Booking.findOne({ _id: bookingId, ...scope }).session(session);
        if (!booking) throw new BookingError(404, 'Booking not found.');
        const fields = transition(booking);
        if (!fields) return booking;
        if (ownerOnly && !booking.ownerId) fields.ownerId = userId;
        return Booking.findOneAndUpdate({ _id: bookingId, ...scope }, { $set: fields }, {
            new: true, runValidators: true, session
        });
    });
};

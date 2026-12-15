import Booking from "../models/Booking.js";
import Room from "../models/Room.js";
import mongoose from "mongoose";
import { BookingError, getBookingToday, parseBookingDates, validateGuestCount, validateGuestCapacity } from '../utils/bookingValidation.js';
import { snapshotRoom } from '../utils/bookingHistory.js';
import { ownerBookingFilter, changeBooking } from '../utils/bookingManagement.js';
import { validRoomPrice } from '../utils/roomValidation.js';


const calculateNights = (checkIn, checkOut) => {
    const oneDay = 24 * 60 * 60 * 1000; // milliseconds in one day
    return Math.ceil((checkOut - checkIn) / oneDay);
}

const overlappingBookingQuery = (roomId, checkIn, checkOut) => ({
    roomId,
    bookingStatus: 'Confirmed',
    checkInDate: { $lt: checkOut },
    checkOutDate: { $gt: checkIn }
});

const validateRoomId = (roomId) => {
    if (!mongoose.isObjectIdOrHexString(roomId)) {
        throw new BookingError(400, "Invalid room ID.");
    }
};


export const checkAvailability = async (req, res) => {
    try {

        const { roomId, checkInDate, checkOutDate, guests } = req.body || {};


        validateRoomId(roomId);
        const { checkIn, checkOut } = parseBookingDates(checkInDate, checkOutDate);
        // Keep date-only availability requests compatible with existing clients.
        if (guests !== undefined) validateGuestCount(guests);
        const room = await Room.findOne({ _id: roomId, isDeleted: { $ne: true } });
        if (!room) throw new BookingError(404, "Room not found.");
        if (guests !== undefined) validateGuestCapacity(guests, room.capacity);

        const overlappingBooking = await Booking.exists(overlappingBookingQuery(roomId, checkIn, checkOut));

        if (overlappingBooking) {
            return res.json({ success: false, message: "Room is unavailable for these dates." });
        }

        return res.json({
            success: true,
            message: "Room is available!",
            roomPrice: room.price
        });

    } catch (error) {
        if (error instanceof BookingError) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        console.error("Availability Check Error:", error);
        res.status(500).json({ success: false, message: "Server error during check." });
    }
}

// 2. API to Create Booking Record (Protected)
export const createBooking = async (req, res) => {
    try {
        const { roomId, checkInDate, checkOutDate, guests } = req.body || {};
        const userId = req.userId;
        validateRoomId(roomId);
        const { checkIn, checkOut } = parseBookingDates(checkInDate, checkOutDate);
        validateGuestCount(guests);

        const booking = await mongoose.connection.transaction(async (session) => {
            // A real write is necessary: snapshot reads alone allow concurrent overlapping bookings.
            // MongoDB retries a competing transaction after this room's first booking commits.
            const room = await Room.findOneAndUpdate(
                { _id: roomId, isDeleted: { $ne: true } },
                { $inc: { bookingVersion: 1 } },
                { new: true, session }
            );
            if (!room) throw new BookingError(404, "Room not found.");
            validateGuestCapacity(guests, room.capacity);

            const overlappingBooking = await Booking.exists(
                overlappingBookingQuery(roomId, checkIn, checkOut)
            ).session(session);
            if (overlappingBooking) {
                throw new BookingError(409, "Room is unavailable for these dates.");
            }

            const totalCents = calculateNights(checkIn, checkOut) * Math.round(room.price * 100);
            if (!validRoomPrice(room.price) || !Number.isSafeInteger(totalCents) || totalCents <= 0) {
                throw new BookingError(409, "This room does not have a valid booking price.");
            }
            const totalPrice = totalCents / 100;

            const newBooking = new Booking({
                userId,
                roomId,
                ownerId: room.ownerId,
                roomSnapshot: snapshotRoom(room),
                checkInDate: checkIn,
                checkOutDate: checkOut,
                guests,
                totalPrice,
                paymentStatus: 'Pending', // Keep the existing payment-pending flow.
            });
            await newBooking.save({ session });
            return newBooking;
        });

        res.json({ success: true, message: "Booking confirmed (Payment Pending)", bookingId: booking._id, totalPrice: booking.totalPrice });

    } catch (error) {
        if (error instanceof BookingError) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        console.error("Create Booking Error:", error);
        res.status(500).json({ success: false, message: "Server error during booking." });
    }
}

export const getMyBookings = async (req, res) => {
    try {

        const userId = req.userId;


        const bookings = await Booking.find({ userId })
            .sort({ createdAt: -1, _id: -1 })
            .populate({
                path: 'roomId',
                select: 'name price image hotelName address city +isDeleted'
            })
            .select('-__v -updatedAt'); // Exclude boilerplate fields

        res.json({ success: true, bookings });
    } catch (error) {
        console.error("Get Bookings Error:", error);
        res.status(500).json({ success: false, message: "Error fetching bookings." });
    }
}

export const getOwnerDashboardStats = async (req, res) => {
    try {
        const ownerMatch = await ownerBookingFilter(req.userId);


        const stats = await Booking.aggregate([

            { $match: ownerMatch },
            // Group and calculate totals
            {
                $group: {
                    _id: null,
                    totalBookings: { $sum: 1 },
                    bookingValue: { $sum: '$totalPrice' },
                    totalRevenue: { $sum: { $cond: [
                        { $and: [{ $eq: ['$bookingStatus', 'Confirmed'] }, { $eq: ['$paymentStatus', 'Completed'] }, { $gt: ['$totalPrice', 0] }] }, '$totalPrice', 0
                    ] } },
                    pendingPayments: { $sum: { $cond: [
                        { $and: [{ $eq: ['$bookingStatus', 'Confirmed'] }, { $eq: ['$paymentStatus', 'Pending'] }, { $gt: ['$totalPrice', 0] }] }, '$totalPrice', 0
                    ] } },
                    refundsDue: { $sum: { $cond: [
                        { $and: [{ $eq: ['$bookingStatus', 'Cancelled'] }, { $in: ['$paymentStatus', ['Completed', 'RefundPending']] }, { $gt: ['$totalPrice', 0] }] }, '$totalPrice', 0
                    ] } }
                }
            },
            // Project the results
            { $project: { _id: 0, totalBookings: 1, totalRevenue: 1, bookingValue: 1, pendingPayments: 1, refundsDue: 1 } }
        ]);


        const recentBookings = await Booking.find(ownerMatch)
            .sort({ createdAt: -1 }) // Newest first
            .limit(5)
            .populate('userId', 'username') // Get username for display
            .populate('roomId', 'name'); // Get room name for display

        const dashboardData = {
            stats: stats[0] || { totalBookings: 0, totalRevenue: 0, bookingValue: 0, pendingPayments: 0, refundsDue: 0 },
            recentBookings
        };

        res.json({ success: true, data: dashboardData });
    } catch (error) {
        console.error("Dashboard Stats Error:", error);
        res.status(500).json({ success: false, message: "Error fetching dashboard data." });
    }
}

const mutationResponse = (res, booking, message) => res.json({ success: true, booking, message });
const mutationError = (res, error) => {
    if (error instanceof BookingError) return res.status(error.status).json({ success: false, message: error.message });
    console.error('Booking update failed:', error);
    return res.status(500).json({ success: false, message: 'Could not update the booking. Please try again.' });
};

export const cancelBooking = async (req, res) => {
    try {
        const booking = await changeBooking({
            bookingId: req.params.id, userId: req.userId, role: req.user.role,
            transition: booking => {
                if (booking.bookingStatus === 'Cancelled') return null;
                if (booking.checkInDate.toISOString().slice(0, 10) < getBookingToday()) {
                    throw new BookingError(409, 'Bookings can only be cancelled before or on the check-in date.');
                }
                if (!['Pending', 'Completed'].includes(booking.paymentStatus)) {
                    throw new BookingError(409, 'This payment state does not allow cancellation.');
                }
                return {
                    bookingStatus: 'Cancelled', cancelledAt: new Date(), cancelledBy: req.userId,
                    paymentStatus: booking.paymentStatus === 'Completed' ? 'RefundPending' : 'Pending'
                };
            }
        });
        mutationResponse(res, booking, 'Booking cancelled. Any received payment must be refunded by the hotel.');
    } catch (error) { mutationError(res, error); }
};

export const recordPayment = async (req, res) => {
    try {
        const booking = await changeBooking({
            bookingId: req.params.id, userId: req.userId, role: req.user.role, ownerOnly: true,
            transition: booking => {
                if (booking.bookingStatus !== 'Confirmed') throw new BookingError(409, 'Cancelled bookings cannot receive payment.');
                if (!Number.isFinite(booking.totalPrice) || booking.totalPrice <= 0) {
                    throw new BookingError(409, 'This booking cannot be marked paid.');
                }
                if (booking.paymentStatus === 'Completed') return null;
                if (booking.paymentStatus !== 'Pending') throw new BookingError(409, 'This booking cannot be marked paid.');
                return { paymentStatus: 'Completed', paymentMethod: 'PayAtHotel', paidAt: new Date(), paidBy: req.userId };
            }
        });
        mutationResponse(res, booking, 'Payment received at the hotel has been recorded.');
    } catch (error) { mutationError(res, error); }
};

export const recordRefund = async (req, res) => {
    try {
        const booking = await changeBooking({
            bookingId: req.params.id, userId: req.userId, role: req.user.role, ownerOnly: true,
            transition: booking => {
                if (booking.bookingStatus !== 'Cancelled') throw new BookingError(409, 'Cancel the booking before recording a refund.');
                if (!Number.isFinite(booking.totalPrice) || booking.totalPrice <= 0) throw new BookingError(409, 'No valid payment amount is due for refund.');
                if (booking.paymentStatus === 'Refunded') return null;
                if (!['Completed', 'RefundPending'].includes(booking.paymentStatus)) throw new BookingError(409, 'No received payment is due for refund.');
                return { paymentStatus: 'Refunded', refundedAt: new Date(), refundedBy: req.userId };
            }
        });
        mutationResponse(res, booking, 'The payment returned to the customer has been recorded.');
    } catch (error) { mutationError(res, error); }
};

export const getOwnerBookings = async (req, res) => {
    try {
        const parseNumber = (value, fallback) => {
            if (value === undefined) return fallback;
            if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
                throw new BookingError(400, 'Provide valid page and limit values.');
            }
            return Number(value);
        };
        const page = parseNumber(req.query.page, 1), limit = parseNumber(req.query.limit, 20);
        if (limit > 50 || !Number.isSafeInteger((page - 1) * limit)) throw new BookingError(400, 'Page or limit is out of range; limit must be 50 or smaller.');
        const scope = await ownerBookingFilter(req.userId);
        const [bookings, total] = await Promise.all([
            Booking.find(scope).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit)
                .populate('userId', 'username').populate('roomId', 'name'),
            Booking.countDocuments(scope)
        ]);
        res.json({ success: true, bookings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    } catch (error) { mutationError(res, error); }
};

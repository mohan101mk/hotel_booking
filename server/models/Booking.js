import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    roomId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Room",
        required: true
    },
    // Optional for legacy bookings; new bookings capture their original owner and listing.
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    roomSnapshot: {
        type: new mongoose.Schema({
            name: String, hotelName: String, address: String, city: String,
            image: String, images: { type: [String], default: undefined }, price: Number
        }, { _id: false }),
        default: undefined
    },
    checkInDate: {
        type: Date,
        required: true
    },
    checkOutDate: {
        type: Date,
        required: true
    },
    guests: {
        type: Number,
        required: true,
        min: 1,
        validate: {
            validator: Number.isSafeInteger,
            message: 'Guests must be a positive whole number.'
        }
    },
    totalPrice: { // Calculated total price
        type: Number,
        required: true
    },
    paymentStatus: { // Since we skip Stripe
        type: String,
        enum: ['Pending', 'Completed', 'RefundPending', 'Refunded'],
        default: 'Pending'
    },
    bookingStatus: {
        type: String,
        enum: ['Confirmed', 'Cancelled'],
        default: 'Confirmed'
    },
    paymentMethod: { type: String, enum: ['PayAtHotel'], default: 'PayAtHotel' },
    paidAt: Date,
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelledAt: Date,
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    refundedAt: Date,
    refundedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

// Indexes for overlap checks, customer history and owner dashboards.
bookingSchema.index({ roomId: 1, bookingStatus: 1, checkInDate: 1, checkOutDate: 1 });
bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ ownerId: 1, createdAt: -1 });

const Booking = mongoose.model("Booking", bookingSchema);
export default Booking;

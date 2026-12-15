import mongoose from "mongoose";
import { validRoomPrice } from '../utils/roomValidation.js';

const roomSchema = new mongoose.Schema({
    // --- Basic Info ---
    name: { type: String, required: true }, // e.g. "Deluxe Sea View"
    description: { type: String, required: true },
    price: { type: Number, required: true, min: 0.01, validate: { validator: validRoomPrice, message: 'Price must be positive with at most two decimal places.' } },

    // --- Location Info (Formerly Hotel fields) ---
    hotelName: { type: String, required: true }, // e.g. "Roomin Resort"
    address: { type: String, required: true },
    city: { type: String, required: true },

    // --- Details ---
    capacity: { type: Number, required: true, min: 1, validate: { validator: Number.isSafeInteger, message: 'Capacity must be a positive whole number.' } },
    amenities: { type: [String], default: [] }, // ["Wifi", "AC"]

    // --- Images (We will handle this next) ---
    image: { type: String, required: true },
    imagePublicId: { type: String, select: false },
    images: { type: [String], default: undefined, validate: { validator: value => !value || (value.length <= 4 && value.every(url => typeof url === 'string' && url.length > 0)), message: 'A room supports up to four image URLs.' } },
    imagePublicIds: { type: [String], default: undefined, select: false },
    isDeleted: { type: Boolean, default: false, select: false },

    // --- Ownership ---
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    // Every booking transaction writes this room to serialize concurrent reservations.
    bookingVersion: { type: Number, default: 0, select: false }
}, { timestamps: true });

// Indexes for city search and owner listings.
roomSchema.index({ city: 1 });
roomSchema.index({ ownerId: 1 });

const Room = mongoose.model("Room", roomSchema);
export default Room;

import Room from "../models/Room.js";
import Booking from '../models/Booking.js';
import { BookingError } from '../utils/bookingValidation.js';
import { parseRoomSearch } from '../utils/roomSearch.js';
import { uploadRoomImages, removeRoomImage } from '../utils/roomImages.js';
import { storedRoomImages, planRoomImages, resolveRoomImages, roomImageFields } from '../utils/roomGallery.js';
import { parseRoomFields } from '../utils/roomValidation.js';
import mongoose from 'mongoose';
import { preserveLegacyBookings } from '../utils/bookingHistory.js';

const isValidId = id => mongoose.isObjectIdOrHexString(id);

// Validation problems are safe to show; anything else is logged and replaced with a generic message.
const sendRoomError = (res, error, context) => {
    if (error instanceof BookingError) return res.status(error.status).json({ success: false, message: error.message });
    if (error.name === 'ValidationError') return res.status(400).json({ success: false, message: error.message });
    console.error(`${context}:`, error);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
};



// 1. CREATE: Add New Room (Owner Only)
const addRoom = async (req, res) => {
    let uploadedImages = [];
    try {


        const files = req.imageFiles || [];
        if (!files.length) return res.status(400).json({ success: false, message: 'Please upload an image.' });
        const fields = parseRoomFields(req.body || {});
        const plan = planRoomImages({ order: req.body.imageOrder, fileCount: files.length });
        const placeholders = files.map((file, index) => ({ secure_url: `pending-upload-${index}` }));
        const newRoom = new Room({ ...fields, ...roomImageFields(resolveRoomImages(plan, placeholders)), ownerId: req.userId });

        await newRoom.validate();
        uploadedImages = await uploadRoomImages(files);
        newRoom.set(roomImageFields(resolveRoomImages(plan, uploadedImages)));
        await newRoom.save();
        res.json({ success: true, message: "Room Added Successfully!" });

    } catch (error) {
        for (const upload of uploadedImages) await removeRoomImage(upload.public_id);
        sendRoomError(res, error, 'Add room error');
    }
}

// 2. READ: Public search by city, guest capacity, and date availability.
const getAllRooms = async (req, res) => {
    try {
        const { filter, dates } = parseRoomSearch(req.query);
        if (dates) {
            const unavailableRoomIds = await Booking.distinct('roomId', {
                bookingStatus: 'Confirmed',
                checkInDate: { $lt: dates.checkOut },
                checkOutDate: { $gt: dates.checkIn }
            });
            filter._id = { $nin: unavailableRoomIds };
        }
        const rooms = await Room.find(filter);

        res.json({ success: true, rooms });
    } catch (error) {
        sendRoomError(res, error, 'Get all rooms error');
    }
}

// Cities that currently have at least one listed room, for search suggestions.
const getRoomCities = async (req, res) => {
    try {
        const cities = await Room.distinct('city', { isDeleted: { $ne: true } });
        res.json({ success: true, cities: [...new Set(cities.map(city => city.trim()).filter(Boolean))].sort() });
    } catch (error) {
        sendRoomError(res, error, 'Get room cities error');
    }
}

// 3. READ: Get Owner's Rooms (Dashboard List)
const getOwnerRooms = async (req, res) => {
    try {
        const rooms = await Room.find({ ownerId: req.userId, isDeleted: { $ne: true } });

        res.json({ success: true, rooms });
    } catch (error) {
        sendRoomError(res, error, 'Get owner rooms error');
    }
}

// 4. READ: Get Single Room by ID (Public Detail Page)
const getRoomById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidId(id)) return res.status(404).json({ success: false, message: "Room not found." });
        const room = await Room.findOne({ _id: id, isDeleted: { $ne: true } });

        if (!room) return res.status(404).json({ success: false, message: "Room not found." });

        res.json({ success: true, room });
    } catch (error) {
        sendRoomError(res, error, 'Get room error');
    }
}

// 5. READ: Get Single Room for Edit Form (Owner Check)
const getRoomForEdit = async (req, res) => {
    try {
        const roomId = req.params.id;
        if (!isValidId(roomId)) return res.status(404).json({ success: false, message: "Room not found for edit." });
        const room = await Room.findOne({ _id: roomId, ownerId: req.userId, isDeleted: { $ne: true } });

        if (!room) return res.status(404).json({ success: false, message: "Room not found for edit." });

        res.json({ success: true, room });
    } catch (error) {
        console.error('Get room for edit error:', error);
        res.status(500).json({ success: false, message: "Error fetching room data for edit." });
    }
}


// 6. UPDATE: Update Room Data (Owner Only)
const updateRoom = async (req, res) => {
    let uploadedImages = [];
    try {
        const roomId = req.params.id;
        if (!isValidId(roomId)) return res.status(404).json({ success: false, message: 'Room not found for update.' });
        const scope = { _id: roomId, ownerId: req.userId, isDeleted: { $ne: true } };
        const existingRoom = await Room.findOne(scope).select('+imagePublicId +imagePublicIds');
        if (!existingRoom) return res.status(404).json({ success: false, message: 'Room not found for update.' });
        const files = req.imageFiles || [];
        const existingPhotos = storedRoomImages(existingRoom);
        const plan = planRoomImages({
            order: req.body.imageOrder, existing: existingPhotos, fileCount: files.length,
            legacyCoverOnly: Boolean(req.files?.image?.length && !req.files?.images?.length)
        });
        const placeholders = files.map((file, index) => ({ secure_url: `pending-upload-${index}` }));
        const updateData = { ...parseRoomFields(req.body || {}), ...roomImageFields(resolveRoomImages(plan, placeholders)) };

        existingRoom.set(updateData);
        await existingRoom.validate();
        uploadedImages = await uploadRoomImages(files);
        const nextPhotos = resolveRoomImages(plan, uploadedImages);
        Object.assign(updateData, roomImageFields(nextPhotos));

        const previousRoom = await mongoose.connection.transaction(async session => {
            const room = await Room.findOneAndUpdate(scope, updateData, {
                new: false, runValidators: true, session
            }).select('+imagePublicId +imagePublicIds');
            if (!room) throw new BookingError(404, 'Room not found for update.');
            const previousPhotos = storedRoomImages(room);
            for (const entry of plan.filter(item => item.retained)) {
                if (!previousPhotos.some(photo => photo.url === entry.retained.url && photo.publicId === entry.retained.publicId)) {
                    throw new BookingError(409, 'Room images changed. Reload the room before editing.');
                }
            }
            await preserveLegacyBookings(room, session);
            return room;
        });

        const retainedUrls = new Set(nextPhotos.map(photo => photo.url));
        for (const photo of storedRoomImages(previousRoom)) {
            if (!retainedUrls.has(photo.url)) await removeRoomImage(photo.publicId, photo.url);
        }

        res.json({ success: true, message: "Room updated successfully!" });
    } catch (error) {
        for (const upload of uploadedImages) await removeRoomImage(upload.public_id);
        sendRoomError(res, error, 'Update room error');
    }
}

// 7. DELETE: Delete Room by ID (Owner Only)
const deleteRoom = async (req, res) => {
    try {
        const roomId = req.params.id;
        if (!isValidId(roomId)) return res.status(404).json({ success: false, message: 'Room not found for removal.' });

        await mongoose.connection.transaction(async session => {
            const room = await Room.findOneAndUpdate(
                { _id: roomId, ownerId: req.userId, isDeleted: { $ne: true } },
                { $set: { isDeleted: true } }, { new: false, session }
            );
            if (!room) throw new BookingError(404, 'Room not found for removal.');
            await preserveLegacyBookings(room, session);
        });
        res.json({ success: true, message: 'Room removed from listings. Existing bookings are preserved.' });
    } catch (error) {
        sendRoomError(res, error, 'Delete room error');
    }
}


// Consolidated Export
export {
    addRoom,
    getAllRooms,
    getRoomCities,
    getOwnerRooms,
    getRoomById,
    deleteRoom,
    getRoomForEdit,
    updateRoom,
};

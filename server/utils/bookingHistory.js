import Booking from '../models/Booking.js';
import { storedRoomImages } from './roomGallery.js';

export const snapshotRoom = room => ({
    name: room.name, hotelName: room.hotelName, address: room.address,
    city: room.city, image: room.image, images: storedRoomImages(room).map(photo => photo.url), price: room.price
});

// Capture the best available details for older bookings before their room changes.
// The calling transaction writes the room first, serializing this with new bookings.
export const preserveLegacyBookings = (room, session) => Booking.updateMany(
    { roomId: room._id, roomSnapshot: null },
    { $set: { roomSnapshot: snapshotRoom(room), ownerId: room.ownerId } },
    { session }
);

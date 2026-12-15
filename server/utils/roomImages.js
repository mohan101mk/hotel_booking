import { v2 as cloudinary } from 'cloudinary';
import Booking from '../models/Booking.js';

export const uploadRoomImage = buffer => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({ resource_type: 'image' }, (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url || !result.public_id) return reject(new Error('Image upload failed.'));
        resolve(result);
    });
    stream.on('error', reject);
    stream.end(buffer);
});

export const uploadRoomImages = async files => {
    const uploads = [];
    try {
        for (const file of files) uploads.push(await uploadRoomImage(file.buffer));
        return uploads;
    } catch (error) {
        for (const upload of uploads) await removeRoomImage(upload.public_id);
        throw error;
    }
};

export const removeRoomImage = async (publicId, imageUrl) => {
    if (!publicId) return;
    try {
        if (imageUrl && await Booking.exists({ $or: [{ 'roomSnapshot.image': imageUrl }, { 'roomSnapshot.images': imageUrl }] })) return;
        await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    } catch (error) {
        // A cleanup failure must not turn a successfully saved room into a failed request.
        console.error('Room image cleanup failed:', error.message);
    }
};

import multer from 'multer';
import { MAX_ROOM_IMAGES } from '../utils/roomGallery.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const imageType = buffer => {
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(pngSignature)) return 'image/png';
    if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return 'image/jpeg';
    if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    return null;
};

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_ROOM_IMAGES, fields: 32, parts: 36, fieldSize: 16 * 1024 },
    fileFilter: (req, file, callback) => {
        if (!allowedTypes.has(file.mimetype)) {
            return callback(new Error('Upload a JPEG, PNG, or WebP image.'));
        }
        callback(null, true);
    }
}).fields([{ name: 'image', maxCount: 1 }, { name: 'images', maxCount: MAX_ROOM_IMAGES }]);

// This middleware runs only after authentication and the owner role check.
export default function uploadImage(req, res, next) {
    upload(req, res, error => {
        if (error) {
            const tooLarge = error.code === 'LIMIT_FILE_SIZE';
            const message = tooLarge ? 'Images must be 5 MB or smaller.' :
                error instanceof multer.MulterError ? 'Invalid upload. Send up to four images and the room details.' : error.message;
            return res.status(tooLarge ? 413 : 400).json({ success: false, message });
        }
        const files = [...(req.files?.image || []), ...(req.files?.images || [])];
        if (files.some(file => imageType(file.buffer) !== file.mimetype)) {
            return res.status(400).json({ success: false, message: 'The uploaded file is not a valid JPEG, PNG, or WebP image.' });
        }
        req.imageFiles = files;
        req.file = files[0]; // Keep the legacy cover-image interface compatible.
        next();
    });
}

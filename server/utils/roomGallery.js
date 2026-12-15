import { BookingError } from './bookingValidation.js';

export const MAX_ROOM_IMAGES = 4;

export const storedRoomImages = room => {
    const urls = room.images?.length ? room.images : room.image ? [room.image] : [];
    const photos = urls.map((url, index) => ({
        url, publicId: room.imagePublicIds?.[index] || (url === room.image ? room.imagePublicId : undefined) || undefined
    }));
    return [...new Map(photos.filter(photo => typeof photo.url === 'string' && photo.url).map(photo => [photo.url, photo])).values()];
};

export const planRoomImages = ({ order, existing = [], fileCount, legacyCoverOnly = false }) => {
    let plan;
    if (order === undefined) {
        plan = fileCount ? Array.from({ length: fileCount }, (_, upload) => ({ upload })) : existing.map(retained => ({ retained }));
        if (fileCount && legacyCoverOnly) plan.push(...existing.slice(1).map(retained => ({ retained })));
    } else {
        let entries = order;
        if (typeof entries === 'string') {
            try { entries = JSON.parse(entries); }
            catch { throw new BookingError(400, 'Invalid image order.'); }
        }
        if (!Array.isArray(entries)) throw new BookingError(400, 'Invalid image order.');
        const byUrl = new Map(existing.map(photo => [photo.url, photo]));
        const retainedUrls = new Set(), uploadedIndexes = new Set();
        plan = entries.map(entry => {
            if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).length !== 1) {
                throw new BookingError(400, 'Invalid image order.');
            }
            if (typeof entry.url === 'string' && byUrl.has(entry.url) && !retainedUrls.has(entry.url)) {
                retainedUrls.add(entry.url);
                return { retained: byUrl.get(entry.url) };
            }
            if (Number.isSafeInteger(entry.upload) && entry.upload >= 0 && entry.upload < fileCount && !uploadedIndexes.has(entry.upload)) {
                uploadedIndexes.add(entry.upload);
                return { upload: entry.upload };
            }
            throw new BookingError(400, 'Use each uploaded image once and retain only this room\'s existing images.');
        });
    }
    if (plan.length < 1 || plan.length > MAX_ROOM_IMAGES) throw new BookingError(400, 'Keep between one and four room images.');
    const uploads = plan.filter(entry => entry.upload !== undefined).map(entry => entry.upload);
    if (new Set(uploads).size !== fileCount) throw new BookingError(400, 'Every selected image must be included once.');
    return plan;
};

export const resolveRoomImages = (plan, uploads) => plan.map(entry => entry.retained || {
    url: uploads[entry.upload].secure_url, publicId: uploads[entry.upload].public_id
});

export const roomImageFields = photos => ({
    image: photos[0].url, imagePublicId: photos[0].publicId || null,
    images: photos.map(photo => photo.url), imagePublicIds: photos.map(photo => photo.publicId || null)
});

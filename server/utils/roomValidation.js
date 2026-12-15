import { BookingError } from './bookingValidation.js';

export const validRoomPrice = value => {
    const cents = value * 100;
    return Number.isFinite(value) && value >= 0.01 && Number.isSafeInteger(Math.round(cents)) &&
        Math.abs(cents - Math.round(cents)) < 0.000001;
};

export const normalizeAmenities = value => {
    if (value === undefined || value === null) return [];
    const values = Array.isArray(value) ? value : [value];
    if (values.some(item => typeof item !== 'string')) throw new BookingError(400, 'Amenities must be text values.');
    return [...new Set(values.map(item => item.trim()).filter(Boolean))];
};

export const parseRoomFields = body => {
    const fields = {};
    for (const field of ['name', 'description', 'hotelName', 'address', 'city']) {
        if (typeof body[field] !== 'string' || !body[field].trim()) throw new BookingError(400, `Provide a valid ${field}.`);
        fields[field] = body[field].trim();
    }
    const price = body.price;
    if ((typeof price !== 'number' && typeof price !== 'string') ||
        (typeof price === 'string' && !/^\d+(?:\.\d{1,2})?$/.test(price.trim())) || !validRoomPrice(Number(price))) {
        throw new BookingError(400, 'Price must be a positive amount with at most two decimal places.');
    }
    const capacity = body.capacity;
    if ((typeof capacity !== 'number' && typeof capacity !== 'string') ||
        (typeof capacity === 'string' && !/^\d+(?:\.0+)?$/.test(capacity.trim())) ||
        !Number.isSafeInteger(Number(capacity)) || Number(capacity) < 1) {
        throw new BookingError(400, 'Capacity must be a positive whole number.');
    }
    return { ...fields, price: Number(price), capacity: Number(capacity), amenities: normalizeAmenities(body.amenities) };
};

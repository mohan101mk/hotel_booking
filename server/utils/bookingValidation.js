// Listings currently use Indian cities. Store date-only stays at UTC midnight,
// but determine the earliest check-in using the hotel's calendar day in India.
const bookingDateFormatter = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});

export class BookingError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export const getBookingToday = (now = new Date()) => {
    const parts = Object.fromEntries(bookingDateFormatter.formatToParts(now).map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
};

const parseCalendarDate = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new BookingError(400, 'Dates must use YYYY-MM-DD format.');
    }
    const date = new Date(value);
    // Reject impossible dates that JavaScript normalizes into the following month.
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new BookingError(400, 'Please provide valid calendar dates.');
    }
    return date;
};

export const parseBookingDates = (checkInDate, checkOutDate, now = new Date()) => {
    const checkIn = parseCalendarDate(checkInDate);
    const checkOut = parseCalendarDate(checkOutDate);
    if (checkOut <= checkIn) {
        throw new BookingError(400, 'Check-out must be after check-in.');
    }
    if (checkInDate < getBookingToday(now)) {
        throw new BookingError(400, 'Check-in cannot be in the past.');
    }
    return { checkIn, checkOut };
};

export const validateGuestCount = guests => {
    if (!Number.isSafeInteger(guests) || guests < 1) {
        throw new BookingError(400, 'Guests must be a positive whole number.');
    }
};

export const validateGuestCapacity = (guests, capacity) => {
    if (!Number.isSafeInteger(capacity) || capacity < 1) {
        throw new BookingError(409, 'This room does not have a valid guest capacity.');
    }
    if (guests > capacity) {
        throw new BookingError(400, `This room accommodates at most ${capacity} guests.`);
    }
};

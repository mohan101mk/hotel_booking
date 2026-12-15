export const loginDestination = (returnTo, role) => {
    const fallback = role === 'hotelOwner' ? '/owner' : '/my-bookings';
    if (typeof returnTo !== 'string' || !returnTo.startsWith('/') || returnTo.startsWith('//') ||
        returnTo.includes('\\') || [...returnTo].some(character => character.charCodeAt(0) < 32)) return fallback;
    const pathname = returnTo.split(/[?#]/)[0];
    if (['/', '/rooms', '/my-bookings', '/become-owner'].includes(pathname) || /^\/rooms\/[a-f\d]{24}$/i.test(pathname)) return returnTo;
    if (role === 'hotelOwner' && /^\/owner(?:\/(?:add-room|list-room|bookings|edit-room\/[a-f\d]{24}))?$/i.test(pathname)) return returnTo;
    return fallback;
};

export const bookingFormFromLocation = location => {
    const params = new URLSearchParams(location.search);
    const saved = location.state?.bookingForm;
    const validDate = value => {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
        const date = new Date(value);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : '';
    };
    const guests = Number.isSafeInteger(saved?.guests) ? saved.guests : Number(params.get('capacity'));
    return {
        checkInDate: validDate(saved?.checkInDate) || validDate(params.get('checkIn')),
        checkOutDate: validDate(saved?.checkOutDate) || validDate(params.get('checkOut')),
        guests: Number.isSafeInteger(guests) && guests > 0 ? guests : 1
    };
};

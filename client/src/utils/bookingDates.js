export const getBookingToday = () => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
        timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date()).map(part => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
};

export const nextBookingDate = date => {
    const parsed = new Date(date);
    if (!Number.isFinite(parsed.getTime())) return '';
    const next = new Date(parsed.getTime() + 86400000);
    return Number.isFinite(next.getTime()) ? next.toISOString().slice(0, 10) : '';
};

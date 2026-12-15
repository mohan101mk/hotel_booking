export const canCancelBooking = (booking, today) => {
    const checkIn = new Date(booking.checkInDate);
    return booking.bookingStatus === 'Confirmed' && Number.isFinite(checkIn.getTime()) &&
        checkIn.toISOString().slice(0, 10) >= today;
};

export const paymentLabel = booking => {
    if (booking.bookingStatus === 'Cancelled') {
        if (['Completed', 'RefundPending'].includes(booking.paymentStatus)) return 'Refund due';
        if (booking.paymentStatus === 'Pending') return 'Not due';
    }
    return booking.paymentStatus === 'Completed' ? 'Paid' : booking.paymentStatus === 'RefundPending' ? 'Refund due' : booking.paymentStatus;
};

export const mergeBookingUpdate = (current, updated) => ({
    ...current, bookingStatus: updated.bookingStatus, paymentStatus: updated.paymentStatus,
    paymentMethod: updated.paymentMethod, paidAt: updated.paidAt,
    cancelledAt: updated.cancelledAt, refundedAt: updated.refundedAt
});

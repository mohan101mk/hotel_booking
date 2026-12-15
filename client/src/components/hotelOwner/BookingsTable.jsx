import React from 'react';
import { canCancelBooking, paymentLabel } from '../../utils/bookingActions';
import { getBookingToday } from '../../utils/bookingDates';

export default function BookingsTable({ bookings, onAction, pendingId }) {
    const today = getBookingToday();
    if (!bookings.length) return <p className="py-6 text-center text-gray-500">No bookings found.</p>;
    return <div className="overflow-x-auto rounded border border-gray-200">
        <table className="w-full text-left text-sm">
            <thead className="bg-gray-50"><tr>
                {['Guest / Room', 'Stay', 'Amount', 'Reservation', 'Payment', 'Actions'].map(label => <th key={label} className="px-4 py-3 whitespace-nowrap">{label}</th>)}
            </tr></thead>
            <tbody>{bookings.map(booking => <tr key={booking._id} className="border-t border-gray-200">
                <td className="px-4 py-3">
                    <p className="font-medium">{booking.userId?.username || 'Former customer'}</p>
                    <p className="text-gray-500">{booking.roomSnapshot?.name || booking.roomId?.name || 'Removed room'}</p>
                    <p className="text-xs text-gray-500">Guests: {booking.guests}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                    <p>{new Date(booking.checkInDate).toLocaleDateString('en-IN', { timeZone: 'UTC' })}</p>
                    <p>to {new Date(booking.checkOutDate).toLocaleDateString('en-IN', { timeZone: 'UTC' })}</p>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">₹{booking.totalPrice}</td>
                <td className="px-4 py-3">{booking.bookingStatus}</td>
                <td className="px-4 py-3">{paymentLabel(booking)}</td>
                <td className="px-4 py-3"><div className="flex flex-wrap gap-2">
                    {booking.bookingStatus === 'Confirmed' && booking.paymentStatus === 'Pending' &&
                        <button disabled={Boolean(pendingId)} onClick={() => onAction(booking, 'mark-paid')} className="rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50">Record payment</button>}
                    {booking.bookingStatus === 'Cancelled' && ['Completed', 'RefundPending'].includes(booking.paymentStatus) &&
                        <button disabled={Boolean(pendingId)} onClick={() => onAction(booking, 'refund')} className="rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50">Record refund</button>}
                    {canCancelBooking(booking, today) &&
                        <button disabled={Boolean(pendingId)} onClick={() => onAction(booking, 'cancel')} className="rounded border border-red-300 px-3 py-2 text-red-600 disabled:opacity-50">Cancel</button>}
                    {pendingId === booking._id && <span role="status" className="text-gray-500">Saving...</span>}
                </div></td>
            </tr>)}</tbody>
        </table>
    </div>;
}

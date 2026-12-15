import { useCallback, useRef, useState } from 'react';
import axios from 'axios';

export default function useBookingActions(onUpdated) {
    const lock = useRef(false);
    const [pendingId, setPendingId] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const act = useCallback(async (booking, action) => {
        if (lock.current) return;
        const confirmations = {
            cancel: 'Cancel this reservation? Any received payment will be due for refund by the hotel.',
            'mark-paid': `Record the full ₹${booking.totalPrice} payment only after receiving it at the hotel?`,
            refund: `Record the ₹${booking.totalPrice} refund only after returning it to the customer?`
        };
        if (!confirmations[action] || !window.confirm(confirmations[action])) return;
        lock.current = true;
        setPendingId(booking._id);
        setError('');
        setNotice('');
        try {
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/bookings/${booking._id}/${action}`, {}, {
                headers: { token: localStorage.getItem('token') }
            });
            if (!response.data.success) throw new Error(response.data.message);
            setNotice(response.data.message);
            await onUpdated(response.data.booking);
        } catch (requestError) {
            setError(requestError.response?.data?.message || requestError.message || 'Could not update the booking.');
        } finally {
            lock.current = false;
            setPendingId(null);
        }
    }, [onUpdated]);
    return { act, pendingId, error, notice };
}

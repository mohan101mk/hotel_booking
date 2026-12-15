import React, { useEffect, useState } from 'react';
import axios from 'axios';
import Title from '../../components/Title';
import BookingsTable from '../../components/hotelOwner/BookingsTable';
import useBookingActions from '../../hooks/useBookingActions';
import { mergeBookingUpdate } from '../../utils/bookingActions';

export default function Bookings() {
    const [bookings, setBookings] = useState([]);
    const [page, setPage] = useState(1);
    const [pagination, setPagination] = useState({ pages: 0, total: 0 });
    const [refresh, setRefresh] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const actions = useBookingActions(updated => {
        setBookings(current => current.map(booking => booking._id === updated._id ? mergeBookingUpdate(booking, updated) : booking));
    });
    useEffect(() => {
        const controller = new AbortController();
        const fetchBookings = async () => {
            setLoading(true);
            setError('');
            try {
                const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/bookings/owner-bookings?page=${page}&limit=20`, {
                    headers: { token: localStorage.getItem('token') }, signal: controller.signal
                });
                if (!response.data.success) throw new Error(response.data.message);
                setBookings(response.data.bookings);
                setPagination(response.data.pagination);
            } catch (requestError) {
                if (!controller.signal.aborted) setError(requestError.response?.data?.message || requestError.message || 'Could not load bookings.');
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        };
        fetchBookings();
        return () => controller.abort();
    }, [page, refresh]);
    return <div>
        <Title title="Bookings" subTitle="Manage reservations and record payments received at the hotel or refunds returned to customers." align="left" />
        <button onClick={() => setRefresh(value => value + 1)} disabled={loading || Boolean(actions.pendingId)} className="my-6 underline disabled:opacity-50">Refresh bookings</button>
        {error && <p role="alert" className="mb-4 text-red-600">{error}</p>}
        {actions.error && <p role="alert" className="mb-4 text-red-600">{actions.error}</p>}
        {actions.notice && <p role="status" className="mb-4 text-green-700">{actions.notice}</p>}
        {loading ? <p>Loading bookings...</p> : !error && <BookingsTable bookings={bookings} onAction={actions.act} pendingId={actions.pendingId} />}
        <div className="mt-6 flex items-center gap-4">
            <button disabled={page <= 1 || loading || Boolean(actions.pendingId)} onClick={() => setPage(value => value - 1)} className="rounded border px-4 py-2 disabled:opacity-40">Previous</button>
            <span>Page {page} of {Math.max(1, pagination.pages)} · {pagination.total} bookings</span>
            <button disabled={page >= pagination.pages || loading || Boolean(actions.pendingId)} onClick={() => setPage(value => value + 1)} className="rounded border px-4 py-2 disabled:opacity-40">Next</button>
        </div>
    </div>;
}

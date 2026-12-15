import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import Title from '../../components/Title';
import BookingsTable from '../../components/hotelOwner/BookingsTable';
import useBookingActions from '../../hooks/useBookingActions';

export default function Dashboard() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const fetchDashboard = useCallback(async ({ quiet = false } = {}) => {
        if (!quiet) setLoading(true);
        setError('');
        try {
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/bookings/dashboard-stats`, {
                headers: { token: localStorage.getItem('token') }
            });
            if (!response.data.success) throw new Error(response.data.message);
            setData(response.data.data);
        } catch (requestError) {
            setError(requestError.response?.data?.message || requestError.message || 'Could not refresh dashboard totals.');
        } finally {
            setLoading(false);
        }
    }, []);
    const actions = useBookingActions(() => fetchDashboard({ quiet: true }));
    useEffect(() => { fetchDashboard(); }, [fetchDashboard]);
    if (loading) return <p className="pt-20 text-center">Loading owner dashboard...</p>;
    if (!data) return <div role="alert" className="text-red-600">
        {error} <button onClick={() => fetchDashboard()} className="ml-2 underline">Try again</button>
    </div>;
    const cards = [
        ['Total bookings', data.stats.totalBookings],
        ['Received revenue', `₹${data.stats.totalRevenue.toFixed(2)}`],
        ['Pending payments', `₹${data.stats.pendingPayments.toFixed(2)}`],
        ['Refunds due', `₹${data.stats.refundsDue.toFixed(2)}`]
    ];
    return <div>
        <Title title="Dashboard" align="left" subTitle="Revenue counts received payments on confirmed bookings. Unpaid amounts and refunds due are shown separately." />
        {error && <p role="alert" className="mt-4 text-red-600">{error} <button onClick={() => fetchDashboard({ quiet: true })} className="underline">Retry</button></p>}
        {actions.error && <p role="alert" className="mt-4 text-red-600">{actions.error}</p>}
        {actions.notice && <p role="status" className="mt-4 text-green-700">{actions.notice}</p>}
        <div className="my-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map(([label, value]) => <div key={label} className="rounded border border-blue-100 bg-blue-50 p-4">
                <p className="text-blue-700">{label}</p><p className="mt-2 text-xl font-medium">{value}</p>
            </div>)}
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl">Recent bookings</h2>
            <Link to="/owner/bookings" className="text-blue-600 underline">View all bookings</Link>
        </div>
        <BookingsTable bookings={data.recentBookings} onAction={actions.act} pendingId={actions.pendingId} />
    </div>;
}

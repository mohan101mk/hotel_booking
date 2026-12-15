import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Title from '../components/Title';
import usePageTitle from '../hooks/usePageTitle';

export default function BecomeOwner({ user, onUserUpdated, setShowLogin }) {
    const navigate = useNavigate();
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    usePageTitle('List your rooms');
    const becomeOwner = async () => {
        if (submitting) return;
        if (!user) return setShowLogin(true);
        setSubmitting(true);
        setError('');
        try {
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/become-owner`, {}, {
                headers: { token: localStorage.getItem('token') }
            });
            if (!response.data.success) throw new Error(response.data.message);
            onUserUpdated(response.data.user);
            navigate('/owner');
        } catch (requestError) {
            setError(requestError.response?.data?.message || requestError.message || 'Could not create your owner profile.');
        } finally {
            setSubmitting(false);
        }
    };
    if (user?.role === 'hotelOwner') return <Navigate to="/owner" replace />;
    return <div className="py-28 px-4 md:px-16 max-w-3xl mx-auto">
        <Title title="List your rooms" subTitle="Create an owner profile to add room listings, manage your rooms, and view their bookings." align="left" />
        <p className="mt-6 text-gray-600">Your existing account and reservations stay available. You can manage your own listings through the owner dashboard.</p>
        {error && <p role="alert" className="mt-4 text-red-600">{error}</p>}
        <button disabled={submitting} onClick={becomeOwner} className="mt-8 rounded bg-blue-600 px-6 py-3 text-white disabled:opacity-50">
            {submitting ? 'Creating profile...' : user ? 'Become a hotel owner' : 'Log in to get started'}
        </button>
    </div>;
}

import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import LoginPopup from '../components/LoginPopup';
import { loginDestination } from '../utils/navigation';
import usePageTitle from '../hooks/usePageTitle';

export default function Login({ user, onAuthenticated, clearPopup }) {
    const location = useLocation();
    const navigate = useNavigate();
    usePageTitle('Log in');
    const requested = location.state?.returnTo || new URLSearchParams(location.search).get('next');
    const finish = signedInUser => {
        clearPopup();
        navigate(loginDestination(requested, signedInUser.role), {
            replace: true, state: { bookingForm: location.state?.bookingForm }
        });
    };
    if (user) return <Navigate to={loginDestination(requested, user.role)} replace state={{ bookingForm: location.state?.bookingForm }} />;
    return <div className="min-h-screen">
        <LoginPopup onAuthenticated={onAuthenticated} afterLogin={finish}
            setShowLogin={() => { clearPopup(); navigate('/', { replace: true }); }} />
    </div>;
}

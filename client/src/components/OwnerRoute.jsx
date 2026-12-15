import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

const OwnerRoute = ({ user, children }) => {
    const location = useLocation();
    if (!user) return <Navigate to="/login" replace state={{ returnTo: location.pathname + location.search }} />;

    if (user?.role !== 'hotelOwner') {
        return <Navigate to="/" replace />;
    }

    return children;
};

export default OwnerRoute;

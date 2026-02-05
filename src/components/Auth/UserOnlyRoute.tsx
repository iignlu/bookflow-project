import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

interface UserOnlyRouteProps {
    children: React.ReactNode;
}

/**
 * Route that only allows regular users (non-admins).
 * Redirects admins to the admin dashboard.
 */
const UserOnlyRoute: React.FC<UserOnlyRouteProps> = ({ children }) => {
    const { user, isAdmin, loading } = useAuth();

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="w-12 h-12 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
            </div>
        );
    }

    // If not logged in, redirect to login
    if (!user) {
        return <Navigate to="/login" replace />;
    }

    // If admin, redirect to admin dashboard
    if (isAdmin) {
        return <Navigate to="/admin" replace />;
    }

    return <>{children}</>;
};

export default UserOnlyRoute;

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
    Calendar,
    Clock,
    User,
    LogOut,
    Menu,
    X,
    Bell,
    Home,
    Users,
    LayoutDashboard,
    Shield
} from 'lucide-react';
import { getUnreadNotificationsCount, subscribeToNotifications } from '../../services/api';

interface LayoutProps {
    children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
    const { user, profile, signOut, isAdmin } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    useEffect(() => {
        if (user) {
            // Fetch initial unread count
            getUnreadNotificationsCount(user.id).then(setUnreadCount);

            // Subscribe to new notifications
            const subscription = subscribeToNotifications(user.id, () => {
                getUnreadNotificationsCount(user.id).then(setUnreadCount);
            });

            return () => {
                subscription.unsubscribe();
            };
        }
    }, [user]);

    const handleSignOut = async () => {
        await signOut();
        navigate('/login');
    };

    const userNavLinks = [
        { path: '/dashboard', label: 'Dashboard', icon: Home },
        { path: '/book', label: 'Book Appointment', icon: Calendar },
        { path: '/appointments', label: 'My Appointments', icon: Clock },
        { path: '/profile', label: 'My Profile', icon: User },
        { path: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    ];

    const adminNavLinks = [
        { path: '/admin', label: 'Dashboard', icon: LayoutDashboard },
        { path: '/admin/appointments', label: 'All Appointments', icon: Calendar },
        { path: '/admin/time-slots', label: 'Manage Time Slots', icon: Clock },
        { path: '/admin/users', label: 'Users', icon: Users },
        { path: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    ];

    const navLinks = isAdmin ? adminNavLinks : userNavLinks;

    const isActive = (path: string) => {
        if (path === '/admin' && location.pathname === '/admin') return true;
        if (path === '/dashboard' && location.pathname === '/dashboard') return true;
        if (path !== '/admin' && path !== '/dashboard') {
            return location.pathname.startsWith(path);
        }
        return false;
    };

    return (
        <div className="min-h-screen flex">
            {/* Sidebar - Desktop */}
            <aside className="hidden lg:flex flex-col w-72 glass-card-dark m-4 p-6">
                {/* Logo */}
                <div className="flex items-center gap-3 mb-8">
                    <img
                        src="/pic1.png"
                        alt="Logo"
                        className="w-12 h-12 rounded-xl shadow-lg object-contain"
                    />
                    <div>
                        <h1 className="text-xl font-bold text-white">BookFlow</h1>
                        <p className="text-xs text-white/60">Appointment Scheduler</p>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="flex-1 space-y-2">
                    {navLinks.map((link) => (
                        <Link
                            key={link.path}
                            to={link.path}
                            className={isActive(link.path) ? 'sidebar-link-active' : 'sidebar-link'}
                        >
                            <link.icon className="w-5 h-5" />
                            <span>{link.label}</span>
                            {link.badge && link.badge > 0 && (
                                <span className="ml-auto px-2 py-0.5 text-xs bg-red-500 text-white rounded-full">
                                    {link.badge}
                                </span>
                            )}
                        </Link>
                    ))}
                </nav>

                {/* User Profile */}
                <div className="mt-auto pt-6 border-t border-white/10">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-secondary-400 flex items-center justify-center">
                            <User className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-white truncate">{profile?.name}</p>
                            <div className="flex items-center gap-1">
                                <Shield className="w-3 h-3" style={{ color: isAdmin ? '#a855f7' : '#3b82f6' }} />
                                <span className={`text-xs font-medium ${isAdmin ? 'text-purple-400' : 'text-blue-400'}`}>
                                    {isAdmin ? 'Admin' : 'User'}
                                </span>
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={handleSignOut}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-all duration-200"
                    >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                    </button>
                </div>
            </aside>

            {/* Mobile Header */}
            <div className="lg:hidden fixed top-0 left-0 right-0 z-50 glass-card-dark mx-4 mt-4 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <img
                        src="/pic1.png"
                        alt="Logo"
                        className="w-10 h-10 rounded-xl object-contain"
                    />
                    <span className="text-lg font-bold text-white">BookFlow</span>
                </div>
                <button
                    onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                    className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-all"
                >
                    {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </button>
            </div>

            {/* Mobile Sidebar Overlay */}
            {isSidebarOpen && (
                <div
                    className="lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            {/* Mobile Sidebar */}
            <aside
                className={`lg:hidden fixed top-0 left-0 bottom-0 z-50 w-72 glass-card-dark p-6 transform transition-transform duration-300 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
            >
                {/* Logo */}
                <div className="flex items-center gap-3 mb-8">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500 to-secondary-500 flex items-center justify-center">
                        <Calendar className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-white">BookFlow</h1>
                        <p className="text-xs text-white/60">Appointment Scheduler</p>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="flex-1 space-y-2">
                    {navLinks.map((link) => (
                        <Link
                            key={link.path}
                            to={link.path}
                            onClick={() => setIsSidebarOpen(false)}
                            className={isActive(link.path) ? 'sidebar-link-active' : 'sidebar-link'}
                        >
                            <link.icon className="w-5 h-5" />
                            <span>{link.label}</span>
                            {link.badge && link.badge > 0 && (
                                <span className="ml-auto px-2 py-0.5 text-xs bg-red-500 text-white rounded-full">
                                    {link.badge}
                                </span>
                            )}
                        </Link>
                    ))}
                </nav>

                {/* User Profile */}
                <div className="mt-8 pt-6 border-t border-white/10">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-secondary-400 flex items-center justify-center">
                            <User className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-white truncate">{profile?.name}</p>
                            <div className="flex items-center gap-1">
                                <Shield className="w-3 h-3" style={{ color: isAdmin ? '#a855f7' : '#3b82f6' }} />
                                <span className={`text-xs font-medium ${isAdmin ? 'text-purple-400' : 'text-blue-400'}`}>
                                    {isAdmin ? 'Admin' : 'User'}
                                </span>
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={handleSignOut}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-all duration-200"
                    >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 p-4 lg:py-4 lg:pr-4 lg:pl-0 overflow-auto">
                <div className="lg:hidden h-20" /> {/* Spacer for mobile header */}
                <div className="glass-card-dark min-h-full p-6 lg:p-8">
                    {children}
                </div>
            </main>
        </div>
    );
};

export default Layout;

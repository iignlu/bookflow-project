import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../contexts/useAuth';
import {
    Bell,
    Calendar,
    CheckCircle,
    XCircle,
    Clock,
    CheckCheck
} from 'lucide-react';
import {
    getNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    subscribeToNotifications
} from '../../services/api';
import { Notification } from '../../lib/supabase';
import { parseISO, formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

const NotificationsPage: React.FC = () => {
    const { user } = useAuth();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);

    const fetchNotifications = useCallback(async () => {
        if (!user) return;

        try {
            const data = await getNotifications(user.id);
            setNotifications(data);
        } catch (error) {
            console.error('Error fetching notifications:', error);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchNotifications();

        // Subscribe to real-time notifications
        if (user) {
            const subscription = subscribeToNotifications(user.id, () => {
                fetchNotifications();
                toast('New notification received!', { icon: '🔔' });
            });

            return () => {
                subscription.unsubscribe();
            };
        }
    }, [user, fetchNotifications]);

    const handleMarkAsRead = async (id: string) => {
        try {
            await markNotificationAsRead(id);
            setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, read: true } : n))
            );
        } catch (error) {
            console.error('Error marking notification as read:', error);
        }
    };

    const handleMarkAllAsRead = async () => {
        if (!user) return;

        try {
            await markAllNotificationsAsRead(user.id);
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
            toast.success('All notifications marked as read');
        } catch (error) {
            console.error('Error marking all notifications as read:', error);
        }
    };

    const getNotificationIcon = (type: string) => {
        switch (type) {
            case 'booking':
                return <Calendar className="w-5 h-5 text-primary-400" />;
            case 'confirmation':
                return <CheckCircle className="w-5 h-5 text-emerald-400" />;
            case 'cancellation':
                return <XCircle className="w-5 h-5 text-red-400" />;
            case 'reminder':
                return <Clock className="w-5 h-5 text-amber-400" />;
            default:
                return <Bell className="w-5 h-5 text-white/60" />;
        }
    };

    const getNotificationBg = (type: string) => {
        switch (type) {
            case 'booking':
                return 'bg-primary-500/20';
            case 'confirmation':
                return 'bg-emerald-500/20';
            case 'cancellation':
                return 'bg-red-500/20';
            case 'reminder':
                return 'bg-amber-500/20';
            default:
                return 'bg-white/10';
        }
    };

    const unreadCount = notifications.filter((n) => !n.read).length;

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-12 h-12 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
                        Notifications
                        {unreadCount > 0 && (
                            <span className="px-2 py-1 text-sm bg-red-500 text-white rounded-full">
                                {unreadCount} new
                            </span>
                        )}
                    </h1>
                    <p className="text-white/60">
                        Stay updated with your appointment status and reminders.
                    </p>
                </div>

                {unreadCount > 0 && (
                    <button
                        onClick={handleMarkAllAsRead}
                        className="btn-secondary flex items-center gap-2 w-fit"
                    >
                        <CheckCheck className="w-5 h-5" />
                        Mark All as Read
                    </button>
                )}
            </div>

            {/* Notifications List */}
            {notifications.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                        <Bell className="w-10 h-10 text-white/30" />
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2">No Notifications</h3>
                    <p className="text-white/60">
                        You're all caught up! New notifications will appear here.
                    </p>
                </div>
            ) : (
                <div className="space-y-3">
                    {notifications.map((notification) => (
                        <div
                            key={notification.id}
                            onClick={() => !notification.read && handleMarkAsRead(notification.id)}
                            className={`
                glass-card p-5 cursor-pointer transition-all duration-200
                ${!notification.read
                                    ? 'border-l-4 border-l-primary-500 bg-primary-500/5'
                                    : 'opacity-75 hover:opacity-100'}
              `}
                        >
                            <div className="flex items-start gap-4">
                                <div className={`w-12 h-12 rounded-xl ${getNotificationBg(notification.type)} flex items-center justify-center flex-shrink-0`}>
                                    {getNotificationIcon(notification.type)}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-4">
                                        <div>
                                            <h3 className="text-white font-semibold mb-1">
                                                {notification.title}
                                            </h3>
                                            <p className="text-white/70 text-sm">
                                                {notification.message}
                                            </p>
                                        </div>

                                        {!notification.read && (
                                            <span className="w-3 h-3 rounded-full bg-primary-500 flex-shrink-0 mt-2" />
                                        )}
                                    </div>

                                    <p className="text-white/40 text-xs mt-2">
                                        {formatDistanceToNow(parseISO(notification.created_at), { addSuffix: true })}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default NotificationsPage;

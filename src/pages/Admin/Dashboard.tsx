import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Calendar,
    Clock,
    Users,
    CheckCircle,
    XCircle,
    AlertCircle,
    ArrowRight,
    TrendingUp
} from 'lucide-react';
import { getAppointments, getTimeSlots } from '../../services/api';
import { supabase } from '../../lib/supabase';
import { Appointment, TimeSlot, User } from '../../lib/supabase';
import { format, parseISO, isToday, isTomorrow } from 'date-fns';

const AdminDashboard: React.FC = () => {
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [appointmentsData, slotsData, usersData] = await Promise.all([
                    getAppointments(),
                    getTimeSlots(),
                    supabase.from('users').select('*'),
                ]);

                setAppointments(appointmentsData);
                setTimeSlots(slotsData);
                setUsers(usersData.data as User[] || []);
            } catch (error) {
                console.error('Error fetching data:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    // Calculate stats
    const stats = {
        totalAppointments: appointments.length,
        pending: appointments.filter((a) => a.status === 'pending').length,
        confirmed: appointments.filter((a) => a.status === 'confirmed').length,
        cancelled: appointments.filter((a) => a.status === 'cancelled').length,
        totalUsers: users.filter((u) => u.role === 'user').length,
        availableSlots: timeSlots.filter((s) => s.available).length,
        totalSlots: timeSlots.length,
    };

    // Recent appointments
    const recentAppointments = appointments.slice(0, 5);

    // Today's appointments
    const todayAppointments = appointments.filter((apt) => {
        const date = apt.time_slot?.date;
        return date && isToday(parseISO(date));
    });

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'confirmed':
                return <span className="status-badge status-confirmed">Confirmed</span>;
            case 'pending':
                return <span className="status-badge status-pending">Pending</span>;
            case 'cancelled':
                return <span className="status-badge status-cancelled">Cancelled</span>;
            default:
                return null;
        }
    };

    const formatDate = (dateStr: string) => {
        const date = parseISO(dateStr);
        if (isToday(date)) return 'Today';
        if (isTomorrow(date)) return 'Tomorrow';
        return format(date, 'MMM d');
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-12 h-12 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold text-white mb-2">Admin Dashboard</h1>
                <p className="text-white/60">
                    Overview of appointments, users, and time slots.
                </p>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500/20 to-secondary-500/20 flex items-center justify-center">
                            <Calendar className="w-6 h-6 text-primary-400" />
                        </div>
                        <TrendingUp className="w-5 h-5 text-emerald-400" />
                    </div>
                    <p className="text-3xl font-bold text-white">{stats.totalAppointments}</p>
                    <p className="text-sm text-white/60">Total Appointments</p>
                </div>

                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center">
                            <AlertCircle className="w-6 h-6 text-amber-400" />
                        </div>
                        {stats.pending > 0 && (
                            <span className="px-2 py-1 text-xs bg-amber-500/20 text-amber-400 rounded-full">
                                Action Needed
                            </span>
                        )}
                    </div>
                    <p className="text-3xl font-bold text-white">{stats.pending}</p>
                    <p className="text-sm text-white/60">Pending Approval</p>
                </div>

                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center">
                            <Users className="w-6 h-6 text-blue-400" />
                        </div>
                    </div>
                    <p className="text-3xl font-bold text-white">{stats.totalUsers}</p>
                    <p className="text-sm text-white/60">Registered Users</p>
                </div>

                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                            <Clock className="w-6 h-6 text-emerald-400" />
                        </div>
                    </div>
                    <p className="text-3xl font-bold text-white">
                        {stats.availableSlots}
                        <span className="text-lg text-white/40">/{stats.totalSlots}</span>
                    </p>
                    <p className="text-sm text-white/60">Available Slots</p>
                </div>
            </div>

            {/* Today's Appointments */}
            {todayAppointments.length > 0 && (
                <div className="glass-card p-6 bg-gradient-to-r from-primary-500/10 to-secondary-500/10 border-primary-500/30">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-xl bg-primary-500/20 flex items-center justify-center">
                            <Calendar className="w-5 h-5 text-primary-400" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold text-white">Today's Schedule</h2>
                            <p className="text-sm text-white/60">{todayAppointments.length} appointments</p>
                        </div>
                    </div>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {todayAppointments.map((apt) => (
                            <div
                                key={apt.id}
                                className="p-4 bg-white/5 rounded-xl border border-white/10"
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-white font-medium">{apt.time_slot?.time}</span>
                                    {getStatusBadge(apt.status)}
                                </div>
                                <p className="text-white/60 text-sm truncate">{apt.user?.name}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="grid lg:grid-cols-2 gap-6">
                {/* Recent Appointments */}
                <div className="glass-card p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-bold text-white">Recent Appointments</h2>
                        <Link
                            to="/admin/appointments"
                            className="text-primary-400 hover:text-primary-300 text-sm font-medium flex items-center gap-1"
                        >
                            View All <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>

                    {recentAppointments.length === 0 ? (
                        <div className="text-center py-8">
                            <p className="text-white/60">No appointments yet</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {recentAppointments.map((apt) => (
                                <div
                                    key={apt.id}
                                    className="flex items-center justify-between p-4 bg-white/5 rounded-xl"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-secondary-400 flex items-center justify-center text-white font-semibold">
                                            {apt.user?.name?.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <p className="text-white font-medium">{apt.user?.name}</p>
                                            <p className="text-white/60 text-sm">
                                                {formatDate(apt.time_slot?.date || '')} at {apt.time_slot?.time}
                                            </p>
                                        </div>
                                    </div>
                                    {getStatusBadge(apt.status)}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Status Overview */}
                <div className="glass-card p-6">
                    <h2 className="text-xl font-bold text-white mb-6">Status Overview</h2>

                    <div className="space-y-4">
                        {/* Confirmed */}
                        <div className="p-4 bg-white/5 rounded-xl">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-3">
                                    <CheckCircle className="w-5 h-5 text-emerald-400" />
                                    <span className="text-white font-medium">Confirmed</span>
                                </div>
                                <span className="text-2xl font-bold text-white">{stats.confirmed}</span>
                            </div>
                            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                                    style={{ width: `${stats.totalAppointments > 0 ? (stats.confirmed / stats.totalAppointments) * 100 : 0}%` }}
                                />
                            </div>
                        </div>

                        {/* Pending */}
                        <div className="p-4 bg-white/5 rounded-xl">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-3">
                                    <AlertCircle className="w-5 h-5 text-amber-400" />
                                    <span className="text-white font-medium">Pending</span>
                                </div>
                                <span className="text-2xl font-bold text-white">{stats.pending}</span>
                            </div>
                            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-amber-500 rounded-full transition-all duration-500"
                                    style={{ width: `${stats.totalAppointments > 0 ? (stats.pending / stats.totalAppointments) * 100 : 0}%` }}
                                />
                            </div>
                        </div>

                        {/* Cancelled */}
                        <div className="p-4 bg-white/5 rounded-xl">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-3">
                                    <XCircle className="w-5 h-5 text-red-400" />
                                    <span className="text-white font-medium">Cancelled</span>
                                </div>
                                <span className="text-2xl font-bold text-white">{stats.cancelled}</span>
                            </div>
                            <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-red-500 rounded-full transition-all duration-500"
                                    style={{ width: `${stats.totalAppointments > 0 ? (stats.cancelled / stats.totalAppointments) * 100 : 0}%` }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Quick Actions */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Link
                    to="/admin/appointments"
                    className="glass-card p-6 card-hover group"
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
                                <Calendar className="w-6 h-6 text-primary-400" />
                            </div>
                            <div>
                                <h3 className="text-white font-semibold">Manage Appointments</h3>
                                <p className="text-white/60 text-sm">View and update status</p>
                            </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-white/30 group-hover:text-primary-400 group-hover:translate-x-1 transition-all" />
                    </div>
                </Link>

                <Link
                    to="/admin/time-slots"
                    className="glass-card p-6 card-hover group"
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                                <Clock className="w-6 h-6 text-emerald-400" />
                            </div>
                            <div>
                                <h3 className="text-white font-semibold">Manage Time Slots</h3>
                                <p className="text-white/60 text-sm">Add or remove availability</p>
                            </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-white/30 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all" />
                    </div>
                </Link>

                <Link
                    to="/admin/users"
                    className="glass-card p-6 card-hover group"
                >
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-blue-500/20 flex items-center justify-center">
                                <Users className="w-6 h-6 text-blue-400" />
                            </div>
                            <div>
                                <h3 className="text-white font-semibold">View Users</h3>
                                <p className="text-white/60 text-sm">Manage user accounts</p>
                            </div>
                        </div>
                        <ArrowRight className="w-5 h-5 text-white/30 group-hover:text-blue-400 group-hover:translate-x-1 transition-all" />
                    </div>
                </Link>
            </div>
        </div>
    );
};

export default AdminDashboard;

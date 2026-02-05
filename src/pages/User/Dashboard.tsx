import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
    Calendar,
    Clock,
    CheckCircle,
    XCircle,
    ArrowRight,
    CalendarPlus,
    TrendingUp,
    AlertCircle
} from 'lucide-react';
import { getUserAppointments, getAvailableTimeSlots } from '../../services/api';
import { Appointment, TimeSlot } from '../../lib/supabase';
import { format, parseISO, isToday, isTomorrow } from 'date-fns';

const UserDashboard: React.FC = () => {
    const { profile, user } = useAuth();
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [availableSlots, setAvailableSlots] = useState<TimeSlot[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            if (!user) return;

            try {
                const [appointmentsData, slotsData] = await Promise.all([
                    getUserAppointments(user.id),
                    getAvailableTimeSlots(),
                ]);
                setAppointments(appointmentsData);
                setAvailableSlots(slotsData.slice(0, 5)); // Only show first 5
            } catch (error) {
                console.error('Error fetching data:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [user]);

    const upcomingAppointments = appointments.filter(
        (apt) => apt.status !== 'cancelled' && new Date(apt.time_slot?.date || '') >= new Date()
    ).slice(0, 3);

    const stats = {
        total: appointments.length,
        confirmed: appointments.filter((a) => a.status === 'confirmed').length,
        pending: appointments.filter((a) => a.status === 'pending').length,
        cancelled: appointments.filter((a) => a.status === 'cancelled').length,
    };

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
        return format(date, 'MMM d, yyyy');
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
            {/* Welcome Section */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white mb-2">
                        Welcome back, <span className="gradient-text">{profile?.name?.split(' ')[0]}</span>! 👋
                    </h1>
                    <p className="text-white/60">
                        Manage your appointments and schedule new ones effortlessly.
                    </p>
                </div>
                <Link to="/book" className="btn-primary inline-flex items-center gap-2 w-fit">
                    <CalendarPlus className="w-5 h-5" />
                    Book Appointment
                </Link>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-primary-500/20 flex items-center justify-center">
                            <Calendar className="w-5 h-5 text-primary-400" />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{stats.total}</p>
                    <p className="text-sm text-white/60">Total Appointments</p>
                </div>

                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                            <CheckCircle className="w-5 h-5 text-emerald-400" />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{stats.confirmed}</p>
                    <p className="text-sm text-white/60">Confirmed</p>
                </div>

                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center">
                            <Clock className="w-5 h-5 text-amber-400" />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{stats.pending}</p>
                    <p className="text-sm text-white/60">Pending</p>
                </div>

                <div className="glass-card p-5 card-hover">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-red-500/20 flex items-center justify-center">
                            <XCircle className="w-5 h-5 text-red-400" />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{stats.cancelled}</p>
                    <p className="text-sm text-white/60">Cancelled</p>
                </div>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
                {/* Upcoming Appointments */}
                <div className="glass-card p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-bold text-white">Upcoming Appointments</h2>
                        <Link to="/appointments" className="text-primary-400 hover:text-primary-300 text-sm font-medium flex items-center gap-1">
                            View All <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>

                    {upcomingAppointments.length === 0 ? (
                        <div className="text-center py-8">
                            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                                <Calendar className="w-8 h-8 text-white/30" />
                            </div>
                            <p className="text-white/60 mb-4">No upcoming appointments</p>
                            <Link to="/book" className="text-primary-400 hover:text-primary-300 font-medium">
                                Book your first appointment →
                            </Link>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {upcomingAppointments.map((appointment) => (
                                <div
                                    key={appointment.id}
                                    className="flex items-center justify-between p-4 bg-white/5 rounded-xl hover:bg-white/10 transition-colors"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500/20 to-secondary-500/20 flex flex-col items-center justify-center">
                                            <span className="text-xs text-white/60">
                                                {format(parseISO(appointment.time_slot?.date || ''), 'MMM')}
                                            </span>
                                            <span className="text-lg font-bold text-white">
                                                {format(parseISO(appointment.time_slot?.date || ''), 'd')}
                                            </span>
                                        </div>
                                        <div>
                                            <p className="text-white font-medium">
                                                {formatDate(appointment.time_slot?.date || '')}
                                            </p>
                                            <p className="text-white/60 text-sm">
                                                {appointment.time_slot?.time}
                                            </p>
                                        </div>
                                    </div>
                                    {getStatusBadge(appointment.status)}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Available Time Slots */}
                <div className="glass-card p-6">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-bold text-white">Available Slots</h2>
                        <Link to="/book" className="text-primary-400 hover:text-primary-300 text-sm font-medium flex items-center gap-1">
                            See All <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>

                    {availableSlots.length === 0 ? (
                        <div className="text-center py-8">
                            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                                <AlertCircle className="w-8 h-8 text-white/30" />
                            </div>
                            <p className="text-white/60">No available slots at the moment</p>
                            <p className="text-white/40 text-sm mt-2">Check back later for new openings</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {availableSlots.map((slot) => (
                                <Link
                                    key={slot.id}
                                    to={`/book?date=${slot.date}&time=${slot.time}`}
                                    className="flex items-center justify-between p-4 bg-white/5 rounded-xl hover:bg-primary-500/10 hover:border-primary-500/30 border border-transparent transition-all group"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-lg bg-emerald-500/20 flex items-center justify-center">
                                            <Clock className="w-5 h-5 text-emerald-400" />
                                        </div>
                                        <div>
                                            <p className="text-white font-medium">{formatDate(slot.date)}</p>
                                            <p className="text-white/60 text-sm">{slot.time}</p>
                                        </div>
                                    </div>
                                    <ArrowRight className="w-5 h-5 text-white/30 group-hover:text-primary-400 group-hover:translate-x-1 transition-all" />
                                </Link>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Quick Tips */}
            <div className="glass-card p-6 bg-gradient-to-r from-primary-500/10 to-secondary-500/10">
                <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center flex-shrink-0">
                        <TrendingUp className="w-6 h-6 text-primary-400" />
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold text-white mb-2">Pro Tip</h3>
                        <p className="text-white/70">
                            Book your appointments in advance to secure your preferred time slots.
                            You'll receive notifications when your appointment is confirmed or if there are any changes.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserDashboard;

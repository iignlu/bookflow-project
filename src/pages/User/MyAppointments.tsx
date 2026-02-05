import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
    Calendar,
    Clock,
    FileText,
    ExternalLink,
    X,
    CheckCircle,
    AlertCircle,
    XCircle,
    Loader2
} from 'lucide-react';
import { getUserAppointments, cancelAppointment, subscribeToAppointments } from '../../services/api';
import { Appointment } from '../../lib/supabase';
import { format, parseISO, isPast } from 'date-fns';
import toast from 'react-hot-toast';

const MyAppointments: React.FC = () => {
    const { user } = useAuth();
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [loading, setLoading] = useState(true);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [filter, setFilter] = useState<'all' | 'upcoming' | 'past'>('all');

    const fetchAppointments = async () => {
        if (!user) return;

        try {
            const data = await getUserAppointments(user.id);
            setAppointments(data);
        } catch (error) {
            console.error('Error fetching appointments:', error);
            toast.error('Failed to load appointments');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAppointments();

        // Subscribe to real-time updates
        const subscription = subscribeToAppointments((payload) => {
            if (payload.new?.user_id === user?.id || payload.old?.user_id === user?.id) {
                fetchAppointments();
            }
        });

        return () => {
            subscription.unsubscribe();
        };
    }, [user]);

    const handleCancel = async (id: string) => {
        if (!confirm('Are you sure you want to cancel this appointment?')) return;

        setCancellingId(id);
        try {
            await cancelAppointment(id);
            toast.success('Appointment cancelled successfully');
            fetchAppointments();
        } catch (error: any) {
            console.error('Error cancelling appointment:', error);
            toast.error(error.message || 'Failed to cancel appointment');
        } finally {
            setCancellingId(null);
        }
    };

    const filteredAppointments = appointments.filter((apt) => {
        const appointmentDate = parseISO(apt.time_slot?.date || '');
        const isUpcoming = !isPast(appointmentDate) || apt.status === 'pending';

        switch (filter) {
            case 'upcoming':
                return isUpcoming && apt.status !== 'cancelled';
            case 'past':
                return !isUpcoming || apt.status === 'cancelled';
            default:
                return true;
        }
    });

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'confirmed':
                return <CheckCircle className="w-5 h-5 text-emerald-400" />;
            case 'pending':
                return <AlertCircle className="w-5 h-5 text-amber-400" />;
            case 'cancelled':
                return <XCircle className="w-5 h-5 text-red-400" />;
            default:
                return null;
        }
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
                    <h1 className="text-3xl font-bold text-white mb-2">My Appointments</h1>
                    <p className="text-white/60">
                        View and manage all your scheduled appointments.
                    </p>
                </div>

                {/* Filter Tabs */}
                <div className="flex bg-white/5 rounded-xl p-1">
                    {(['all', 'upcoming', 'past'] as const).map((tab) => (
                        <button
                            key={tab}
                            onClick={() => setFilter(tab)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${filter === tab
                                    ? 'bg-primary-500 text-white'
                                    : 'text-white/60 hover:text-white'
                                }`}
                        >
                            {tab.charAt(0).toUpperCase() + tab.slice(1)}
                        </button>
                    ))}
                </div>
            </div>

            {/* Appointments List */}
            {filteredAppointments.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                        <Calendar className="w-10 h-10 text-white/30" />
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2">No Appointments Found</h3>
                    <p className="text-white/60">
                        {filter === 'all'
                            ? "You haven't booked any appointments yet."
                            : `No ${filter} appointments to show.`}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredAppointments.map((appointment) => (
                        <div
                            key={appointment.id}
                            className="glass-card p-6 card-hover"
                        >
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                {/* Left: Date & Status */}
                                <div className="flex items-start gap-4">
                                    <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-primary-500/20 to-secondary-500/20 flex flex-col items-center justify-center flex-shrink-0">
                                        <span className="text-xs text-white/60 uppercase">
                                            {format(parseISO(appointment.time_slot?.date || ''), 'MMM')}
                                        </span>
                                        <span className="text-2xl font-bold text-white">
                                            {format(parseISO(appointment.time_slot?.date || ''), 'd')}
                                        </span>
                                    </div>

                                    <div>
                                        <div className="flex items-center gap-2 mb-1">
                                            {getStatusIcon(appointment.status)}
                                            <h3 className="text-lg font-semibold text-white">
                                                {format(parseISO(appointment.time_slot?.date || ''), 'EEEE, MMMM d, yyyy')}
                                            </h3>
                                        </div>
                                        <div className="flex items-center gap-2 text-white/60">
                                            <Clock className="w-4 h-4" />
                                            <span>{appointment.time_slot?.time}</span>
                                        </div>

                                        {appointment.notes && (
                                            <div className="mt-3 flex items-start gap-2">
                                                <FileText className="w-4 h-4 text-white/40 mt-0.5" />
                                                <p className="text-sm text-white/60">{appointment.notes}</p>
                                            </div>
                                        )}

                                        {appointment.file_url && (
                                            <a
                                                href={appointment.file_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="mt-3 inline-flex items-center gap-2 text-sm text-primary-400 hover:text-primary-300"
                                            >
                                                <ExternalLink className="w-4 h-4" />
                                                View Attachment
                                            </a>
                                        )}
                                    </div>
                                </div>

                                {/* Right: Status & Actions */}
                                <div className="flex items-center gap-3 lg:flex-shrink-0">
                                    {getStatusBadge(appointment.status)}

                                    {appointment.status !== 'cancelled' && !isPast(parseISO(appointment.time_slot?.date || '')) && (
                                        <button
                                            onClick={() => handleCancel(appointment.id)}
                                            disabled={cancellingId === appointment.id}
                                            className="px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/30 rounded-xl hover:bg-red-500/20 transition-all flex items-center gap-2"
                                        >
                                            {cancellingId === appointment.id ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <X className="w-4 h-4" />
                                            )}
                                            Cancel
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default MyAppointments;

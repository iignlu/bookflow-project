import { FC, useEffect, useState } from 'react';
import {
    Calendar,
    Clock,
    CheckCircle,
    XCircle,
    Search,
    ExternalLink,
    FileText,
    Loader2
} from 'lucide-react';
import { getAppointments, updateAppointmentStatus, subscribeToAppointments } from '../../services/api';
import { Appointment } from '../../lib/supabase';
import { format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';

const AdminAppointments: FC = () => {
    const [appointments, setAppointments] = useState<Appointment[]>([]);
    const [loading, setLoading] = useState(true);
    const [updatingId, setUpdatingId] = useState<string | null>(null);
    const [filter, setFilter] = useState<'all' | 'pending' | 'confirmed' | 'cancelled'>('all');
    const [searchTerm, setSearchTerm] = useState('');

    const fetchAppointments = async () => {
        try {
            const data = await getAppointments();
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
        const subscription = subscribeToAppointments(() => {
            fetchAppointments();
        });

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    const handleStatusUpdate = async (id: string, status: 'confirmed' | 'cancelled') => {
        setUpdatingId(id);
        try {
            await updateAppointmentStatus(id, status);
            toast.success(`Appointment ${status === 'confirmed' ? 'confirmed' : 'cancelled'} successfully`);
            fetchAppointments();
        } catch (error: any) {
            console.error('Error updating appointment:', error);
            toast.error(error.message || 'Failed to update appointment');
        } finally {
            setUpdatingId(null);
        }
    };

    const filteredAppointments = appointments.filter((apt) => {
        // Status filter
        if (filter !== 'all' && apt.status !== filter) return false;

        // Search filter
        if (searchTerm) {
            const search = searchTerm.toLowerCase();
            return (
                apt.user?.name?.toLowerCase().includes(search) ||
                apt.user?.email?.toLowerCase().includes(search) ||
                apt.time_slot?.date?.includes(search)
            );
        }

        return true;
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
            <div>
                <h1 className="text-3xl font-bold text-white mb-2">All Appointments</h1>
                <p className="text-white/60">
                    Manage and update appointment statuses.
                </p>
            </div>

            {/* Filters & Search */}
            <div className="flex flex-col sm:flex-row gap-4">
                {/* Search */}
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-white/50" />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search by name, email, or date..."
                        className="input-field pl-12"
                    />
                </div>

                {/* Filter Tabs */}
                <div className="flex bg-white/5 rounded-xl p-1 flex-shrink-0">
                    {(['all', 'pending', 'confirmed', 'cancelled'] as const).map((tab) => (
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

            {/* Appointments Table */}
            {filteredAppointments.length === 0 ? (
                <div className="glass-card p-12 text-center">
                    <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                        <Calendar className="w-10 h-10 text-white/30" />
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2">No Appointments Found</h3>
                    <p className="text-white/60">
                        {filter !== 'all'
                            ? `No ${filter} appointments.`
                            : 'No appointments match your search.'}
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredAppointments.map((apt) => (
                        <div
                            key={apt.id}
                            className="glass-card p-6"
                        >
                            <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                                {/* User Info */}
                                <div className="flex items-center gap-4 flex-1">
                                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary-400 to-secondary-400 flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
                                        {apt.user?.name?.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="text-white font-semibold truncate">{apt.user?.name}</h3>
                                        <p className="text-white/60 text-sm truncate">{apt.user?.email}</p>
                                    </div>
                                </div>

                                {/* Date & Time */}
                                <div className="flex items-center gap-6 flex-shrink-0">
                                    <div className="flex items-center gap-2">
                                        <Calendar className="w-4 h-4 text-white/50" />
                                        <span className="text-white">
                                            {format(parseISO(apt.time_slot?.date || ''), 'MMM d, yyyy')}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Clock className="w-4 h-4 text-white/50" />
                                        <span className="text-white">{apt.time_slot?.time}</span>
                                    </div>
                                </div>

                                {/* Status & Actions */}
                                <div className="flex items-center gap-3 flex-shrink-0">
                                    {getStatusBadge(apt.status)}

                                    {apt.status === 'pending' && (
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => handleStatusUpdate(apt.id, 'confirmed')}
                                                disabled={updatingId === apt.id}
                                                className="px-4 py-2 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 rounded-xl hover:bg-emerald-500/20 transition-all flex items-center gap-2"
                                            >
                                                {updatingId === apt.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <CheckCircle className="w-4 h-4" />
                                                )}
                                                Confirm
                                            </button>
                                            <button
                                                onClick={() => handleStatusUpdate(apt.id, 'cancelled')}
                                                disabled={updatingId === apt.id}
                                                className="px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/30 rounded-xl hover:bg-red-500/20 transition-all flex items-center gap-2"
                                            >
                                                {updatingId === apt.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <XCircle className="w-4 h-4" />
                                                )}
                                                Cancel
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Notes & Attachment */}
                            {(apt.notes || apt.file_url) && (
                                <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap gap-4">
                                    {apt.notes && (
                                        <div className="flex items-start gap-2">
                                            <FileText className="w-4 h-4 text-white/40 mt-0.5 flex-shrink-0" />
                                            <p className="text-sm text-white/60">{apt.notes}</p>
                                        </div>
                                    )}
                                    {apt.file_url && (
                                        <a
                                            href={apt.file_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center gap-2 text-sm text-primary-400 hover:text-primary-300"
                                        >
                                            <ExternalLink className="w-4 h-4" />
                                            View Attachment
                                        </a>
                                    )}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default AdminAppointments;

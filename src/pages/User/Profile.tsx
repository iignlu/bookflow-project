import React, { useState } from 'react';
import { useAuth } from '../../contexts/useAuth';
import {
    Mail,
    Shield,
    Calendar,
    CheckCircle,
    XCircle,
    AlertCircle,
    TrendingUp,
    Edit2,
    Save,
    Loader2
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';
import { getErrorMessage } from '../../lib/errors';
import { getUserAppointments } from '../../services/api';
import { Appointment } from '../../lib/supabase';

const UserProfile: React.FC = () => {
    const { profile, user, isAdmin } = useAuth();
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(profile?.name || '');
    const [saving, setSaving] = useState(false);
    const [appointments, setAppointments] = React.useState<Appointment[]>([]);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchAppointments = async () => {
            if (!user) return;
            try {
                const data = await getUserAppointments(user.id);
                setAppointments(data);
            } catch (error) {
                console.error('Error fetching appointments:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchAppointments();
    }, [user]);

    const handleSave = async () => {
        if (!profile) return;
        setSaving(true);
        try {
            const { error } = await supabase
                .from('users')
                .update({ name })
                .eq('id', profile.id);

            if (error) throw error;
            toast.success('Profile updated successfully!');
            setEditing(false);
            // Reload the page to get updated profile
            window.location.reload();
        } catch (error) {
            toast.error(getErrorMessage(error, 'Failed to update profile'));
        } finally {
            setSaving(false);
        }
    };

    const stats = {
        total: appointments.length,
        confirmed: appointments.filter((a) => a.status === 'confirmed').length,
        pending: appointments.filter((a) => a.status === 'pending').length,
        cancelled: appointments.filter((a) => a.status === 'cancelled').length,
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
                <h1 className="text-3xl font-bold text-white mb-2">My Profile</h1>
                <p className="text-white/60">
                    View and manage your account information.
                </p>
            </div>

            <div className="grid lg:grid-cols-3 gap-6">
                {/* Profile Card */}
                <div className="lg:col-span-1">
                    <div className="glass-card p-6">
                        {/* Avatar */}
                        <div className="text-center mb-6">
                            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-primary-400 to-secondary-400 flex items-center justify-center mx-auto mb-4 shadow-xl">
                                <span className="text-4xl font-bold text-white">
                                    {profile?.name?.charAt(0).toUpperCase()}
                                </span>
                            </div>
                            {!editing ? (
                                <h2 className="text-2xl font-bold text-white mb-1">{profile?.name}</h2>
                            ) : (
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="input-field text-center text-xl font-bold mb-1"
                                />
                            )}
                            <div className="flex items-center justify-center gap-2">
                                <span className={`px-3 py-1 rounded-full text-sm font-medium ${isAdmin
                                    ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                                    : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                                    }`}>
                                    <Shield className="w-3 h-3 inline-block mr-1" />
                                    {isAdmin ? 'Administrator' : 'User'}
                                </span>
                            </div>
                        </div>

                        {/* Info */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl">
                                <Mail className="w-5 h-5 text-primary-400" />
                                <div>
                                    <p className="text-xs text-white/50">Email</p>
                                    <p className="text-white font-medium">{profile?.email}</p>
                                </div>
                            </div>

                            <div className="flex items-center gap-3 p-3 bg-white/5 rounded-xl">
                                <Calendar className="w-5 h-5 text-emerald-400" />
                                <div>
                                    <p className="text-xs text-white/50">Member Since</p>
                                    <p className="text-white font-medium">
                                        {profile?.created_at
                                            ? format(parseISO(profile.created_at), 'MMMM d, yyyy')
                                            : 'N/A'
                                        }
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Edit Button */}
                        <div className="mt-6">
                            {!editing ? (
                                <button
                                    onClick={() => {
                                        setName(profile?.name || '');
                                        setEditing(true);
                                    }}
                                    className="w-full btn-secondary flex items-center justify-center gap-2"
                                >
                                    <Edit2 className="w-4 h-4" />
                                    Edit Profile
                                </button>
                            ) : (
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setEditing(false)}
                                        className="flex-1 btn-secondary"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleSave}
                                        disabled={saving}
                                        className="flex-1 btn-primary flex items-center justify-center gap-2"
                                    >
                                        {saving ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <>
                                                <Save className="w-4 h-4" />
                                                Save
                                            </>
                                        )}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Stats & Activity */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Stats Grid */}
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
                                    <AlertCircle className="w-5 h-5 text-amber-400" />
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

                    {/* Activity Summary */}
                    <div className="glass-card p-6">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500/20 to-secondary-500/20 flex items-center justify-center">
                                <TrendingUp className="w-5 h-5 text-primary-400" />
                            </div>
                            <div>
                                <h3 className="text-xl font-bold text-white">Activity Summary</h3>
                                <p className="text-sm text-white/60">Your appointment history</p>
                            </div>
                        </div>

                        {/* Progress Bars */}
                        <div className="space-y-4">
                            <div className="p-4 bg-white/5 rounded-xl">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <CheckCircle className="w-4 h-4 text-emerald-400" />
                                        <span className="text-white font-medium">Confirmed</span>
                                    </div>
                                    <span className="text-white font-bold">{stats.confirmed}</span>
                                </div>
                                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                                        style={{ width: `${stats.total > 0 ? (stats.confirmed / stats.total) * 100 : 0}%` }}
                                    />
                                </div>
                            </div>

                            <div className="p-4 bg-white/5 rounded-xl">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <AlertCircle className="w-4 h-4 text-amber-400" />
                                        <span className="text-white font-medium">Pending</span>
                                    </div>
                                    <span className="text-white font-bold">{stats.pending}</span>
                                </div>
                                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-amber-500 rounded-full transition-all duration-500"
                                        style={{ width: `${stats.total > 0 ? (stats.pending / stats.total) * 100 : 0}%` }}
                                    />
                                </div>
                            </div>

                            <div className="p-4 bg-white/5 rounded-xl">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <XCircle className="w-4 h-4 text-red-400" />
                                        <span className="text-white font-medium">Cancelled</span>
                                    </div>
                                    <span className="text-white font-bold">{stats.cancelled}</span>
                                </div>
                                <div className="w-full h-2 bg-white/10 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-red-500 rounded-full transition-all duration-500"
                                        style={{ width: `${stats.total > 0 ? (stats.cancelled / stats.total) * 100 : 0}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Account Info */}
                    <div className="glass-card p-6 bg-gradient-to-r from-primary-500/10 to-secondary-500/10 border-primary-500/20">
                        <div className="flex items-start gap-4">
                            <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center flex-shrink-0">
                                <Shield className="w-6 h-6 text-primary-400" />
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold text-white mb-2">Account Security</h3>
                                <p className="text-white/70 text-sm">
                                    Your account is secured with Supabase authentication. You signed up using email and password.
                                    For security purposes, password changes must be done through the forgot password flow.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default UserProfile;

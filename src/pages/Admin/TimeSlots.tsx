import React, { useEffect, useState } from 'react';
import {
    Calendar,
    Clock,
    Plus,
    Trash2,
    ChevronLeft,
    ChevronRight,
    Loader2,
    CheckCircle,
    Zap,
    ToggleLeft,
    ToggleRight
} from 'lucide-react';
import { getTimeSlots, createBulkTimeSlots, deleteTimeSlot, updateTimeSlot, subscribeToTimeSlots } from '../../services/api';
import { TimeSlot } from '../../lib/supabase';
import { format, addDays, startOfWeek, parseISO, isSameDay, isBefore, startOfDay, getDay, addWeeks } from 'date-fns';
import toast from 'react-hot-toast';
import { getErrorMessage } from '../../lib/errors';

// Custom function for Friday/Saturday weekend (Middle East)
const isWeekendDay = (date: Date): boolean => {
    const day = getDay(date);
    return day === 5 || day === 6; // 5 = Friday, 6 = Saturday
};

const DEFAULT_TIME_OPTIONS = [
    '09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM',
    '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM',
    '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM'
];

const AdminTimeSlots: React.FC = () => {
    const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentWeekStart, setCurrentWeekStart] = useState(startOfWeek(new Date(), { weekStartsOn: 0 }));
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [selectedTimes, setSelectedTimes] = useState<string[]>([]);
    const [creating, setCreating] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [togglingId, setTogglingId] = useState<string | null>(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showAutoGenerateModal, setShowAutoGenerateModal] = useState(false);

    // Auto-generate settings
    const [autoWeeks, setAutoWeeks] = useState(2);
    const [autoSlotsPerDay, setAutoSlotsPerDay] = useState(8);
    const [skipWeekends, setSkipWeekends] = useState(true);
    const [startTime, setStartTime] = useState('09:00 AM');
    const [generating, setGenerating] = useState(false);

    const fetchTimeSlots = async () => {
        try {
            const data = await getTimeSlots();
            setTimeSlots(data);
        } catch (error) {
            console.error('Error fetching time slots:', error);
            toast.error('Failed to load time slots');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchTimeSlots();

        // Subscribe to real-time updates
        const subscription = subscribeToTimeSlots(() => {
            fetchTimeSlots();
        });

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i));

    const getSlotsForDate = (date: Date) => {
        const dateStr = format(date, 'yyyy-MM-dd');
        return timeSlots.filter((slot) => slot.date === dateStr);
    };

    const getAvailableTimes = (date: Date) => {
        const existingTimes = getSlotsForDate(date).map((s) => s.time);
        return DEFAULT_TIME_OPTIONS.filter((time) => !existingTimes.includes(time));
    };

    const handlePrevWeek = () => {
        setCurrentWeekStart(addDays(currentWeekStart, -7));
    };

    const handleNextWeek = () => {
        setCurrentWeekStart(addDays(currentWeekStart, 7));
    };

    const handleAddSlots = async () => {
        if (!selectedDate || selectedTimes.length === 0) {
            toast.error('Please select a date and at least one time slot');
            return;
        }

        setCreating(true);
        try {
            const dateStr = format(selectedDate, 'yyyy-MM-dd');
            const slots = selectedTimes.map((time) => ({ date: dateStr, time }));
            await createBulkTimeSlots(slots);
            toast.success(`${slots.length} time slot(s) added successfully`);
            setSelectedTimes([]);
            setShowAddModal(false);
            fetchTimeSlots();
        } catch (error) {
            console.error('Error creating time slots:', error);
            toast.error(getErrorMessage(error, 'Failed to add time slots'));
        } finally {
            setCreating(false);
        }
    };

    const handleAutoGenerate = async () => {
        setGenerating(true);
        try {
            const slots: { date: string; time: string }[] = [];
            const startIndex = DEFAULT_TIME_OPTIONS.indexOf(startTime);
            const timesToUse = DEFAULT_TIME_OPTIONS.slice(startIndex, startIndex + autoSlotsPerDay);

            for (let week = 0; week < autoWeeks; week++) {
                for (let day = 0; day < 7; day++) {
                    const date = addDays(addWeeks(new Date(), week), day - new Date().getDay());

                    // Skip past dates
                    if (isBefore(date, startOfDay(new Date()))) continue;

                    // Skip weekends if enabled (Friday/Saturday)
                    if (skipWeekends && isWeekendDay(date)) continue;

                    const dateStr = format(date, 'yyyy-MM-dd');
                    const existingSlots = timeSlots.filter(s => s.date === dateStr);
                    const existingTimes = existingSlots.map(s => s.time);

                    timesToUse.forEach(time => {
                        if (!existingTimes.includes(time)) {
                            slots.push({ date: dateStr, time });
                        }
                    });
                }
            }

            if (slots.length === 0) {
                toast.error('No new slots to create. All selected times already exist.');
                return;
            }

            await createBulkTimeSlots(slots);
            toast.success(`${slots.length} time slots generated successfully!`);
            setShowAutoGenerateModal(false);
            fetchTimeSlots();
        } catch (error) {
            console.error('Error auto-generating slots:', error);
            toast.error(getErrorMessage(error, 'Failed to auto-generate slots'));
        } finally {
            setGenerating(false);
        }
    };

    const handleDeleteSlot = async (id: string) => {
        if (!confirm('Are you sure you want to delete this time slot?')) return;

        setDeletingId(id);
        try {
            await deleteTimeSlot(id);
            toast.success('Time slot deleted');
            fetchTimeSlots();
        } catch (error) {
            console.error('Error deleting time slot:', error);
            toast.error(getErrorMessage(error, 'Failed to delete time slot'));
        } finally {
            setDeletingId(null);
        }
    };

    const handleToggleAvailability = async (slot: TimeSlot) => {
        setTogglingId(slot.id);
        try {
            await updateTimeSlot(slot.id, !slot.available);
            toast.success(`Slot ${slot.available ? 'disabled' : 'enabled'}`);
            fetchTimeSlots();
        } catch (error) {
            console.error('Error toggling slot:', error);
            toast.error(getErrorMessage(error, 'Failed to update slot'));
        } finally {
            setTogglingId(null);
        }
    };

    const toggleTimeSelection = (time: string) => {
        setSelectedTimes((prev) =>
            prev.includes(time)
                ? prev.filter((t) => t !== time)
                : [...prev, time]
        );
    };

    const selectAllTimes = () => {
        if (selectedDate) {
            setSelectedTimes(getAvailableTimes(selectedDate));
        }
    };

    const clearTimeSelection = () => {
        setSelectedTimes([]);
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
                    <h1 className="text-3xl font-bold text-white mb-2">Manage Time Slots</h1>
                    <p className="text-white/60">
                        Add, remove, or toggle availability of appointment slots.
                    </p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={() => setShowAutoGenerateModal(true)}
                        className="btn-secondary flex items-center gap-2"
                    >
                        <Zap className="w-5 h-5" />
                        Auto Generate
                    </button>
                    <button
                        onClick={() => {
                            setSelectedDate(null);
                            setSelectedTimes([]);
                            setShowAddModal(true);
                        }}
                        className="btn-primary flex items-center gap-2"
                    >
                        <Plus className="w-5 h-5" />
                        Add Slots
                    </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card p-4">
                    <p className="text-3xl font-bold text-white">{timeSlots.length}</p>
                    <p className="text-sm text-white/60">Total Slots</p>
                </div>
                <div className="glass-card p-4">
                    <p className="text-3xl font-bold text-emerald-400">{timeSlots.filter(s => s.available).length}</p>
                    <p className="text-sm text-white/60">Available</p>
                </div>
                <div className="glass-card p-4">
                    <p className="text-3xl font-bold text-amber-400">{timeSlots.filter(s => !s.available).length}</p>
                    <p className="text-sm text-white/60">Booked</p>
                </div>
                <div className="glass-card p-4">
                    <p className="text-3xl font-bold text-primary-400">
                        {new Set(timeSlots.map(s => s.date)).size}
                    </p>
                    <p className="text-sm text-white/60">Days with Slots</p>
                </div>
            </div>

            {/* Calendar Navigation */}
            <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-6">
                    <button
                        onClick={handlePrevWeek}
                        className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-all"
                    >
                        <ChevronLeft className="w-6 h-6" />
                    </button>
                    <h2 className="text-lg font-semibold text-white">
                        {format(currentWeekStart, 'MMMM yyyy')}
                    </h2>
                    <button
                        onClick={handleNextWeek}
                        className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-all"
                    >
                        <ChevronRight className="w-6 h-6" />
                    </button>
                </div>

                {/* Week View */}
                <div className="grid grid-cols-7 gap-4">
                    {weekDays.map((day) => {
                        const slots = getSlotsForDate(day);
                        const availableCount = slots.filter((s) => s.available).length;
                        const bookedCount = slots.filter((s) => !s.available).length;
                        const isPast = isBefore(day, startOfDay(new Date()));
                        const isWeekend = isWeekendDay(day);

                        return (
                            <div
                                key={day.toISOString()}
                                className={`p-4 rounded-xl border transition-all ${isPast
                                    ? 'bg-white/5 border-white/10 opacity-50'
                                    : isWeekend
                                        ? 'bg-red-500/5 border-red-500/20'
                                        : 'bg-white/5 border-white/10 hover:border-primary-500/50'
                                    }`}
                            >
                                <div className="text-center mb-4">
                                    <p className={`text-xs uppercase ${isWeekend ? 'text-red-400' : 'text-white/60'}`}>
                                        {format(day, 'EEE')}
                                    </p>
                                    <p className="text-2xl font-bold text-white">{format(day, 'd')}</p>
                                    {isWeekend && (
                                        <span className="text-xs text-red-400">Weekend</span>
                                    )}
                                </div>

                                {slots.length > 0 ? (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="text-emerald-400">{availableCount} open</span>
                                            <span className="text-amber-400">{bookedCount} booked</span>
                                        </div>
                                        <div className="h-2 bg-white/10 rounded-full overflow-hidden flex">
                                            <div
                                                className="bg-emerald-500"
                                                style={{ width: `${(availableCount / slots.length) * 100}%` }}
                                            />
                                            <div
                                                className="bg-amber-500"
                                                style={{ width: `${(bookedCount / slots.length) * 100}%` }}
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-white/40 text-center">No slots</p>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Time Slots List */}
            <div className="glass-card p-6">
                <h2 className="text-xl font-bold text-white mb-6">All Time Slots</h2>

                {timeSlots.length === 0 ? (
                    <div className="text-center py-12">
                        <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                            <Clock className="w-8 h-8 text-white/30" />
                        </div>
                        <p className="text-white/60 mb-4">No time slots created yet.</p>
                        <div className="flex justify-center gap-3">
                            <button
                                onClick={() => setShowAutoGenerateModal(true)}
                                className="text-primary-400 hover:text-primary-300 font-medium"
                            >
                                Auto-generate slots →
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {timeSlots.map((slot) => (
                            <div
                                key={slot.id}
                                className={`p-4 rounded-xl border transition-all ${slot.available
                                    ? 'bg-emerald-500/10 border-emerald-500/30'
                                    : 'bg-amber-500/10 border-amber-500/30'
                                    }`}
                            >
                                <div className="flex items-center justify-between mb-3">
                                    <div className="flex items-center gap-2">
                                        <Calendar className="w-4 h-4 text-white/50" />
                                        <span className="text-white font-medium">
                                            {format(parseISO(slot.date), 'MMM d')}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        {/* Toggle Button */}
                                        <button
                                            onClick={() => handleToggleAvailability(slot)}
                                            disabled={togglingId === slot.id}
                                            className={`p-1.5 rounded-lg transition-all ${slot.available
                                                ? 'text-emerald-400 hover:bg-emerald-500/20'
                                                : 'text-amber-400 hover:bg-amber-500/20'
                                                }`}
                                            title={slot.available ? 'Disable slot' : 'Enable slot'}
                                        >
                                            {togglingId === slot.id ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : slot.available ? (
                                                <ToggleRight className="w-5 h-5" />
                                            ) : (
                                                <ToggleLeft className="w-5 h-5" />
                                            )}
                                        </button>
                                        {/* Delete Button */}
                                        <button
                                            onClick={() => handleDeleteSlot(slot.id)}
                                            disabled={deletingId === slot.id}
                                            className="p-1.5 text-red-400 hover:bg-red-500/20 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                                            title="Delete slot"
                                        >
                                            {deletingId === slot.id ? (
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                            ) : (
                                                <Trash2 className="w-4 h-4" />
                                            )}
                                        </button>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Clock className="w-4 h-4 text-white/50" />
                                        <span className="text-white">{slot.time}</span>
                                    </div>
                                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${slot.available
                                        ? 'bg-emerald-500/20 text-emerald-400'
                                        : 'bg-amber-500/20 text-amber-400'
                                        }`}>
                                        {slot.available ? 'Available' : 'Booked'}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Add Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        onClick={() => setShowAddModal(false)}
                    />
                    <div className="glass-card p-6 w-full max-w-lg relative z-10 animate-scale-in max-h-[90vh] overflow-y-auto">
                        <h2 className="text-2xl font-bold text-white mb-6">Add Time Slots</h2>

                        {/* Date Selection */}
                        <div className="mb-6">
                            <label className="input-label">Select Date</label>
                            <div className="grid grid-cols-7 gap-2">
                                {Array.from({ length: 14 }, (_, i) => addDays(new Date(), i)).map((day) => (
                                    <button
                                        key={day.toISOString()}
                                        onClick={() => {
                                            setSelectedDate(day);
                                            setSelectedTimes([]);
                                        }}
                                        className={`p-2 rounded-lg text-center transition-all ${selectedDate && isSameDay(day, selectedDate)
                                            ? 'bg-primary-500 text-white'
                                            : isWeekendDay(day)
                                                ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20'
                                                : 'bg-white/5 text-white hover:bg-white/10'
                                            }`}
                                    >
                                        <p className="text-xs opacity-70">{format(day, 'EEE')}</p>
                                        <p className="font-bold">{format(day, 'd')}</p>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Time Selection */}
                        {selectedDate && (
                            <div className="mb-6 animate-slide-down">
                                <div className="flex items-center justify-between mb-3">
                                    <label className="input-label mb-0">Select Time Slots</label>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={selectAllTimes}
                                            className="text-xs text-primary-400 hover:text-primary-300"
                                        >
                                            Select All
                                        </button>
                                        <span className="text-white/30">|</span>
                                        <button
                                            onClick={clearTimeSelection}
                                            className="text-xs text-white/60 hover:text-white"
                                        >
                                            Clear
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                    {getAvailableTimes(selectedDate).map((time) => (
                                        <button
                                            key={time}
                                            onClick={() => toggleTimeSelection(time)}
                                            className={`p-3 rounded-xl text-sm font-medium transition-all ${selectedTimes.includes(time)
                                                ? 'bg-primary-500 text-white'
                                                : 'bg-white/5 text-white hover:bg-white/10'
                                                }`}
                                        >
                                            {time}
                                        </button>
                                    ))}
                                </div>

                                {getAvailableTimes(selectedDate).length === 0 && (
                                    <p className="text-center text-white/60 py-4">
                                        All time slots for this date have been added.
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Actions */}
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowAddModal(false)}
                                className="flex-1 btn-secondary"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleAddSlots}
                                disabled={!selectedDate || selectedTimes.length === 0 || creating}
                                className="flex-1 btn-primary flex items-center justify-center gap-2"
                            >
                                {creating ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    <>
                                        <CheckCircle className="w-5 h-5" />
                                        Add {selectedTimes.length} Slot{selectedTimes.length !== 1 ? 's' : ''}
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Auto Generate Modal */}
            {showAutoGenerateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                        onClick={() => setShowAutoGenerateModal(false)}
                    />
                    <div className="glass-card p-6 w-full max-w-md relative z-10 animate-scale-in">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500/20 to-secondary-500/20 flex items-center justify-center">
                                <Zap className="w-6 h-6 text-primary-400" />
                            </div>
                            <div>
                                <h2 className="text-2xl font-bold text-white">Auto Generate Slots</h2>
                                <p className="text-sm text-white/60">Quickly create multiple time slots</p>
                            </div>
                        </div>

                        <div className="space-y-5">
                            {/* Weeks */}
                            <div>
                                <label className="input-label">Number of Weeks</label>
                                <select
                                    value={autoWeeks}
                                    onChange={(e) => setAutoWeeks(Number(e.target.value))}
                                    className="input-field"
                                >
                                    {[1, 2, 3, 4].map((n) => (
                                        <option key={n} value={n}>{n} week{n > 1 ? 's' : ''}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Slots per Day */}
                            <div>
                                <label className="input-label">Slots per Day</label>
                                <select
                                    value={autoSlotsPerDay}
                                    onChange={(e) => setAutoSlotsPerDay(Number(e.target.value))}
                                    className="input-field"
                                >
                                    {[4, 6, 8, 10, 12, 17].map((n) => (
                                        <option key={n} value={n}>{n} slots</option>
                                    ))}
                                </select>
                            </div>

                            {/* Start Time */}
                            <div>
                                <label className="input-label">Start Time</label>
                                <select
                                    value={startTime}
                                    onChange={(e) => setStartTime(e.target.value)}
                                    className="input-field"
                                >
                                    {DEFAULT_TIME_OPTIONS.slice(0, -4).map((time) => (
                                        <option key={time} value={time}>{time}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Skip Weekends */}
                            <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl">
                                <div>
                                    <p className="text-white font-medium">Skip Weekends</p>
                                    <p className="text-sm text-white/60">Don't create slots on Sat & Sun</p>
                                </div>
                                <button
                                    onClick={() => setSkipWeekends(!skipWeekends)}
                                    className={`p-2 rounded-lg transition-all ${skipWeekends ? 'text-emerald-400' : 'text-white/40'
                                        }`}
                                >
                                    {skipWeekends ? (
                                        <ToggleRight className="w-8 h-8" />
                                    ) : (
                                        <ToggleLeft className="w-8 h-8" />
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="flex gap-3 mt-6">
                            <button
                                onClick={() => setShowAutoGenerateModal(false)}
                                className="flex-1 btn-secondary"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleAutoGenerate}
                                disabled={generating}
                                className="flex-1 btn-primary flex items-center justify-center gap-2"
                            >
                                {generating ? (
                                    <Loader2 className="w-5 h-5 animate-spin" />
                                ) : (
                                    <>
                                        <Zap className="w-5 h-5" />
                                        Generate
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminTimeSlots;

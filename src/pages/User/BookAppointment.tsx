import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/useAuth';
import {
    Calendar,
    Clock,
    ChevronLeft,
    ChevronRight,
    FileText,
    Upload,
    X,
    Check,
    Loader2,
    AlertCircle
} from 'lucide-react';
import { getAvailableTimeSlots, createAppointment, uploadFile, isAllowedFile, MAX_FILE_SIZE, getUserBookingsForDate } from '../../services/api';
import { TimeSlot } from '../../lib/supabase';
import { format, addDays, startOfWeek, parseISO, isSameDay, isToday, isBefore } from 'date-fns';
import toast from 'react-hot-toast';
import { getErrorMessage } from '../../lib/errors';

const BookAppointment: React.FC = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const [currentWeekStart, setCurrentWeekStart] = useState(startOfWeek(new Date(), { weekStartsOn: 0 }));
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
    const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
    const [notes, setNotes] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [hasBookingForDate, setHasBookingForDate] = useState(false);
    const [checkingBooking, setCheckingBooking] = useState(false);

    useEffect(() => {
        const fetchTimeSlots = async () => {
            try {
                const slots = await getAvailableTimeSlots();
                setTimeSlots(slots);

                // Check URL params for pre-selected date
                const dateParam = searchParams.get('date');
                if (dateParam) {
                    setSelectedDate(parseISO(dateParam));
                }
            } catch (error) {
                console.error('Error fetching time slots:', error);
                toast.error('Failed to load available time slots');
            } finally {
                setLoading(false);
            }
        };

        fetchTimeSlots();
    }, [searchParams]);

    // Check if user already has a booking for the selected date
    useEffect(() => {
        const checkExistingBooking = async () => {
            if (!selectedDate || !user) return;

            setCheckingBooking(true);
            try {
                const dateStr = format(selectedDate, 'yyyy-MM-dd');
                const existingBookings = await getUserBookingsForDate(user.id, dateStr);
                setHasBookingForDate(existingBookings.length > 0);

                // Reset selected slot when changing date
                setSelectedSlot(null);
            } catch (error) {
                console.error('Error checking existing bookings:', error);
            } finally {
                setCheckingBooking(false);
            }
        };

        checkExistingBooking();
    }, [selectedDate, user]);

    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i));

    const getSlotsForDate = (date: Date) => {
        const dateStr = format(date, 'yyyy-MM-dd');
        return timeSlots.filter((slot) => slot.date === dateStr);
    };

    const hasAvailableSlots = (date: Date) => {
        return getSlotsForDate(date).length > 0;
    };

    const handlePrevWeek = () => {
        setCurrentWeekStart(addDays(currentWeekStart, -7));
    };

    const handleNextWeek = () => {
        setCurrentWeekStart(addDays(currentWeekStart, 7));
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            if (!isAllowedFile(selectedFile)) {
                toast.error('Only PDF, Word, JPG and PNG files are allowed');
                return;
            }
            if (selectedFile.size > MAX_FILE_SIZE) {
                toast.error('File size must be less than 5MB');
                return;
            }
            setFile(selectedFile);
        }
    };

    const handleSubmit = async () => {
        if (!user || !selectedSlot) return;

        setSubmitting(true);
        try {
            let filePath: string | undefined;

            if (file) {
                filePath = await uploadFile(file, user.id);
            }

            await createAppointment(user.id, selectedSlot.id, notes || undefined, filePath);

            toast.success('Appointment booked successfully!');
            navigate('/appointments');
        } catch (error) {
            console.error('Error booking appointment:', error);
            toast.error(getErrorMessage(error, 'Failed to book appointment'));
        } finally {
            setSubmitting(false);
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
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold text-white mb-2">Book Appointment</h1>
                <p className="text-white/60">
                    Select a date and time slot to schedule your appointment.
                </p>
            </div>

            {/* Calendar Navigation */}
            <div className="glass-card p-6">
                <div className="flex items-center justify-between mb-6">
                    <button
                        onClick={handlePrevWeek}
                        disabled={isBefore(currentWeekStart, new Date())}
                        className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed"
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

                {/* Week Days */}
                <div className="grid grid-cols-7 gap-2">
                    {weekDays.map((day) => {
                        const hasSlots = hasAvailableSlots(day);
                        const isPast = isBefore(day, new Date()) && !isToday(day);
                        const isSelected = selectedDate && isSameDay(day, selectedDate);

                        return (
                            <button
                                key={day.toISOString()}
                                onClick={() => hasSlots && !isPast && setSelectedDate(day)}
                                disabled={!hasSlots || isPast}
                                className={`
                  p-4 rounded-xl text-center transition-all duration-200
                  ${isSelected
                                        ? 'bg-gradient-to-br from-primary-500 to-secondary-500 text-white shadow-lg'
                                        : hasSlots && !isPast
                                            ? 'bg-white/5 hover:bg-white/10 text-white cursor-pointer'
                                            : 'bg-white/5 text-white/30 cursor-not-allowed'
                                    }
                `}
                            >
                                <p className="text-xs mb-1 opacity-70">{format(day, 'EEE')}</p>
                                <p className={`text-lg font-bold ${isToday(day) ? 'text-primary-400' : ''}`}>
                                    {format(day, 'd')}
                                </p>
                                {hasSlots && !isPast && (
                                    <div className="mt-2">
                                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Time Slots */}
            {selectedDate && (
                <div className="glass-card p-6 animate-slide-up">
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                        <Clock className="w-5 h-5 text-primary-400" />
                        Available Times for {format(selectedDate, 'EEEE, MMMM d')}
                    </h3>

                    {checkingBooking ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="w-6 h-6 animate-spin text-primary-400" />
                        </div>
                    ) : hasBookingForDate ? (
                        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-3">
                            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                            <div>
                                <p className="text-amber-400 font-medium">You already have a booking for this date</p>
                                <p className="text-white/60 text-sm mt-1">
                                    You can only book one appointment per day. Please select a different date or cancel your existing appointment.
                                </p>
                            </div>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                                {getSlotsForDate(selectedDate).map((slot) => (
                                    <button
                                        key={slot.id}
                                        onClick={() => setSelectedSlot(slot)}
                                        className={selectedSlot?.id === slot.id ? 'time-slot-selected' : 'time-slot'}
                                    >
                                        {slot.time}
                                    </button>
                                ))}
                            </div>

                            {getSlotsForDate(selectedDate).length === 0 && (
                                <div className="text-center py-8">
                                    <p className="text-white/60">No available slots for this date</p>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* Booking Details */}
            {selectedSlot && (
                <div className="glass-card p-6 animate-slide-up">
                    <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-primary-400" />
                        Appointment Details
                    </h3>

                    <div className="space-y-4">
                        {/* Selected Time Display */}
                        <div className="p-4 bg-gradient-to-r from-primary-500/10 to-secondary-500/10 rounded-xl border border-primary-500/20">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-xl bg-primary-500/20 flex items-center justify-center">
                                    <Calendar className="w-6 h-6 text-primary-400" />
                                </div>
                                <div>
                                    <p className="text-white font-medium">
                                        {format(selectedDate!, 'EEEE, MMMM d, yyyy')}
                                    </p>
                                    <p className="text-primary-400 font-semibold">{selectedSlot.time}</p>
                                </div>
                            </div>
                        </div>

                        {/* Notes */}
                        <div>
                            <label className="input-label">Notes (Optional)</label>
                            <textarea
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                className="input-field min-h-[100px] resize-none"
                                placeholder="Add any notes or special requests..."
                            />
                        </div>

                        {/* File Upload */}
                        <div>
                            <label className="input-label">Attachment (Optional)</label>
                            <div className="relative">
                                {file ? (
                                    <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl border border-white/20">
                                        <div className="flex items-center gap-3">
                                            <FileText className="w-5 h-5 text-primary-400" />
                                            <span className="text-white text-sm truncate max-w-[200px]">
                                                {file.name}
                                            </span>
                                        </div>
                                        <button
                                            onClick={() => setFile(null)}
                                            className="p-1 text-white/50 hover:text-white hover:bg-white/10 rounded-lg transition-all"
                                        >
                                            <X className="w-5 h-5" />
                                        </button>
                                    </div>
                                ) : (
                                    <label className="flex items-center justify-center gap-3 p-6 bg-white/5 border-2 border-dashed border-white/20 rounded-xl cursor-pointer hover:bg-white/10 hover:border-primary-500/50 transition-all">
                                        <Upload className="w-6 h-6 text-white/50" />
                                        <span className="text-white/70">Click to upload a file (max 5MB)</span>
                                        <input
                                            type="file"
                                            onChange={handleFileChange}
                                            className="hidden"
                                            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                                        />
                                    </label>
                                )}
                            </div>
                        </div>

                        {/* Submit Button */}
                        <button
                            onClick={handleSubmit}
                            disabled={submitting}
                            className="w-full btn-primary flex items-center justify-center gap-2"
                        >
                            {submitting ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <>
                                    <Check className="w-5 h-5" />
                                    Confirm Booking
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}

            {/* Empty State */}
            {!selectedDate && timeSlots.length === 0 && (
                <div className="glass-card p-12 text-center">
                    <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mx-auto mb-4">
                        <Calendar className="w-10 h-10 text-white/30" />
                    </div>
                    <h3 className="text-xl font-semibold text-white mb-2">No Available Slots</h3>
                    <p className="text-white/60">
                        There are no available time slots at the moment. Please check back later.
                    </p>
                </div>
            )}
        </div>
    );
};

export default BookAppointment;

import { supabase, TimeSlot, Appointment, Notification } from '../lib/supabase';

// ==================== TIME SLOTS ====================

export const getTimeSlots = async (date?: string) => {
    let query = supabase
        .from('time_slots')
        .select('*')
        .order('date', { ascending: true })
        .order('time', { ascending: true });

    if (date) {
        query = query.eq('date', date);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data as TimeSlot[];
};

export const getAvailableTimeSlots = async (date?: string) => {
    const today = new Date().toISOString().split('T')[0];

    let query = supabase
        .from('time_slots')
        .select('*')
        .eq('available', true)
        .gte('date', today)
        .order('date', { ascending: true })
        .order('time', { ascending: true });

    if (date) {
        query = query.eq('date', date);
    }

    const { data, error } = await query;
    if (error) throw error;

    // Filter out past time slots for today
    const now = new Date();
    const currentHour = now.getHours();
    const currentMinutes = now.getMinutes();

    const filteredSlots = (data as TimeSlot[]).filter(slot => {
        // If not today, include the slot
        if (slot.date !== today) return true;

        // Parse the slot time (e.g., "09:00 AM", "02:30 PM")
        const timeMatch = slot.time.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
        if (!timeMatch) return false;

        let slotHour = parseInt(timeMatch[1]);
        const slotMinutes = parseInt(timeMatch[2]);
        const period = timeMatch[3].toUpperCase();

        // Convert to 24-hour format
        if (period === 'PM' && slotHour !== 12) {
            slotHour += 12;
        } else if (period === 'AM' && slotHour === 12) {
            slotHour = 0;
        }

        // Compare with current time
        if (slotHour > currentHour) return true;
        if (slotHour === currentHour && slotMinutes > currentMinutes) return true;
        return false;
    });

    return filteredSlots;
};

// Check if user has already booked an appointment for a specific date
export const getUserBookingsForDate = async (userId: string, date: string) => {
    const { data, error } = await supabase
        .from('appointments')
        .select('*, time_slot:time_slots(*)')
        .eq('user_id', userId)
        .neq('status', 'cancelled');

    if (error) throw error;

    // Filter appointments for the specific date
    const bookingsForDate = (data || []).filter((apt: any) =>
        apt.time_slot && apt.time_slot.date === date
    );

    return bookingsForDate;
};

export const createTimeSlot = async (date: string, time: string) => {
    const { data, error } = await supabase
        .from('time_slots')
        .insert({ date, time, available: true })
        .select()
        .single();

    if (error) throw error;
    return data as TimeSlot;
};

export const createBulkTimeSlots = async (slots: { date: string; time: string }[]) => {
    const slotsWithAvailability = slots.map(slot => ({ ...slot, available: true }));

    const { data, error } = await supabase
        .from('time_slots')
        .insert(slotsWithAvailability)
        .select();

    if (error) throw error;
    return data as TimeSlot[];
};

export const updateTimeSlot = async (id: string, available: boolean) => {
    const { data, error } = await supabase
        .from('time_slots')
        .update({ available })
        .eq('id', id)
        .select()
        .single();

    if (error) throw error;
    return data as TimeSlot;
};

export const deleteTimeSlot = async (id: string) => {
    const { error } = await supabase
        .from('time_slots')
        .delete()
        .eq('id', id);

    if (error) throw error;
};

// ==================== APPOINTMENTS ====================

export const getAppointments = async (userId?: string) => {
    let query = supabase
        .from('appointments')
        .select(`
      *,
      user:users(*),
      time_slot:time_slots(*)
    `)
        .order('created_at', { ascending: false });

    if (userId) {
        query = query.eq('user_id', userId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data as Appointment[];
};

export const getUserAppointments = async (userId: string) => {
    const { data, error } = await supabase
        .from('appointments')
        .select(`
      *,
      time_slot:time_slots(*)
    `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data as Appointment[];
};

export const createAppointment = async (
    userId: string,
    timeSlotId: string,
    notes?: string,
    fileUrl?: string
) => {
    // Start a transaction by first creating the appointment
    const { data: appointment, error: appointmentError } = await supabase
        .from('appointments')
        .insert({
            user_id: userId,
            time_slot_id: timeSlotId,
            status: 'pending',
            notes: notes || null,
            file_url: fileUrl || null,
        })
        .select(`
      *,
      time_slot:time_slots(*)
    `)
        .single();

    if (appointmentError) throw appointmentError;

    // Mark time slot as unavailable
    const { error: slotError } = await supabase
        .from('time_slots')
        .update({ available: false })
        .eq('id', timeSlotId);

    if (slotError) throw slotError;

    // Create notification for user
    await createNotification(
        userId,
        'Appointment Booked',
        `Your appointment has been booked for ${appointment.time_slot?.date} at ${appointment.time_slot?.time}. Status: Pending confirmation.`,
        'booking'
    );

    return appointment as Appointment;
};

export const updateAppointmentStatus = async (
    id: string,
    status: 'pending' | 'confirmed' | 'cancelled'
) => {
    const { data, error } = await supabase
        .from('appointments')
        .update({ status })
        .eq('id', id)
        .select(`
      *,
      user:users(*),
      time_slot:time_slots(*)
    `)
        .single();

    if (error) throw error;

    // If cancelled, make the time slot available again
    if (status === 'cancelled' && data.time_slot_id) {
        await supabase
            .from('time_slots')
            .update({ available: true })
            .eq('id', data.time_slot_id);
    }

    // Create notification for user
    const notificationType = status === 'confirmed' ? 'confirmation' : 'cancellation';
    const message = status === 'confirmed'
        ? `Your appointment for ${data.time_slot?.date} at ${data.time_slot?.time} has been confirmed!`
        : `Your appointment for ${data.time_slot?.date} at ${data.time_slot?.time} has been cancelled.`;

    await createNotification(
        data.user_id,
        status === 'confirmed' ? 'Appointment Confirmed' : 'Appointment Cancelled',
        message,
        notificationType
    );

    return data as Appointment;
};

export const cancelAppointment = async (id: string) => {
    return updateAppointmentStatus(id, 'cancelled');
};

// ==================== NOTIFICATIONS ====================

export const getNotifications = async (userId: string) => {
    const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

    if (error) throw error;
    return data as Notification[];
};

export const getUnreadNotificationsCount = async (userId: string) => {
    const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('read', false);

    if (error) throw error;
    return count || 0;
};

export const createNotification = async (
    userId: string,
    title: string,
    message: string,
    type: 'booking' | 'confirmation' | 'cancellation' | 'reminder'
) => {
    const { data, error } = await supabase
        .from('notifications')
        .insert({
            user_id: userId,
            title,
            message,
            type,
            read: false,
        })
        .select()
        .single();

    if (error) throw error;
    return data as Notification;
};

export const markNotificationAsRead = async (id: string) => {
    const { data, error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', id)
        .select()
        .single();

    if (error) throw error;
    return data as Notification;
};

export const markAllNotificationsAsRead = async (userId: string) => {
    const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', userId)
        .eq('read', false);

    if (error) throw error;
};

// ==================== FILE UPLOAD ====================

export const uploadFile = async (file: File, userId: string) => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${userId}/${Date.now()}.${fileExt}`;

    const { error } = await supabase.storage
        .from('attachments')
        .upload(fileName, file);

    if (error) throw error;

    const { data: urlData } = supabase.storage
        .from('attachments')
        .getPublicUrl(fileName);

    return urlData.publicUrl;
};

// ==================== REAL-TIME SUBSCRIPTIONS ====================

export const subscribeToAppointments = (
    callback: (payload: any) => void
) => {
    return supabase
        .channel('appointments-changes')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'appointments' },
            callback
        )
        .subscribe();
};

export const subscribeToTimeSlots = (
    callback: (payload: any) => void
) => {
    return supabase
        .channel('timeslots-changes')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'time_slots' },
            callback
        )
        .subscribe();
};

export const subscribeToNotifications = (
    userId: string,
    callback: (payload: any) => void
) => {
    return supabase
        .channel('notifications-changes')
        .on(
            'postgres_changes',
            {
                event: 'INSERT',
                schema: 'public',
                table: 'notifications',
                filter: `user_id=eq.${userId}`
            },
            callback
        )
        .subscribe();
};

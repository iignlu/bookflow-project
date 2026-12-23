import { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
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
    const bookingsForDate = ((data || []) as Appointment[]).filter((apt) =>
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

// The database marks the slot as taken, sets the status to pending and notifies the user.
export const createAppointment = async (
    userId: string,
    timeSlotId: string,
    notes?: string,
    filePath?: string
) => {
    const { data, error } = await supabase
        .from('appointments')
        .insert({
            user_id: userId,
            time_slot_id: timeSlotId,
            notes: notes || null,
            file_path: filePath || null,
        })
        .select(`
      *,
      time_slot:time_slots(*)
    `)
        .single();

    if (error) throw error;
    return data as Appointment;
};

// The database frees the slot on cancellation and notifies the user.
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

// ==================== ATTACHMENTS ====================

// Keep in step with the bucket in supabase/schema.sql, which enforces the limits.
export const MAX_FILE_SIZE = 5 * 1024 * 1024;

const FILE_TYPES: Record<string, string> = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
};

const getFileExtension = (file: File) => file.name.split('.').pop()?.toLowerCase() ?? '';

export const isAllowedFile = (file: File) => getFileExtension(file) in FILE_TYPES;

/** Uploads to the user's own folder and returns the object path. */
export const uploadFile = async (file: File, userId: string) => {
    const extension = getFileExtension(file);
    const path = `${userId}/${Date.now()}.${extension}`;

    // Some systems report no type for Word files, so set it from the extension.
    const body = new Blob([file], { type: FILE_TYPES[extension] });
    const { error } = await supabase.storage.from('attachments').upload(path, body);

    if (error) throw error;
    return path;
};

/** The bucket is private: files open through a URL that expires after a minute. */
export const getAttachmentUrl = async (path: string) => {
    const { data, error } = await supabase.storage.from('attachments').createSignedUrl(path, 60);
    if (error) throw error;
    return data.signedUrl;
};

// ==================== REAL-TIME SUBSCRIPTIONS ====================

// Channels with the same name are shared, and one subscriber leaving would close
// it for the others, so every subscription gets its own name.
let channelCount = 0;
const channelName = (name: string) => `${name}-${++channelCount}`;

export const subscribeToAppointments = (
    callback: (payload: RealtimePostgresChangesPayload<Appointment>) => void
) => {
    return supabase
        .channel(channelName('appointments-changes'))
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'appointments' },
            callback
        )
        .subscribe();
};

export const subscribeToTimeSlots = (
    callback: (payload: RealtimePostgresChangesPayload<TimeSlot>) => void
) => {
    return supabase
        .channel(channelName('timeslots-changes'))
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'time_slots' },
            callback
        )
        .subscribe();
};

export const subscribeToNotifications = (
    userId: string,
    callback: (payload: RealtimePostgresChangesPayload<Notification>) => void
) => {
    return supabase
        .channel(channelName('notifications-changes'))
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

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-key';

const isConfigured = import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!isConfigured) {
    console.warn('⚠️ Supabase credentials not found. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
export const isSupabaseConfigured = isConfigured;

// Database types
export interface User {
    id: string;
    email: string;
    name: string;
    role: 'admin' | 'user';
    created_at: string;
}

export interface TimeSlot {
    id: string;
    date: string;
    time: string;
    available: boolean;
    created_at: string;
}

export interface Appointment {
    id: string;
    user_id: string;
    time_slot_id: string;
    status: 'pending' | 'confirmed' | 'cancelled';
    notes: string | null;
    file_path: string | null; // object path in the private "attachments" bucket
    created_at: string;
    // Joined data
    user?: User;
    time_slot?: TimeSlot;
}

export interface Notification {
    id: string;
    user_id: string;
    title: string;
    message: string;
    read: boolean;
    type: 'booking' | 'confirmation' | 'cancellation' | 'reminder';
    created_at: string;
}

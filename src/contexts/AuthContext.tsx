import React, { useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase, User } from '../lib/supabase';
import { AuthContext } from './useAuth';

const PROFILE_TIMEOUT_MS = 10000;

const fetchProfile = async (userId: string): Promise<User | null> => {
    const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .abortSignal(AbortSignal.timeout(PROFILE_TIMEOUT_MS))
        .single();

    if (error) {
        console.error('Error fetching profile:', error.message);
        return null;
    }
    return data as User;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [session, setSession] = useState<Session | null>(null);
    const [sessionReady, setSessionReady] = useState(false);
    const [loaded, setLoaded] = useState<{ userId: string; profile: User | null } | null>(null);

    const user = session?.user ?? null;
    const userId = user?.id;

    useEffect(() => {
        // Fires once with the stored session, then on every change. It must not
        // query Supabase: the client holds its auth lock while this runs, so a
        // query here would wait for itself. The profile is loaded below instead.
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, newSession) => {
            setSession(newSession);
            setSessionReady(true);
        });

        return () => subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!userId) return;

        let isCurrent = true;
        fetchProfile(userId).then((profile) => {
            if (isCurrent) setLoaded({ userId, profile });
        });

        return () => {
            isCurrent = false;
        };
    }, [userId]);

    const profileReady = !userId || loaded?.userId === userId;
    const profile = userId && loaded?.userId === userId ? loaded.profile : null;

    const signUp = async (email: string, password: string, name: string) => {
        // The profile row is created by a database trigger from this metadata.
        const { error } = await supabase.auth.signUp({
            email,
            password,
            options: { data: { name } },
        });
        return { error };
    };

    const signIn = async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error };
    };

    const signOut = async () => {
        await supabase.auth.signOut();
        setSession(null);
        setLoaded(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                profile,
                session,
                loading: !sessionReady || !profileReady,
                signUp,
                signIn,
                signOut,
                isAdmin: profile?.role === 'admin',
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

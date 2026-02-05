import React, { createContext, useContext, useEffect, useState } from 'react';
import { User as SupabaseUser, Session } from '@supabase/supabase-js';
import { supabase, User } from '../lib/supabase';

interface AuthContextType {
    user: SupabaseUser | null;
    profile: User | null;
    session: Session | null;
    loading: boolean;
    signUp: (email: string, password: string, name: string) => Promise<{ error: Error | null }>;
    signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
    signOut: () => Promise<void>;
    isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<SupabaseUser | null>(null);
    const [profile, setProfile] = useState<User | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);

    const fetchProfile = async (userId: string): Promise<User | null> => {
        console.log('📡 Fetching profile for user:', userId);

        // Add timeout to prevent infinite waiting
        const timeoutPromise = new Promise<null>((resolve) => {
            setTimeout(() => {
                console.warn('⏱️ Profile fetch timed out after 10 seconds');
                resolve(null);
            }, 10000);
        });

        const fetchPromise = (async () => {
            try {
                console.log('🔄 Making Supabase query for user profile...');
                const { data, error, status } = await supabase
                    .from('users')
                    .select('*')
                    .eq('id', userId)
                    .single();

                console.log('📊 Supabase response:', { data, error, status });

                if (error) {
                    console.error('❌ Error fetching profile:', error.message, error.code);
                    return null;
                }

                console.log('✅ Profile fetched successfully:', {
                    id: data.id,
                    email: data.email,
                    name: data.name,
                    role: data.role,
                    roleType: typeof data.role
                });

                return data as User;
            } catch (err) {
                console.error('💥 Exception fetching profile:', err);
                return null;
            }
        })();

        return Promise.race([fetchPromise, timeoutPromise]);
    };

    useEffect(() => {
        let isMounted = true;

        const initAuth = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession();

                if (!isMounted) return;

                setSession(session);
                setUser(session?.user ?? null);

                if (session?.user) {
                    const userProfile = await fetchProfile(session.user.id);
                    if (isMounted) {
                        setProfile(userProfile);
                    }
                }
            } catch (error) {
                console.error('Auth init error:', error);
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        initAuth();

        // Listen for auth changes
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
            if (!isMounted) return;

            setSession(session);
            setUser(session?.user ?? null);

            if (session?.user) {
                const userProfile = await fetchProfile(session.user.id);
                if (isMounted) {
                    setProfile(userProfile);
                }
            } else {
                setProfile(null);
            }

            setLoading(false);
        });

        return () => {
            isMounted = false;
            subscription.unsubscribe();
        };
    }, []);

    const signUp = async (email: string, password: string, name: string) => {
        try {
            const { error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: {
                        name: name, // Pass name in metadata for the database trigger
                    },
                },
            });

            if (error) throw error;

            // Profile is created automatically by database trigger
            return { error: null };
        } catch (error) {
            return { error: error as Error };
        }
    };

    const signIn = async (email: string, password: string) => {
        console.log('🔐 Starting sign in...');
        try {
            const { error } = await supabase.auth.signInWithPassword({
                email,
                password,
            });
            console.log('🔐 Sign in response received');

            if (error) throw error;
            console.log('✅ Sign in successful, waiting for auth state change...');
            return { error: null };
        } catch (error) {
            console.error('❌ Sign in error:', error);
            return { error: error as Error };
        }
    };

    const signOut = async () => {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        setSession(null);
    };

    const value = {
        user,
        profile,
        session,
        loading,
        signUp,
        signIn,
        signOut,
        isAdmin: profile?.role === 'admin',
    };

    // Debug logging for admin check
    console.log('🔍 Auth Context Debug:', {
        hasProfile: !!profile,
        profileRole: profile?.role,
        isAdmin: profile?.role === 'admin',
        profileEmail: profile?.email
    });

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

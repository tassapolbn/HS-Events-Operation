import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Profile } from '../types';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  /** Events Team or Admin: full edit access */
  isEventsTeam: boolean;
  isAdmin: boolean;
  /** Takes a username or an email address; both reach the same account. The error is 'connection' when the server could not be reached, and 'busy' when it asks to wait. */
  signIn: (login: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PROFILE_RETRY_MS = 3000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    /** Whose profile is wanted, and whose is on the screen */
    let wanted: string | null = null;
    let known: string | null = null;
    const show = (next: Profile | null) => {
      known = next?.id ?? null;
      setProfile(next);
    };

    /**
     * Asked again at every token refresh. Without a connection what is known
     * about this person stays, or a form they are filling in would close under
     * their hands; the first time it keeps trying until there is an answer.
     */
    async function loadProfile(userId: string) {
      wanted = userId;
      if (known && known !== userId) show(null);
      for (;;) {
        const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
        if (!mounted || wanted !== userId) return;
        // An error without a code never reached the database
        const lost = !!error && !error.code;
        if (!lost) return show((data as Profile) ?? null);
        if (known === userId) return;
        await new Promise((resolve) => setTimeout(resolve, PROFILE_RETRY_MS));
        if (!mounted || wanted !== userId) return;
      }
    }

    supabase.auth.getSession().then(({ data: { session: current } }) => {
      if (!mounted) return;
      setSession(current);
      if (current?.user) {
        loadProfile(current.user.id).finally(() => mounted && setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_evt, next) => {
      if (!mounted) return;
      setSession(next);
      if (next?.user) {
        loadProfile(next.user.id);
      } else {
        wanted = null;
        show(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (login: string, password: string) => {
    const typed = login.trim();
    // Supabase identifies an account by its email, so a username is turned into
    // one first. Staff without a school mailbox can then sign in with a name
    // they can actually remember.
    let email = typed;
    if (!typed.includes('@')) {
      const { data, error: lookupError } = await supabase.rpc('public_email_for_username', { p_username: typed });
      if (lookupError && !lookupError.code) return { error: 'connection' };
      if (lookupError || !data) return { error: 'invalid' };
      email = data as string;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error?.name === 'AuthRetryableFetchError') return { error: 'connection' };
    if (error?.status === 429) return { error: 'busy' };
    return { error: error ? error.message : null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const role = profile?.role;
  const value: AuthContextValue = {
    session,
    profile,
    loading,
    isEventsTeam: role === 'admin' || role === 'events_team',
    isAdmin: role === 'admin',
    signIn,
    signOut
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { widget } from '../lib/widget';

interface AuthState {
  session: Session | null;
  /** True until the stored session has been read once. */
  loading: boolean;
}

const AuthContext = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, loading: true });
  const queryClient = useQueryClient();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }));
    // Fires on sign-in, sign-out, token refresh and failed refresh (expired session => null).
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        widget.clear(); // the home-screen widget must not outlive the session
        queryClient.clear(); // another person signing in on this phone must not see the previous user's cached data
      }
      setState({ session, loading: false });
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  // The widget mic saves with this token while the app is closed. It expires in an hour; after that the widget opens the app.
  useEffect(() => {
    if (state.session) widget.setSession(state.session.access_token, state.session.expires_at ?? 0);
  }, [state.session]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Current user id. Only call inside protected routes. */
export function useUserId(): string {
  const { session } = useAuth();
  if (!session) throw new Error('useUserId called without a session');
  return session.user.id;
}

/** Maps Supabase auth errors to messages that do not leak which half of a credential was wrong. */
export function authMessage(error: { message: string; code?: string } | null | undefined): string {
  if (!error) return 'Something went wrong. Try again.';
  const m = error.message.toLowerCase();
  if (error.code === 'invalid_credentials' || m.includes('invalid login')) return 'Email or password is incorrect.';
  if (error.code === 'user_already_exists' || m.includes('already registered')) return 'An account with this email already exists.';
  if (error.code === 'email_not_confirmed') return 'Confirm your email first, then sign in.';
  if (error.code === 'over_request_rate_limit' || error.code === 'over_email_send_rate_limit') return 'Too many attempts. Wait a minute and try again.';
  if (error.code === 'weak_password') return 'Choose a stronger password.';
  if (m.includes('network') || m.includes('fetch')) return 'No connection. Check your internet and try again.';
  return 'Something went wrong. Try again.';
}

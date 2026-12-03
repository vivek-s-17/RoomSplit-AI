import { useState } from 'react';
import { router } from 'expo-router';
import { LoginView } from '../features/LoginView';
import { supabase } from '../lib/supabase';
import { authMessage } from '../auth/AuthProvider';

export default function Login() {
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  // Google sign-in is added once a Google OAuth client exists; the button is hidden until then.
  return (
    <LoginView
      error={error}
      loading={loading}
      onRegister={() => router.push('/register')}
      onForgot={() => router.push('/forgot-password')}
      onSubmit={async (email, password) => {
        setLoading(true);
        setError(undefined);
        const { error: e } = await supabase.auth.signInWithPassword({ email, password });
        setLoading(false);
        if (e) setError(authMessage(e));
      }}
    />
  );
}

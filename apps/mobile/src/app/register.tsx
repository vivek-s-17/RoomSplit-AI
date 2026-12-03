import { useState } from 'react';
import { router } from 'expo-router';
import { RegisterView } from '../features/AuthViews';
import { supabase } from '../lib/supabase';
import { authMessage } from '../auth/AuthProvider';

export default function Register() {
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [loading, setLoading] = useState(false);
  return (
    <RegisterView
      error={error}
      notice={notice}
      loading={loading}
      onBack={() => router.replace('/login')}
      onSubmit={async ({ fullName, email, password }) => {
        setLoading(true);
        setError(undefined);
        const { data, error: e } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
        setLoading(false);
        if (e) return setError(authMessage(e));
        // With email confirmation on, a duplicate comes back as a user with no identities and no error.
        if (data.user && data.user.identities?.length === 0) return setError(authMessage({ message: '', code: 'user_already_exists' }));
        // A session means confirmation is off and the auth listener signs the user straight in.
        if (!data.session) setNotice('Check your email to confirm your account, then sign in.');
      }}
    />
  );
}

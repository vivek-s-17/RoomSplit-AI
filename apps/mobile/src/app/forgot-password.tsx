import { useState } from 'react';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { ForgotView } from '../features/AuthViews';
import { supabase } from '../lib/supabase';
import { authMessage } from '../auth/AuthProvider';

export default function Forgot() {
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [loading, setLoading] = useState(false);
  return (
    <ForgotView
      error={error}
      notice={notice}
      loading={loading}
      onBack={() => router.replace('/login')}
      onSubmit={async (email) => {
        setLoading(true);
        setError(undefined);
        const { error: e } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: Linking.createURL('/reset-password') });
        setLoading(false);
        if (e) return setError(authMessage(e));
        // Same message whether or not the account exists.
        setNotice('If an account exists for that email, a reset link is on its way.');
      }}
    />
  );
}

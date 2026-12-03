import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { ResetView } from '../features/AuthViews';
import { supabase } from '../lib/supabase';
import { authMessage, useAuth } from '../auth/AuthProvider';

/** Reads tokens from the recovery link (fragment or query) and trades them for a session. */
async function sessionFromLink(url: string): Promise<boolean> {
  const part = url.split('#')[1] ?? url.split('?')[1] ?? '';
  const p = new URLSearchParams(part);
  const access_token = p.get('access_token');
  const refresh_token = p.get('refresh_token');
  if (!access_token || !refresh_token) return false;
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  return !error;
}

export default function ResetPassword() {
  const url = Linking.useURL();
  const { session } = useAuth();
  const [linkOk, setLinkOk] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (url) sessionFromLink(url).then((ok) => { if (ok) setLinkOk(true); else setError('This reset link is invalid or has expired.'); });
  }, [url]);

  return (
    <ResetView
      ready={linkOk && !!session}
      error={error}
      notice={notice}
      loading={loading}
      onSubmit={async (password) => {
        setLoading(true);
        setError(undefined);
        const { error: e } = await supabase.auth.updateUser({ password });
        setLoading(false);
        if (e) return setError(authMessage(e));
        setNotice('Password updated.');
        router.replace('/');
      }}
    />
  );
}

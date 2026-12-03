import { useQueryClient } from '@tanstack/react-query';
import { ProfileView } from '../../features/ProfileView';
import { useAuth } from '../../auth/AuthProvider';
import { ApiError, useActiveRoomStore, useProfile, useUpdateProfile } from '../../data/api';
import { supabase } from '../../lib/supabase';

export default function Profile() {
  const { session } = useAuth();
  const profile = useProfile();
  const update = useUpdateProfile();
  const qc = useQueryClient();
  if (!session || !profile.data) return <ProfileView user={null} />;
  return (
    <ProfileView
      // key remounts the form when the saved value changes so the field reflects the server
      key={profile.data.upi_id ?? 'none'}
      user={{ name: profile.data.full_name, email: session.user.email ?? '', upiId: profile.data.upi_id }}
      saving={update.isPending}
      error={update.error ? (update.error instanceof ApiError ? update.error.userMessage : 'Could not save.') : undefined}
      onSaveUpi={(upi_id) => update.mutate({ upi_id })}
      onSignOut={async () => {
        await supabase.auth.signOut();
        useActiveRoomStore.getState().setRoomId(null);
        qc.clear(); // drop cached data so the next account never sees it
      }}
    />
  );
}

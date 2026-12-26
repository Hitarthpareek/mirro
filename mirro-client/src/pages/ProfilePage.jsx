import { useState } from 'react';
import { ProfileCard } from '../components/profile/ProfileCard';
import { ChangePasswordCard } from '../components/profile/ChangePasswordCard';
import { SessionsCard } from '../components/profile/SessionsCard';

export function ProfilePage() {
  const [sessionsRefreshKey, setSessionsRefreshKey] = useState(0);

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-2">
      <ProfileCard />
      <ChangePasswordCard onPasswordChanged={() => setSessionsRefreshKey((k) => k + 1)} />
      <SessionsCard refreshKey={sessionsRefreshKey} />
    </div>
  );
}

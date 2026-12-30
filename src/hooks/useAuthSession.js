import { useEffect, useState } from 'react';
import { getCurrentAuthSession, subscribeToAuthChanges } from '../lib/authService';

/**
 * Reusable auth state hook. Not wired into the demo portal shell yet.
 * Keeping it isolated prevents auth initialization failures from impacting legacy UI.
 */
export default function useAuthSession() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    try {
      unsubscribe = subscribeToAuthChanges((_event, nextSession) => {
        if (active) setSession(nextSession || null);
      });
    } catch (e) {
      if (active) setError(e?.message || 'Supabase auth is not configured.');
    }

    getCurrentAuthSession()
      .then((nextSession) => {
        if (active) setSession(nextSession || null);
      })
      .catch((e) => {
        if (active) setError(e?.message || 'Unable to restore auth session.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return { session, loading, error, isAuthenticated: Boolean(session?.user) };
}

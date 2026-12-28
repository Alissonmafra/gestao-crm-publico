import { useAccessProfile } from '@/hooks/useAccessProfile';

export function useIsAdmin() {
  const { isAdmin, loading, error } = useAccessProfile();
  if (error) console.error('Error checking admin status:', error);
  return { isAdmin, loading };
}

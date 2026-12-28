import { useEffect, useState } from 'react';
import { useCurrentAccount } from './useCurrentAccount';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { withTimeout } from '@/lib/withTimeout';
import { useAccessProfile } from '@/hooks/useAccessProfile';

const STORAGE_KEY = 'currentAccount';

export function useUserAccount(userId: string | undefined) {
  const { setCurrentAccount, clearCurrentAccount } = useCurrentAccount();
  const { isAdmin, isStaff, staffId, staffRole, loading: accessLoading } = useAccessProfile();
  const [accountLoading, setAccountLoading] = useState(true);

  useEffect(() => {
    if (!userId || accessLoading) {
      if (!userId) setAccountLoading(false);
      return;
    }

    if (isAdmin || (isStaff && (staffRole === 'owner' || staffRole === 'admin'))) {
      setAccountLoading(false);
      return;
    }

    let isMounted = true;
    setAccountLoading(true);

    const run = async () => {
      try {
        // Se for staff comum, validar/limpar conta em cache contra permissões reais
        if (isStaff && staffId) {
          const stored = localStorage.getItem(STORAGE_KEY);
          if (stored) {
            const parsed = JSON.parse(stored);
            const [permsResult, directResult] = await Promise.all([
              withTimeout(
                supabase.from('staff_client_permissions').select('account_id').eq('staff_id', staffId),
                8_000,
              ),
              withTimeout(
                supabase.from('account_users').select('account_id').eq('user_id', userId),
                8_000,
              ),
            ]);
            const perms = permsResult.data;
            const direct = directResult.data;
            const allowed = new Set<string>([
              ...(perms || []).map((p) => p.account_id),
              ...(direct || []).map((p) => p.account_id),
            ]);
            if (!allowed.has(parsed.id)) {
              localStorage.removeItem(STORAGE_KEY);
              clearCurrentAccount();
            }
          }
          setAccountLoading(false);
          return;
        }

        // Se já tem conta em cache (cliente comum), manter
        if (localStorage.getItem(STORAGE_KEY)) {
          setAccountLoading(false);
          return;
        }

        // Cliente comum: buscar conta única em account_users
        const { data: accountLink, error: accError } = await withTimeout(
          supabase
            .from('account_users')
            .select(`account_id, accounts!inner(id, name, slug)`)
            .eq('user_id', userId)
            .maybeSingle(),
          8_000,
        );

        if (!isMounted) return;

        if (accError) {
          console.error('Error fetching account link:', accError);
          toast.error('Erro ao buscar dados da conta. Tente novamente.');
          setAccountLoading(false);
          return;
        }

        if (!accountLink) {
          clearCurrentAccount();
          setAccountLoading(false);
          return;
        }

        const account = accountLink.accounts;
        if (account) {
          setCurrentAccount({
            id: account.id,
            name: account.name,
            slug: account.slug,
          });
        }
        setAccountLoading(false);
      } catch (error) {
        if (!isMounted) return;
        console.error('Error in useUserAccount:', error);
        toast.error('Erro ao carregar dados da conta.');
      } finally {
        if (isMounted) setAccountLoading(false);
      }
    };

    run();

    return () => {
      isMounted = false;
    };
  }, [userId, accessLoading, isAdmin, isStaff, staffId, staffRole, setCurrentAccount, clearCurrentAccount]);

  return { accountLoading };
}

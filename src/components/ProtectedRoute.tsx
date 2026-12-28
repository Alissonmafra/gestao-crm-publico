import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useUserAccount } from '@/hooks/useUserAccount';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useIsAgencyStaff } from '@/hooks/useIsAgencyStaff';
import { Button } from '@/components/ui/button';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

const LOADING_TIMEOUT_MS = 8000;

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { currentAccountId } = useCurrentAccount();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { isStaff, loading: staffLoading } = useIsAgencyStaff();
  const [timedOut, setTimedOut] = useState(false);

  const { accountLoading } = useUserAccount(user?.id);

  const stillLoading = authLoading || accountLoading || adminLoading || staffLoading;

  useEffect(() => {
    if (!stillLoading) {
      setTimedOut(false);
      return;
    }
    const timer = setTimeout(() => {
      console.error('Verificação de acesso excedeu o tempo limite', {
        authLoading,
        accountLoading,
        adminLoading,
        staffLoading,
      });
      setTimedOut(true);
    }, LOADING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [stillLoading, authLoading, accountLoading, adminLoading, staffLoading]);

  useEffect(() => {
    if (stillLoading) return;

    if (!user) {
      navigate('/auth', { replace: true });
      return;
    }

    if (!currentAccountId) {
      if (isAdmin || isStaff) {
        navigate('/selecionar-cliente', { replace: true });
      } else {
        navigate('/auth', { replace: true });
      }
    }
  }, [user, stillLoading, currentAccountId, isAdmin, isStaff, navigate]);

  if (stillLoading && timedOut) {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <div className="text-center max-w-sm space-y-4">
          <p className="font-medium">Não conseguimos confirmar seu acesso</p>
          <p className="text-sm text-muted-foreground">
            A conexão demorou mais que o esperado. Tente novamente ou entre de novo na sua conta.
          </p>
          <div className="flex gap-2 justify-center">
            <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
            <Button variant="outline" onClick={() => navigate('/auth', { replace: true })}>
              Entrar novamente
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (stillLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!user || !currentAccountId) {
    return null;
  }

  return <>{children}</>;
}

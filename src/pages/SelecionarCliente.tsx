import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { Building2, ArrowRight, LogOut, Settings, BookOpen, ListTodo } from 'lucide-react';
import agenciaLogo from '@/assets/agencia-ads-logo-new.png';

interface ClientAccount {
  id: string;
  name: string;
  slug: string;
}

export default function SelecionarCliente() {
  const [clients, setClients] = useState<ClientAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const { user, signOut } = useAuth();
  const { isAdmin, isStaff, staffRole, loading: adminLoading } = useAccessProfile();
  const { setCurrentAccount } = useCurrentAccount();
  const navigate = useNavigate();

  // Donos e administradores da agência têm acesso a todos os clientes
  const hasFullClientAccess = isAdmin || (isStaff && (staffRole === 'owner' || staffRole === 'admin'));

  useEffect(() => {
    if (!user) {
      navigate('/admin-login');
      return;
    }

    // Aguardar verificação de acesso antes de buscar clientes
    if (adminLoading) return;

    fetchClientAccounts();
  }, [user, navigate, hasFullClientAccess, adminLoading]);

  /** Só o que está em agency_clients com status 'ativo' — contas de teste/internas sem cliente cadastrado também somem. */
  const apenasAtivos = async (accounts: ClientAccount[]): Promise<ClientAccount[]> => {
    if (!accounts.length) return accounts;
    const { data: statusData } = await supabase
      .from('agency_clients')
      .select('account_id, status')
      .in('account_id', accounts.map((a) => a.id));
    const ativos = new Set(
      (statusData || []).filter((s) => s.status === 'ativo').map((s) => s.account_id),
    );
    return accounts.filter((a) => ativos.has(a.id));
  };

  const fetchClientAccounts = async () => {
    try {
      // Acesso total: buscar todos os clientes diretamente
      if (hasFullClientAccess) {
        const { data: accountsData, error: accountsError } = await supabase
          .from('accounts')
          .select('id, name, slug')
          .order('name');

        if (accountsError) {
          console.error('Erro ao buscar clientes:', accountsError);
          toast.error('Erro ao carregar clientes');
          setLoading(false);
          return;
        }

        setClients(await apenasAtivos(accountsData || []));
        setLoading(false);
        return;
      }

      // Se não é admin, buscar via permissões de funcionário
      const { data: staffData, error: staffError } = await supabase
        .from('agency_staff')
        .select('id')
        .eq('user_id', user?.id)
        .eq('is_active', true)
        .maybeSingle();

      if (staffError) {
        console.error('Erro ao buscar dados do funcionário:', staffError);
        setLoading(false);
        return;
      }

      if (!staffData) {
        // Usuário não é funcionário nem admin
        setClients([]);
        setLoading(false);
        return;
      }

      // Buscar as permissões do funcionário (clientes que ele tem acesso)
      const { data: permissionsData, error: permError } = await supabase
        .from('staff_client_permissions')
        .select('account_id')
        .eq('staff_id', staffData.id);

      if (permError) {
        toast.error('Erro ao buscar permissões');
        setLoading(false);
        return;
      }

      // Também buscar contas em que o usuário é membro direto (account_users)
      const { data: directAccounts } = await supabase
        .from('account_users')
        .select('account_id')
        .eq('user_id', user?.id);

      const accountIdSet = new Set<string>();
      (permissionsData || []).forEach((p) => accountIdSet.add(p.account_id));
      (directAccounts || []).forEach((p) => accountIdSet.add(p.account_id));

      if (accountIdSet.size === 0) {
        setClients([]);
        setLoading(false);
        return;
      }

      // Buscar os dados das accounts
      const accountIds = Array.from(accountIdSet);
      const { data: accountsData, error: accountsError } = await supabase
        .from('accounts')
        .select('id, name, slug')
        .in('id', accountIds)
        .order('name');

      if (accountsError) {
        toast.error('Erro ao buscar clientes');
        setLoading(false);
        return;
      }

      setClients(await apenasAtivos(accountsData || []));
    } catch (error) {
      console.error('Erro ao buscar clientes:', error);
      toast.error('Erro ao carregar clientes');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectClient = (client: ClientAccount) => {
    setCurrentAccount({
      id: client.id,
      name: client.name,
      slug: client.slug,
    });
    toast.success(`Acessando ${client.name}`);
    navigate('/');
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/admin-login');
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#1E1E1F] p-4">
      <div className="flex flex-col items-center gap-6 w-full max-w-2xl">
        <div className="bg-white rounded-2xl px-10 py-8 shadow-lg">
          <img
            src={agenciaLogo}
            alt="Sua Agência - Assessoria de Marketing"
            className="max-w-xs w-full h-auto"
          />
        </div>

        <Card className="w-full shadow-lg">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl font-bold text-center">
              Selecione um Cliente
            </CardTitle>
            <CardDescription className="text-center">
              Escolha qual cliente você deseja gerenciar
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading || adminLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : clients.length === 0 ? (
              <div className="text-center py-8">
                <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">
                  Você ainda não tem acesso a nenhum cliente.
                </p>
                <p className="text-sm text-muted-foreground mt-2">
                  Entre em contato com um administrador para receber permissões.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {clients.map((client) => (
                  <button
                    key={client.id}
                    onClick={() => handleSelectClient(client)}
                    className="w-full flex items-center justify-between p-4 rounded-lg border border-border bg-card hover:bg-accent transition-colors group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Building2 className="h-5 w-5 text-primary" />
                      </div>
                      <div className="text-left">
                        <p className="font-medium">{client.name}</p>
                        <p className="text-sm text-muted-foreground">{client.slug}</p>
                      </div>
                    </div>
                    <ArrowRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                  </button>
                ))}
              </div>
            )}
            
            <div className="mt-6 pt-4 border-t border-border space-y-2">
              {isAdmin && (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => navigate('/admin')}
                >
                  <Settings className="h-4 w-4 mr-2" />
                  Painel Administrativo
                </Button>
              )}
              {(isAdmin || isStaff) && (
                <>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate('/admin/tarefas')}
                  >
                    <ListTodo className="h-4 w-4 mr-2" />
                    Gestão de Tarefas
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate('/admin/playbooks')}
                  >
                    <BookOpen className="h-4 w-4 mr-2" />
                    Playbooks e Procedimentos
                  </Button>
                </>
              )}
              <Button
                variant="ghost"
                className="w-full text-muted-foreground hover:text-foreground"
                onClick={handleLogout}
              >
                <LogOut className="h-4 w-4 mr-2" />
                Sair da conta
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

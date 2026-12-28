import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { Plus, ExternalLink, Trash2, Edit, Eye, EyeOff, Search } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface Account {
  id: string;
  name: string;
  slug: string;
  owner_email: string | null;
  plan?: string;
  created_at: string;
  reportei_url?: string;
  drive_folder_url?: string;
  lead_duplicate_policy?: string;
  lead_duplicate_days?: number;
}

export default function Admin() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { setCurrentAccount } = useCurrentAccount();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [activeAccountIds, setActiveAccountIds] = useState<Set<string>>(new Set());
  const [showInactive, setShowInactive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<Account | null>(null);
  const [editAccount, setEditAccount] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    owner_email: '',
    password: '',
    applyOnboarding: true,
  });

  const normalize = (s: string) =>
    s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const filteredAccounts = accounts
    .filter((a) => (showInactive ? true : activeAccountIds.has(a.id)))
    .filter((a) =>
      searchQuery.trim() === ''
        ? true
        : normalize(a.name).includes(normalize(searchQuery.trim()))
    );

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/admin-login');
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    if (!adminLoading && !isAdmin) {
      toast.error('Acesso negado. Apenas administradores podem acessar esta página.');
      navigate('/');
    }
  }, [isAdmin, adminLoading, navigate]);

  useEffect(() => {
    if (isAdmin) {
      loadAccounts();
    }
  }, [isAdmin]);

  const loadAccounts = async () => {
    try {
      const [accountsRes, clientsRes] = await Promise.all([
        supabase.from('accounts').select('*').order('name'),
        supabase.from('agency_clients').select('account_id, status').eq('status', 'ativo'),
      ]);

      if (accountsRes.error) throw accountsRes.error;
      const sorted = (accountsRes.data || []).sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
      );
      setAccounts(sorted);
      const activeIds = new Set<string>(
        (clientsRes.data || [])
          .map((c: { account_id: string | null }) => c.account_id)
          .filter((id): id is string => !!id)
      );
      setActiveAccountIds(activeIds);
    } catch (error) {
      console.error('Erro ao carregar clientes:', error);
      toast.error('Erro ao carregar clientes');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();

    if (creating) return; // Prevenir duplo submit

    if (!formData.name.trim()) {
      toast.error('Nome da empresa é obrigatório');
      return;
    }

    if (!formData.owner_email.trim()) {
      toast.error('Email do responsável é obrigatório');
      return;
    }

    if (!formData.password || formData.password.length < 6) {
      toast.error('Senha deve ter pelo menos 6 caracteres');
      return;
    }

    setCreating(true);
    try {
      const slug = formData.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

      // Chamar edge function para criar cliente completo
      const { data, error } = await supabase.functions.invoke('create-client', {
        body: {
          name: formData.name,
          email: formData.owner_email,
          password: formData.password,
          slug,
          applyOnboarding: formData.applyOnboarding,
        },
      });

      if (error) throw error;

      if (!data.success) {
        throw new Error(data.error || 'Erro ao criar cliente');
      }

      const extra = data.onboardingTasksCreated
        ? ` (${data.onboardingTasksCreated} tarefas de onboarding criadas)`
        : '';
      toast.success('Cliente criado com sucesso!' + extra);
      setDialogOpen(false);
      setFormData({ name: '', owner_email: '', password: '', applyOnboarding: true });
      loadAccounts();
    } catch (error) {
      console.error('Erro ao criar cliente:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao criar cliente');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenCRM = (account: Account) => {
    setCurrentAccount({
      id: account.id,
      name: account.name,
      slug: account.slug,
    });
    navigate('/');
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAccount) return;
    if (!editAccount.name.trim()) {
      toast.error('O nome da empresa não pode ficar vazio.');
      return;
    }

    setUpdating(true);
    try {
      const { error } = await supabase
        .from('accounts')
        .update({
          name: editAccount.name.trim(),
          reportei_url: editAccount.reportei_url?.trim() || null,
          drive_folder_url: editAccount.drive_folder_url?.trim() || null,
          lead_duplicate_policy: editAccount.lead_duplicate_policy || 'single',
          lead_duplicate_days: editAccount.lead_duplicate_days || 30,
        })
        .eq('id', editAccount.id);

      if (error) throw error;

      toast.success('Cliente atualizado com sucesso!');
      setEditDialogOpen(false);
      setEditAccount(null);
      loadAccounts();
    } catch (error) {
      console.error('Erro ao atualizar cliente:', error);
      toast.error('Erro ao atualizar cliente. Tente novamente.');
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!accountToDelete) return;
    
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke('delete-client', {
        body: { accountId: accountToDelete.id },
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Erro ao excluir cliente');

      toast.success(`Cliente "${accountToDelete.name}" excluído com sucesso!`);
      setDeleteDialogOpen(false);
      setAccountToDelete(null);
      loadAccounts();
    } catch (error) {
      console.error('Erro ao excluir cliente:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao excluir cliente. Tente novamente.');
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading || adminLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        Carregando...
      </div>
    );
  }

  return (
    <AdminLayout>
      <div className="container mx-auto px-4 py-6">
        <div className="flex justify-between items-center mb-6 gap-4 flex-wrap">
          <h1 className="text-3xl font-bold">
            Clientes <span className="text-muted-foreground text-xl font-normal">({filteredAccounts.length})</span>
          </h1>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Novo Cliente
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Cadastrar Novo Cliente</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreateAccount} className="space-y-4">
                <div>
                  <Label htmlFor="name">Nome da Empresa *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    placeholder="Ex: Loja Real"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="owner_email">Email do Responsável *</Label>
                  <Input
                    id="owner_email"
                    type="email"
                    value={formData.owner_email}
                    onChange={(e) =>
                      setFormData({ ...formData, owner_email: e.target.value })
                    }
                    placeholder="contato@empresa.com"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="password">Senha Inicial *</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) =>
                        setFormData({ ...formData, password: e.target.value })
                      }
                      placeholder="••••••••"
                      required
                      minLength={6}
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Mínimo 6 caracteres. Envie esta senha ao cliente.
                  </p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.applyOnboarding}
                    onChange={(e) =>
                      setFormData({ ...formData, applyOnboarding: e.target.checked })
                    }
                    className="h-4 w-4"
                  />
                  <span className="text-sm">Criar tarefas de onboarding automaticamente</span>
                </label>
                <Button type="submit" className="w-full" disabled={creating}>
                  {creating ? 'Criando...' : 'Criar Cliente'}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="mb-6 flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar cliente..."
              className="pl-9"
            />
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="h-4 w-4"
            />
            Mostrar inativos
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredAccounts.map((account) => (
            <Card key={account.id}>
              <CardHeader>
                <CardTitle>{account.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  Slug: {account.slug}
                </p>
                {account.owner_email && (
                  <p className="text-sm text-muted-foreground">
                    Email: {account.owner_email}
                  </p>
                )}
                <div className="flex gap-2 mt-4">
                  <Button
                    onClick={() => handleOpenCRM(account)}
                    className="flex-1"
                    variant="default"
                  >
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Abrir CRM
                  </Button>
                  <Button
                    onClick={() => {
                      setEditAccount(account);
                      setEditDialogOpen(true);
                    }}
                    variant="outline"
                    size="icon"
                  >
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button
                    onClick={() => {
                      setAccountToDelete(account);
                      setDeleteDialogOpen(true);
                    }}
                    variant="destructive"
                    size="icon"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {filteredAccounts.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">
              {accounts.length === 0
                ? 'Nenhum cliente cadastrado ainda.'
                : 'Nenhum cliente encontrado com os filtros atuais.'}
            </p>
          </div>
        )}

        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Editar Cliente - {editAccount?.name}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleUpdateAccount} className="space-y-4">
              <div>
                <Label htmlFor="edit_name">Nome da Empresa *</Label>
                <Input
                  id="edit_name"
                  value={editAccount?.name || ''}
                  onChange={(e) =>
                    setEditAccount(editAccount ? { ...editAccount, name: e.target.value } : null)
                  }
                  placeholder="Ex: Loja Real"
                  required
                />
              </div>
              <div>
                <Label htmlFor="reportei_url">URL do Reportei</Label>
                <Input
                  id="reportei_url"
                  type="url"
                  value={editAccount?.reportei_url || ''}
                  onChange={(e) =>
                    setEditAccount(editAccount ? { ...editAccount, reportei_url: e.target.value } : null)
                  }
                  placeholder="https://reportei.com/..."
                />
              </div>
              <div>
                <Label htmlFor="drive_folder_url">URL da Pasta no Google Drive</Label>
                <Input
                  id="drive_folder_url"
                  type="url"
                  value={editAccount?.drive_folder_url || ''}
                  onChange={(e) =>
                    setEditAccount(editAccount ? { ...editAccount, drive_folder_url: e.target.value } : null)
                  }
                  placeholder="https://drive.google.com/drive/folders/..."
                />
              </div>
              
              <div className="border-t pt-4 mt-4">
                <Label className="text-base font-medium">Política de Leads Duplicados</Label>
                <p className="text-xs text-muted-foreground mb-3">
                  Define como tratar leads com o mesmo telefone
                </p>
                <Select
                  value={editAccount?.lead_duplicate_policy || 'single'}
                  onValueChange={(value) =>
                    setEditAccount(editAccount ? { ...editAccount, lead_duplicate_policy: value } : null)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="single">
                      🅰️ Não permitir duplicado (1 lead por telefone)
                    </SelectItem>
                    <SelectItem value="time_window">
                      🅱️ Permitir novo lead após X dias
                    </SelectItem>
                    <SelectItem value="always">
                      🅾️ Sempre criar novo lead
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {editAccount?.lead_duplicate_policy === 'time_window' && (
                <div>
                  <Label htmlFor="lead_duplicate_days">Quantidade de dias</Label>
                  <Input
                    id="lead_duplicate_days"
                    type="number"
                    min={1}
                    max={365}
                    value={editAccount?.lead_duplicate_days || 30}
                    onChange={(e) =>
                      setEditAccount(editAccount ? { 
                        ...editAccount, 
                        lead_duplicate_days: parseInt(e.target.value) || 30 
                      } : null)
                    }
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Após este período, uma nova mensagem criará um novo lead
                  </p>
                </div>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setEditDialogOpen(false);
                    setEditAccount(null);
                  }}
                  disabled={updating}
                >
                  Cancelar
                </Button>
                <Button type="submit" className="flex-1" disabled={updating}>
                  {updating ? 'Salvando...' : 'Salvar'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir Cliente?</AlertDialogTitle>
              <AlertDialogDescription>
                Tem certeza que deseja excluir o CRM <strong>{accountToDelete?.name}</strong>?
                <br /><br />
                ✅ Os dados de <strong>Clientes da Agência</strong>, <strong>Movimentação de Clientes</strong> e <strong>Gestão de Tarefas</strong> serão preservados (apenas desvinculados desta conta).
                <br /><br />
                ⚠️ <strong>Esta ação não pode ser desfeita.</strong> Os dados operacionais deste CRM (leads, etapas do pipeline, instâncias do WhatsApp, campanhas, agendamentos e usuários vinculados) serão excluídos permanentemente.
              </AlertDialogDescription>

            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteAccount}
                disabled={deleting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {deleting ? 'Excluindo...' : 'Sim, excluir'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </AdminLayout>
  );
}

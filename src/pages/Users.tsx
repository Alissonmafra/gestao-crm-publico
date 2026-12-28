import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { supabase } from '@/integrations/supabase/client';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { UserPlus, Mail, Shield, User as UserIcon, ShieldCheck, ShieldOff, Eye, EyeOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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

interface User {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  created_at: string | null;
  is_admin: boolean;
}

export default function Users() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { currentAccountId } = useCurrentAccount();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [alertDialogOpen, setAlertDialogOpen] = useState(false);
  const [alertAction, setAlertAction] = useState<'promote' | 'demote'>('promote');

  // Form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!authLoading && !adminLoading) {
      if (!user) {
        navigate('/auth');
      } else if (!isAdmin) {
        toast.error('Apenas administradores podem acessar esta página');
        navigate('/');
      } else {
        loadUsers();
      }
    }
  }, [user, isAdmin, authLoading, adminLoading, navigate]);

  const loadUsers = async () => {
    try {
      // Buscar perfis
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (profilesError) throw profilesError;

      // Buscar roles de admin
      const { data: adminRoles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id, role')
        .eq('role', 'admin');

      if (rolesError) throw rolesError;

      // Combinar dados
      const adminIds = new Set(adminRoles?.map(r => r.user_id) || []);
      const usersWithRoles = (profiles || []).map(profile => ({
        ...profile,
        is_admin: adminIds.has(profile.id),
      }));

      setUsers(usersWithRoles);
    } catch (error) {
      console.error('Error loading users:', error);
      toast.error('Erro ao carregar usuários');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!fullName || !email || !password) {
      toast.error('Preencha todos os campos');
      return;
    }

    if (password.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres');
      return;
    }

    if (!currentAccountId) {
      toast.error('Nenhuma conta selecionada');
      return;
    }

    setSubmitting(true);

    try {
      // Create the user in auth.users
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          },
        },
      });

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error('Erro ao criar usuário');
      }

      // Create profile with account
      const { error: profileError } = await supabase
        .from('profiles')
        .insert({
          id: authData.user.id,
          email,
          full_name: fullName,
          account_id: currentAccountId,
          role: 'user',
        });

      if (profileError) throw profileError;

      toast.success('Usuário criado com sucesso!');
      setDialogOpen(false);
      setFullName('');
      setEmail('');
      setPassword('');
      loadUsers();
    } catch (error: any) {
      console.error('Error creating user:', error);
      if (error.message.includes('already registered')) {
        toast.error('Este email já está cadastrado');
      } else {
        toast.error('Erro ao criar usuário: ' + error.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePromoteToAdmin = (userItem: User) => {
    setSelectedUser(userItem);
    setAlertAction('promote');
    setAlertDialogOpen(true);
  };

  const handleDemoteFromAdmin = (userItem: User) => {
    setSelectedUser(userItem);
    setAlertAction('demote');
    setAlertDialogOpen(true);
  };

  const confirmRoleChange = async () => {
    if (!selectedUser) return;

    try {
      if (alertAction === 'promote') {
        // Adicionar role de admin
        const { error } = await supabase
          .from('user_roles')
          .insert({
            user_id: selectedUser.id,
            role: 'admin',
          });

        if (error) throw error;
        toast.success('Usuário promovido a administrador com sucesso!');
      } else {
        // Remover role de admin
        const { error } = await supabase
          .from('user_roles')
          .delete()
          .eq('user_id', selectedUser.id)
          .eq('role', 'admin');

        if (error) throw error;
        toast.success('Permissões de administrador removidas com sucesso!');
      }

      loadUsers();
    } catch (error: any) {
      console.error('Error changing role:', error);
      toast.error('Erro ao alterar permissões: ' + error.message);
    } finally {
      setAlertDialogOpen(false);
      setSelectedUser(null);
    }
  };

  if (authLoading || adminLoading || loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-screen">
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-3xl font-bold text-foreground">Usuários</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Gerencie usuários e permissões de administrador
            </p>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <UserPlus className="h-4 w-4" />
                Novo Usuário
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Criar Novo Usuário</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreateUser} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="fullName">Nome Completo</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="João Silva"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="joao@empresa.com"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Senha</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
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
                </div>
                <div className="flex gap-2 justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                    disabled={submitting}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Criando...' : 'Criar Usuário'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {users.map((userItem) => (
            <Card key={userItem.id}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <UserIcon className="h-5 w-5" />
                  {userItem.full_name || 'Sem nome'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Mail className="h-4 w-4" />
                  {userItem.email}
                </div>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  <Badge variant={userItem.is_admin ? 'default' : 'secondary'}>
                    {userItem.is_admin ? 'Administrador' : 'Usuário'}
                  </Badge>
                </div>
                {userItem.created_at && (
                  <p className="text-xs text-muted-foreground">
                    Criado em {new Date(userItem.created_at).toLocaleDateString('pt-BR')}
                  </p>
                )}

                {/* Botões de gerenciamento de roles */}
                {userItem.id !== user?.id && (
                  <div className="pt-2 border-t">
                    {userItem.is_admin ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full gap-2"
                        onClick={() => handleDemoteFromAdmin(userItem)}
                      >
                        <ShieldOff className="h-4 w-4" />
                        Remover Admin
                      </Button>
                    ) : (
                      <Button
                        variant="default"
                        size="sm"
                        className="w-full gap-2"
                        onClick={() => handlePromoteToAdmin(userItem)}
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Tornar Admin
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {users.length === 0 && (
          <div className="text-center py-12">
            <UserIcon className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">Nenhum usuário encontrado</p>
          </div>
        )}
      </div>

      {/* Dialog de confirmação */}
      <AlertDialog open={alertDialogOpen} onOpenChange={setAlertDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {alertAction === 'promote' ? 'Promover a Administrador?' : 'Remover Permissões de Admin?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {alertAction === 'promote' ? (
                <>
                  Você está prestes a dar permissões de administrador para{' '}
                  <strong>{selectedUser?.full_name || selectedUser?.email}</strong>.
                  <br />
                  <br />
                  Administradores podem:
                  <ul className="list-disc list-inside mt-2 space-y-1">
                    <li>Gerenciar todos os clientes</li>
                    <li>Criar e deletar contas de clientes</li>
                    <li>Acessar qualquer CRM</li>
                    <li>Gerenciar usuários e permissões</li>
                  </ul>
                </>
              ) : (
                <>
                  Você está prestes a remover as permissões de administrador de{' '}
                  <strong>{selectedUser?.full_name || selectedUser?.email}</strong>.
                  <br />
                  <br />
                  Este usuário voltará a ter apenas permissões de usuário comum.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRoleChange}>
              Confirmar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useTeam } from '@/hooks/useTeam';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Edit, Users, Trash2, Key, Eye, EyeOff } from 'lucide-react';
import { Profile } from '@/types/lead';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

export default function Team() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { profiles, loading, updateProfile, createMember, deleteMember, changePassword } = useTeam();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showMemberPassword, setShowMemberPassword] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  const handleEdit = (profile: Profile) => {
    setSelectedProfile(profile);
    setFullName(profile.full_name || '');
    setEditDialogOpen(true);
  };

  const handleSave = async () => {
    if (!selectedProfile) return;
    
    await updateProfile(selectedProfile.id, { full_name: fullName });
    setEditDialogOpen(false);
  };

  const handleAddMember = async () => {
    if (!newMemberName.trim() || !newMemberEmail.trim() || !newMemberPassword.trim()) {
      toast.error('Preencha todos os campos');
      return;
    }

    if (newMemberPassword.length < 6) {
      toast.error('A senha deve ter no mínimo 6 caracteres');
      return;
    }

    setSubmitting(true);
    try {
      await createMember(newMemberName, newMemberEmail, newMemberPassword);
      setAddDialogOpen(false);
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberPassword('');
    } catch (error) {
      // Error already handled in createMember
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = (profile: Profile) => {
    setSelectedProfile(profile);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedProfile) return;
    
    setSubmitting(true);
    try {
      await deleteMember(selectedProfile.id);
      setDeleteDialogOpen(false);
      setSelectedProfile(null);
    } catch (error) {
      // Error already handled in deleteMember
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordClick = (profile: Profile) => {
    setSelectedProfile(profile);
    setNewPassword('');
    setConfirmPassword('');
    setPasswordDialogOpen(true);
  };

  const handlePasswordChange = async () => {
    if (!selectedProfile) return;

    if (!newPassword.trim() || !confirmPassword.trim()) {
      toast.error('Preencha todos os campos');
      return;
    }

    if (newPassword.length < 6) {
      toast.error('A senha deve ter no mínimo 6 caracteres');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('As senhas não coincidem');
      return;
    }

    setSubmitting(true);
    try {
      await changePassword(selectedProfile.id, newPassword);
      setPasswordDialogOpen(false);
      setSelectedProfile(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      // Error already handled in changePassword
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || loading) {
    return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
              <Users className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Gerenciar Equipe</h1>
              <p className="text-sm text-muted-foreground">
                {profiles.length} membro(s) na equipe
              </p>
            </div>
          </div>
          <Button onClick={() => setAddDialogOpen(true)} className="bg-cta hover:bg-cta-hover text-cta-foreground">
            + Adicionar Membro
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {profiles.map((profile) => {
            const isCurrentUser = user?.id === profile.id;
            
            return (
              <Card key={profile.id} className={isCurrentUser ? 'ring-2 ring-primary' : ''}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center">
                        <span className="text-primary-foreground font-bold">
                          {(profile.full_name || profile.email || 'U')[0].toUpperCase()}
                        </span>
                      </div>
                      <span className="truncate">
                        {profile.full_name || 'Sem nome'}
                        {isCurrentUser && (
                          <span className="ml-2 text-xs text-primary font-normal">(você)</span>
                        )}
                      </span>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <p className="text-sm text-muted-foreground">Email</p>
                    <p className="text-sm font-medium truncate">{profile.email || 'Não informado'}</p>
                  </div>
                  
                  {profile.created_at && (
                    <div>
                      <p className="text-sm text-muted-foreground">Membro desde</p>
                      <p className="text-sm font-medium">
                        {format(new Date(profile.created_at), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full gap-2"
                      onClick={() => handleEdit(profile)}
                    >
                      <Edit className="h-4 w-4" />
                      Editar Nome
                    </Button>
                    
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full gap-2"
                      onClick={() => handlePasswordClick(profile)}
                    >
                      <Key className="h-4 w-4" />
                      Alterar Senha
                    </Button>
                    
                    {!isCurrentUser && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="w-full gap-2"
                        onClick={() => handleDeleteClick(profile)}
                      >
                        <Trash2 className="h-4 w-4" />
                        Excluir
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {profiles.length === 0 && (
          <Card className="p-12">
            <div className="text-center space-y-3">
              <Users className="h-12 w-12 text-muted-foreground mx-auto" />
              <h3 className="text-lg font-semibold">Nenhum membro encontrado</h3>
              <p className="text-sm text-muted-foreground">
                Não há membros cadastrados na equipe ainda.
              </p>
            </div>
          </Card>
        )}

        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Membro</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="full_name">Nome Completo</Label>
                <Input
                  id="full_name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Digite o nome completo"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={handleSave} className="bg-cta hover:bg-cta-hover text-cta-foreground">
                Salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Adicionar Novo Membro</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new_full_name">Nome Completo *</Label>
                <Input
                  id="new_full_name"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="João da Silva"
                  maxLength={100}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new_email">Email *</Label>
                <Input
                  id="new_email"
                  type="email"
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  placeholder="joao@empresa.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new_password">Senha *</Label>
                <div className="relative">
                  <Input
                    id="new_password"
                    type={showMemberPassword ? 'text' : 'password'}
                    value={newMemberPassword}
                    onChange={(e) => setNewMemberPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    minLength={6}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMemberPassword(!showMemberPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showMemberPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddDialogOpen(false)} disabled={submitting}>
                Cancelar
              </Button>
              <Button onClick={handleAddMember} disabled={submitting} className="bg-cta hover:bg-cta-hover text-cta-foreground">
                {submitting ? 'Adicionando...' : 'Adicionar Membro'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Alterar Senha</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Alterando senha de: <strong>{selectedProfile?.full_name || selectedProfile?.email}</strong>
              </p>
              <div className="space-y-2">
                <Label htmlFor="new_password_input">Nova Senha *</Label>
                <div className="relative">
                  <Input
                    id="new_password_input"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    minLength={6}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm_password">Confirmar Senha *</Label>
                <div className="relative">
                  <Input
                    id="confirm_password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Digite a senha novamente"
                    minLength={6}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPasswordDialogOpen(false)} disabled={submitting}>
                Cancelar
              </Button>
              <Button onClick={handlePasswordChange} disabled={submitting} className="bg-cta hover:bg-cta-hover text-cta-foreground">
                {submitting ? 'Salvando...' : 'Salvar Nova Senha'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Confirmar Exclusão</AlertDialogTitle>
              <AlertDialogDescription>
                Tem certeza que deseja excluir <strong>{selectedProfile?.full_name || selectedProfile?.email}</strong>?
                <br />
                Esta ação não pode ser desfeita e o membro perderá acesso ao sistema.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={submitting}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteConfirm}
                disabled={submitting}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {submitting ? 'Excluindo...' : 'Excluir'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </MainLayout>
  );
}

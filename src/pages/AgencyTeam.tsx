import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Trash2, Shield, UserCog, Key, Eye, EyeOff, MessageCircle } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AdminSidebar } from '@/components/layout/AdminSidebar';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useAgencyStaff, AgencyStaff } from '@/hooks/useAgencyStaff';
import { StaffPermissionsDialog } from '@/components/admin/StaffPermissionsDialog';
import { ClientPermissionsForm, ClientPermission } from '@/components/admin/ClientPermissionsForm';
import { toast } from 'sonner';
import { StaffPortfolioCard } from '@/components/admin/StaffPortfolioCard';

const roleLabels: Record<string, string> = {
  owner: 'Dono',
  admin: 'Administrador',
  colaborador: 'Colaborador',
};

const roleBadgeVariants: Record<string, 'default' | 'secondary' | 'outline'> = {
  owner: 'default',
  admin: 'secondary',
  colaborador: 'outline',
};

export default function AgencyTeam() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { staff, loading, addStaff, updateStaff, deleteStaff, changeStaffPassword } = useAgencyStaff();

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [permissionsDialogOpen, setPermissionsDialogOpen] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<AgencyStaff | null>(null);

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('colaborador');
  const [newPermissions, setNewPermissions] = useState<ClientPermission[]>([]);
  const [newWhatsappPhone, setNewWhatsappPhone] = useState('');
  const [newNotifyWhatsapp, setNewNotifyWhatsapp] = useState(true);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editJobTitle, setEditJobTitle] = useState('');
  const [editWhatsappPhone, setEditWhatsappPhone] = useState('');
  const [editNotifyWhatsapp, setEditNotifyWhatsapp] = useState(true);
  const [editCanChat, setEditCanChat] = useState(false);
  const [editCanCommercial, setEditCanCommercial] = useState(false);
  const [editCanCreateTasks, setEditCanCreateTasks] = useState(true);
  const [editCanEditTasks, setEditCanEditTasks] = useState(true);
  const [editCanDeleteTasks, setEditCanDeleteTasks] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Estados para alteração de senha
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [confirmStaffPassword, setConfirmStaffPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showNewStaffPassword, setShowNewStaffPassword] = useState(false);
  const [showConfirmStaffPassword, setShowConfirmStaffPassword] = useState(false);

  // Redirect se não autenticado ou não admin
  if (!authLoading && !user) {
    navigate('/admin-login');
    return null;
  }

  if (!adminLoading && !isAdmin) {
    navigate('/admin');
    return null;
  }

  const resetAddForm = () => {
    setNewName('');
    setNewEmail('');
    setNewPassword('');
    setNewRole('colaborador');
    setNewPermissions([]);
    setNewWhatsappPhone('');
    setNewNotifyWhatsapp(true);
  };

  const handleAddStaff = async () => {
    if (newPassword.length < 6) {
      toast.error('A senha precisa ter no mínimo 6 caracteres.');
      return;
    }
    if (!newName.trim() || !newEmail.trim() || !newPassword.trim()) return;
    setSubmitting(true);
    
    const permissionsToSend = newPermissions.map(p => ({
      accountId: p.accountId,
      canDashboard: p.canDashboard,
      canLeads: p.canLeads,
      canKanban: p.canKanban,
      canWhatsapp: p.canWhatsapp,
      canCampaigns: p.canCampaigns,
      canCalendar: p.canCalendar,
      canFiles: p.canFiles,
      canFunnelConfig: p.canFunnelConfig,
      canTeam: p.canTeam,
    }));

    const result = await addStaff(
      newName, newEmail, newPassword, newRole, permissionsToSend,
      newWhatsappPhone, newNotifyWhatsapp,
    );
    setSubmitting(false);
    if (result.success) {
      setAddDialogOpen(false);
      resetAddForm();
    }
  };

  const handleEditStaff = async () => {
    if (!selectedStaff || !editName.trim()) return;
    setSubmitting(true);
    const result = await updateStaff(selectedStaff.id, { 
      name: editName,
      role: editRole,
      job_title: editJobTitle.trim() || null,
      whatsapp_phone: editWhatsappPhone.replace(/\D/g, '') || null,
      notify_whatsapp: editNotifyWhatsapp,
      can_chat: editCanChat,
      can_commercial: editCanCommercial,
      can_create_tasks: editCanCreateTasks,
      can_edit_tasks: editCanEditTasks,
      can_delete_tasks: editCanDeleteTasks,
    });
    setSubmitting(false);
    if (result.success) {
      setEditDialogOpen(false);
      setSelectedStaff(null);
    }
  };

  const handleDeleteStaff = async () => {
    if (!selectedStaff) return;
    setSubmitting(true);
    await deleteStaff(selectedStaff.id);
    setSubmitting(false);
    setDeleteDialogOpen(false);
    setSelectedStaff(null);
  };

  const openEditDialog = (member: AgencyStaff) => {
    setSelectedStaff(member);
    setEditName(member.name);
    setEditRole(member.role);
    setEditJobTitle(member.job_title || '');
    setEditWhatsappPhone(member.whatsapp_phone || '');
    setEditNotifyWhatsapp(member.notify_whatsapp ?? true);
    setEditCanChat(member.can_chat ?? false);
    setEditCanCommercial(member.can_commercial ?? false);
    setEditCanCreateTasks(member.can_create_tasks ?? true);
    setEditCanEditTasks(member.can_edit_tasks ?? true);
    setEditCanDeleteTasks(member.can_delete_tasks ?? true);
    setEditDialogOpen(true);
  };


  const openDeleteDialog = (member: AgencyStaff) => {
    setSelectedStaff(member);
    setDeleteDialogOpen(true);
  };

  const openPermissionsDialog = (member: AgencyStaff) => {
    setSelectedStaff(member);
    setPermissionsDialogOpen(true);
  };

  const openPasswordDialog = (member: AgencyStaff) => {
    setSelectedStaff(member);
    setNewStaffPassword('');
    setConfirmStaffPassword('');
    setShowNewStaffPassword(false);
    setShowConfirmStaffPassword(false);
    setPasswordDialogOpen(true);
  };

  const handleChangePassword = async () => {
    if (!selectedStaff || !selectedStaff.user_id) {
      toast.error('Funcionário não possui usuário vinculado');
      return;
    }

    if (!newStaffPassword || newStaffPassword.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres');
      return;
    }

    if (newStaffPassword !== confirmStaffPassword) {
      toast.error('As senhas não coincidem');
      return;
    }

    setSubmitting(true);
    const result = await changeStaffPassword(selectedStaff.user_id, newStaffPassword);
    setSubmitting(false);

    if (result.success) {
      setPasswordDialogOpen(false);
      setSelectedStaff(null);
      setNewStaffPassword('');
      setConfirmStaffPassword('');
    }
  };

  if (authLoading || adminLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AdminSidebar />
        <main className="flex-1 p-6">
          <div className="flex items-center gap-4 mb-6">
            <SidebarTrigger />
            <div className="flex items-center gap-2">
              <UserCog className="h-6 w-6 text-primary" />
              <h1 className="text-2xl font-bold">Equipe da Agência</h1>
            </div>
            <Button 
              className="ml-auto" 
              onClick={() => setAddDialogOpen(true)}
            >
              <Plus className="h-4 w-4 mr-2" />
              Novo Funcionário
            </Button>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map(i => (
                <Skeleton key={i} className="h-32" />
              ))}
            </div>
          ) : staff.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <UserCog className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-lg font-medium text-muted-foreground">
                  Nenhum funcionário cadastrado
                </p>
                <Button 
                  className="mt-4" 
                  onClick={() => setAddDialogOpen(true)}
                >
                  Adicionar Funcionário
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {staff.map(member => (
                <Card key={member.id}>
                  <CardContent className="pt-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold truncate">{member.name}</h3>
                          <Badge variant={roleBadgeVariants[member.role] || 'outline'}>
                            {roleLabels[member.role] || member.role}
                          </Badge>
                        </div>
                        {member.job_title && <p className="text-sm font-medium text-primary truncate">{member.job_title}</p>}
                        <p className="text-sm text-muted-foreground truncate">{member.email}</p>
                        <div className="flex items-center gap-1 mt-1 text-xs">
                          <MessageCircle className={`h-3 w-3 ${member.whatsapp_phone ? 'text-emerald-600' : 'text-muted-foreground/40'}`} />
                          <span className={member.whatsapp_phone ? 'text-muted-foreground' : 'text-muted-foreground/60'}>
                            {member.whatsapp_phone || 'WhatsApp não cadastrado'}
                          </span>
                        </div>
                        {!member.is_active && (
                          <Badge variant="destructive" className="mt-2">Inativo</Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2 mt-4">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => openPermissionsDialog(member)}
                      >
                        <Shield className="h-4 w-4 mr-1" />
                        Permissões
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => openEditDialog(member)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => openPasswordDialog(member)}
                        title="Alterar Senha"
                      >
                        <Key className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => openDeleteDialog(member)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {!loading && staff.length > 0 && <StaffPortfolioCard staff={staff} />}

          {/* Add Dialog - Expandido com permissões */}
          <Dialog open={addDialogOpen} onOpenChange={(open) => {
            setAddDialogOpen(open);
            if (!open) resetAddForm();
          }}>
            <DialogContent className="max-w-2xl max-h-[90vh]">
              <DialogHeader>
                <DialogTitle>Novo Funcionário</DialogTitle>
              </DialogHeader>
              <ScrollArea className="max-h-[calc(90vh-10rem)]">
                <div className="space-y-6 py-4 pr-4">
                  {/* Dados Básicos */}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="name">Nome</Label>
                      <Input
                        id="name"
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        placeholder="Nome completo"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">E-mail</Label>
                      <Input
                        id="email"
                        type="email"
                        value={newEmail}
                        onChange={e => setNewEmail(e.target.value)}
                        placeholder="email@exemplo.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="password">Senha</Label>
                      <div className="relative">
                        <Input
                          id="password"
                          type={showPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={e => setNewPassword(e.target.value)}
                          placeholder="Mínimo 6 caracteres"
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
                      {newPassword.length > 0 && newPassword.length < 6 && (
                        <p className="text-xs text-destructive">A senha precisa ter no mínimo 6 caracteres.</p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="role">Papel</Label>
                      <Select value={newRole} onValueChange={setNewRole}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="colaborador">Colaborador</SelectItem>
                          <SelectItem value="admin">Administrador</SelectItem>
                          <SelectItem value="owner">Dono</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* WhatsApp para receber avisos do agente */}
                  <div className="pt-4 border-t space-y-3">
                    <div className="flex items-center gap-2">
                      <MessageCircle className="h-4 w-4 text-emerald-600" />
                      <h4 className="font-medium">Avisos no WhatsApp</h4>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 items-end">
                      <div className="space-y-2">
                        <Label htmlFor="new-whatsapp">WhatsApp (com DDD)</Label>
                        <Input
                          id="new-whatsapp"
                          value={newWhatsappPhone}
                          onChange={e => setNewWhatsappPhone(e.target.value)}
                          placeholder="11999998888"
                        />
                        <p className="text-xs text-muted-foreground">Só números, com DDD. Ex: 11999998888.</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Switch
                          id="new-notify"
                          checked={newNotifyWhatsapp}
                          onCheckedChange={setNewNotifyWhatsapp}
                        />
                        <Label htmlFor="new-notify" className="cursor-pointer">Receber avisos de tarefas</Label>
                      </div>
                    </div>
                  </div>

                  {/* Permissões por Cliente */}
                  <div className="pt-4 border-t">
                    <ClientPermissionsForm
                      permissions={newPermissions}
                      onChange={setNewPermissions}
                    />
                  </div>
                </div>
              </ScrollArea>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAddDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={handleAddStaff} disabled={submitting}>
                  {submitting ? 'Adicionando...' : 'Adicionar'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Edit Dialog */}
          <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Editar Funcionário</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="edit-name">Nome</Label>
                  <Input
                    id="edit-name"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-job">Cargo</Label>
                  <Input id="edit-job" list="job-titles" value={editJobTitle} onChange={e => setEditJobTitle(e.target.value)} placeholder="Ex.: Social Media" />
                  <datalist id="job-titles">
                    {['Social Media','Gestor de Tráfego','Video Maker','Designer','Comercial','SDR','CS','Administrativo'].map(j => <option key={j} value={j} />)}
                  </datalist>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-role">Papel</Label>
                  <Select value={editRole} onValueChange={setEditRole}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="colaborador">Colaborador</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                      <SelectItem value="owner">Dono</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 pt-2 border-t">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="h-4 w-4 text-emerald-600" />
                    <Label htmlFor="edit-whatsapp">WhatsApp (avisos do agente)</Label>
                  </div>
                  <Input
                    id="edit-whatsapp"
                    value={editWhatsappPhone}
                    onChange={e => setEditWhatsappPhone(e.target.value)}
                    placeholder="11999998888"
                  />
                  <div className="flex items-center gap-3 pt-2">
                    <Switch
                      id="edit-notify"
                      checked={editNotifyWhatsapp}
                      onCheckedChange={setEditNotifyWhatsapp}
                    />
                    <Label htmlFor="edit-notify" className="cursor-pointer">Receber avisos de tarefas no WhatsApp</Label>
                  </div>
                </div>
                <div className="space-y-2 pt-2 border-t">
                  <div className="flex items-center gap-3">
                    <Switch
                      id="edit-can-chat"
                      checked={editCanChat}
                      onCheckedChange={setEditCanChat}
                    />
                    <Label htmlFor="edit-can-chat" className="cursor-pointer">Acesso ao Chat da Equipe</Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Permite abrir a tela de Chat da Equipe, criar canais e conversas privadas.
                  </p>
                </div>
                <div className="space-y-2 pt-2 border-t">
                  <div className="flex items-center gap-3">
                    <Switch
                      id="edit-can-commercial"
                      checked={editCanCommercial || editRole === 'owner' || editRole === 'admin'}
                      disabled={editRole === 'owner' || editRole === 'admin'}
                      onCheckedChange={setEditCanCommercial}
                    />
                    <Label htmlFor="edit-can-commercial" className="cursor-pointer">Acesso ao Comercial</Label>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Roteiro do closer, propostas, preços e reuniões comerciais. Owner e Admin já têm acesso.
                  </p>
                </div>
                <div className="space-y-3 pt-2 border-t">
                  <Label className="text-sm font-medium">Gestão de Tarefas</Label>
                  <div className="flex items-center gap-3">
                    <Switch
                      id="edit-can-create-tasks"
                      checked={editCanCreateTasks}
                      onCheckedChange={setEditCanCreateTasks}
                    />
                    <Label htmlFor="edit-can-create-tasks" className="cursor-pointer">Pode criar cards</Label>
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch
                      id="edit-can-edit-tasks"
                      checked={editCanEditTasks}
                      onCheckedChange={setEditCanEditTasks}
                    />
                    <Label htmlFor="edit-can-edit-tasks" className="cursor-pointer">Pode editar cards</Label>
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch
                      id="edit-can-delete-tasks"
                      checked={editCanDeleteTasks}
                      onCheckedChange={setEditCanDeleteTasks}
                    />
                    <Label htmlFor="edit-can-delete-tasks" className="cursor-pointer">Pode excluir cards</Label>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={handleEditStaff} disabled={submitting}>
                  {submitting ? 'Salvando...' : 'Salvar'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Delete Dialog */}
          <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remover Funcionário</AlertDialogTitle>
                <AlertDialogDescription>
                  Tem certeza que deseja remover {selectedStaff?.name}? 
                  Esta ação não pode ser desfeita.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteStaff} disabled={submitting}>
                  {submitting ? 'Removendo...' : 'Remover'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* Permissions Dialog */}
          <StaffPermissionsDialog
            open={permissionsDialogOpen}
            onOpenChange={setPermissionsDialogOpen}
            staff={selectedStaff}
          />

          {/* Password Change Dialog */}
          <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Alterar Senha</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <p className="text-sm text-muted-foreground">
                  Alterando senha de: <strong>{selectedStaff?.name}</strong>
                </p>
                <div className="space-y-2">
                  <Label>Nova Senha *</Label>
                  <div className="relative">
                    <Input
                      type={showNewStaffPassword ? 'text' : 'password'}
                      value={newStaffPassword}
                      onChange={(e) => setNewStaffPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewStaffPassword(!showNewStaffPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showNewStaffPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Confirmar Senha *</Label>
                  <div className="relative">
                    <Input
                      type={showConfirmStaffPassword ? 'text' : 'password'}
                      value={confirmStaffPassword}
                      onChange={(e) => setConfirmStaffPassword(e.target.value)}
                      placeholder="Digite a senha novamente"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmStaffPassword(!showConfirmStaffPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showConfirmStaffPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setPasswordDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={handleChangePassword} disabled={submitting}>
                  {submitting ? 'Salvando...' : 'Salvar Nova Senha'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </main>
      </div>
    </SidebarProvider>
  );
}

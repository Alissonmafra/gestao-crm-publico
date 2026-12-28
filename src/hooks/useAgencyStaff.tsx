import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export interface AgencyStaff {
  id: string;
  user_id: string | null;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  whatsapp_phone: string | null;
  notify_whatsapp: boolean;
  can_chat: boolean;
  can_commercial?: boolean;
  can_create_tasks: boolean;
  can_edit_tasks: boolean;
  can_delete_tasks: boolean;
  job_title: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface StaffClientPermission {
  id: string;
  staff_id: string;
  account_id: string;
  can_dashboard: boolean;
  can_leads: boolean;
  can_kanban: boolean;
  can_whatsapp: boolean;
  can_campaigns: boolean;
  can_calendar: boolean;
  can_files: boolean;
  can_funnel_config: boolean;
  can_team: boolean;
  can_video_schedule: boolean;
  account?: {
    id: string;
    name: string;
    slug: string;
  };
}

export function useAgencyStaff() {
  const [staff, setStaff] = useState<AgencyStaff[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchStaff = useCallback(async () => {
    setLoading(true);
    try {
      // Duas tentativas antes de avisar o usuário: falha momentânea de rede
      // não precisa virar erro na tela.
      let lastError: any = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) await new Promise((r) => setTimeout(r, 1200));
        const { data, error } = await supabase
          .from('agency_staff')
          .select('*')
          .order('created_at', { ascending: false });
        if (!error) {
          setStaff(data || []);
          return;
        }
        lastError = error;
      }
      throw lastError;
    } catch (error: any) {
      console.error('Error fetching agency staff:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível carregar a equipe da agência',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const addStaff = async (
    name: string, 
    email: string, 
    password: string, 
    role: string,
    permissions?: Array<{
      accountId: string;
      canDashboard: boolean;
      canLeads: boolean;
      canKanban: boolean;
      canWhatsapp: boolean;
      canCampaigns: boolean;
      canCalendar: boolean;
      canFiles: boolean;
      canFunnelConfig: boolean;
      canTeam: boolean;
    }>,
    whatsappPhone?: string,
    notifyWhatsapp?: boolean,
  ) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Não autenticado');

      const response = await supabase.functions.invoke('add-agency-staff', {
        body: { name, email, password, role, permissions, whatsappPhone, notifyWhatsapp },
      });

      if (response.error) {
        let msg = response.error.message || 'Erro ao adicionar funcionário';
        try {
          const ctx: any = (response.error as any).context;
          if (ctx?.json) { const b = await ctx.json(); if (b?.error) msg = b.error; }
        } catch { /* ignore */ }
        throw new Error(msg);
      }

      if (response.data?.error) {
        throw new Error(response.data.error);
      }

      toast({
        title: 'Sucesso',
        description: 'Funcionário adicionado com sucesso',
      });

      await fetchStaff();
      return { success: true };
    } catch (error: any) {
      console.error('Error adding staff:', error);
      toast({
        title: 'Erro',
        description: error.message || 'Não foi possível adicionar funcionário',
        variant: 'destructive',
      });
      return { success: false, error: error.message };
    }
  };

  const updateStaff = async (staffId: string, updates: Partial<AgencyStaff>) => {
    try {
      const { error } = await supabase
        .from('agency_staff')
        .update(updates)
        .eq('id', staffId);

      if (error) throw error;

      toast({
        title: 'Sucesso',
        description: 'Funcionário atualizado com sucesso',
      });

      await fetchStaff();
      return { success: true };
    } catch (error: any) {
      console.error('Error updating staff:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível atualizar funcionário',
        variant: 'destructive',
      });
      return { success: false };
    }
  };

  const deleteStaff = async (staffId: string) => {
    try {
      const { error } = await supabase
        .from('agency_staff')
        .delete()
        .eq('id', staffId);

      if (error) throw error;

      toast({
        title: 'Sucesso',
        description: 'Funcionário removido com sucesso',
      });

      await fetchStaff();
      return { success: true };
    } catch (error: any) {
      console.error('Error deleting staff:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível remover funcionário',
        variant: 'destructive',
      });
      return { success: false };
    }
  };

  const getStaffPermissions = async (staffId: string): Promise<StaffClientPermission[]> => {
    try {
      const { data, error } = await supabase
        .from('staff_client_permissions')
        .select(`
          *,
          account:accounts(id, name, slug)
        `)
        .eq('staff_id', staffId);

      if (error) throw error;
      return (data as any[]) || [];
    } catch (error: any) {
      console.error('Error fetching staff permissions:', error);
      return [];
    }
  };

  const saveStaffPermissions = async (
    staffId: string, 
    permissions: Array<{
      account_id: string;
      can_dashboard: boolean;
      can_leads: boolean;
      can_kanban: boolean;
      can_whatsapp: boolean;
      can_campaigns: boolean;
      can_calendar: boolean;
      can_files: boolean;
      can_funnel_config: boolean;
      can_team: boolean;
      can_video_schedule: boolean;
    }>
  ) => {
    try {
      // Deletar permissões existentes
      await supabase
        .from('staff_client_permissions')
        .delete()
        .eq('staff_id', staffId);

      // Inserir novas permissões
      if (permissions.length > 0) {
        const { error } = await supabase
          .from('staff_client_permissions')
          .insert(
            permissions.map(p => ({
              staff_id: staffId,
              ...p,
            }))
          );

        if (error) throw error;
      }

      toast({
        title: 'Sucesso',
        description: 'Permissões atualizadas com sucesso',
      });

      return { success: true };
    } catch (error: any) {
      console.error('Error saving permissions:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível salvar permissões',
        variant: 'destructive',
      });
      return { success: false };
    }
  };

  const changeStaffPassword = async (userId: string, newPassword: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('manage-team-member', {
        body: { action: 'change-password', targetUserId: userId, newPassword }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      
      toast({
        title: 'Sucesso',
        description: 'Senha alterada com sucesso',
      });
      return { success: true };
    } catch (error: any) {
      console.error('Error changing staff password:', error);
      toast({
        title: 'Erro',
        description: error.message || 'Não foi possível alterar a senha',
        variant: 'destructive',
      });
      return { success: false };
    }
  };

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  return {
    staff,
    loading,
    fetchStaff,
    addStaff,
    updateStaff,
    deleteStaff,
    getStaffPermissions,
    saveStaffPermissions,
    changeStaffPassword,
  };
}

import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Profile } from '@/types/lead';
import { toast } from 'sonner';
import { useCurrentAccount } from './useCurrentAccount';
import { extractFunctionErrorMessage } from '@/lib/edgeFunctionError';

export function useTeam() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentAccountId } = useCurrentAccount();

  useEffect(() => {
    if (currentAccountId) {
      loadProfiles();

      const channel = supabase
        .channel('profiles-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
          loadProfiles();
        })
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    } else {
      setLoading(false);
      setProfiles([]);
    }
  }, [currentAccountId]);

  const loadProfiles = async () => {
    if (!currentAccountId) {
      setProfiles([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('account_id', currentAccountId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProfiles((data || []) as Profile[]);
    } catch (error) {
      console.error('Erro ao carregar perfis:', error);
      toast.error('Erro ao carregar perfis da equipe');
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async (id: string, data: Partial<Profile>) => {
    try {
      if (typeof data.full_name === 'string') {
        const { data: res, error } = await supabase.functions.invoke('manage-team-member', {
          body: { action: 'update-name', targetUserId: id, fullName: data.full_name }
        });
        if (error) throw new Error(await extractFunctionErrorMessage(error, 'Erro ao atualizar perfil'));
        if (res?.error) throw new Error(res.error);
      } else {
        const { error } = await supabase
          .from('profiles')
          .update(data)
          .eq('id', id);
        if (error) throw error;
      }

      toast.success('Perfil atualizado com sucesso!');
      await loadProfiles();
    } catch (error: any) {
      console.error('Erro ao atualizar perfil:', error);
      toast.error(error.message || 'Erro ao atualizar perfil');
    }
  };

  const createMember = async (fullName: string, email: string, password: string) => {
    if (!currentAccountId) {
      toast.error('Nenhuma conta selecionada');
      throw new Error('No account selected');
    }

    try {
      const { data, error } = await supabase.functions.invoke('add-team-member', {
        body: { fullName, email, password, accountId: currentAccountId }
      });

      if (error) throw new Error(await extractFunctionErrorMessage(error, 'Erro ao adicionar membro'));
      if (data?.error) throw new Error(data.error);
      
      toast.success('Membro adicionado com sucesso!');
      await loadProfiles();
    } catch (error: any) {
      console.error('Erro ao criar membro:', error);
      toast.error(error.message || 'Erro ao adicionar membro');
      throw error;
    }
  };

  const deleteMember = async (userId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('manage-team-member', {
        body: { action: 'delete', targetUserId: userId }
      });

      if (error) throw new Error(await extractFunctionErrorMessage(error, 'Erro ao excluir membro'));
      if (data?.error) throw new Error(data.error);
      
      toast.success('Membro excluído com sucesso!');
      await loadProfiles();
    } catch (error: any) {
      console.error('Erro ao excluir membro:', error);
      toast.error(error.message || 'Erro ao excluir membro');
      throw error;
    }
  };

  const changePassword = async (userId: string, newPassword: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('manage-team-member', {
        body: { action: 'change-password', targetUserId: userId, newPassword }
      });

      if (error) throw new Error(await extractFunctionErrorMessage(error, 'Erro ao alterar senha'));
      if (data?.error) throw new Error(data.error);
      
      toast.success('Senha alterada com sucesso!');
    } catch (error: any) {
      console.error('Erro ao alterar senha:', error);
      toast.error(error.message || 'Erro ao alterar senha');
      throw error;
    }
  };

  return { profiles, loading, updateProfile, createMember, deleteMember, changePassword };
}

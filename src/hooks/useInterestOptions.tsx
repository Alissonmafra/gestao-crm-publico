import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { toast } from 'sonner';

export interface InterestOption {
  id: string;
  account_id: string;
  name: string;
  order_index: number;
  created_at: string;
}

export function useInterestOptions() {
  const [options, setOptions] = useState<InterestOption[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentAccountId } = useCurrentAccount();

  const loadOptions = async () => {
    if (!currentAccountId) {
      setOptions([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('lead_interest_options')
        .select('*')
        .eq('account_id', currentAccountId)
        .order('order_index', { ascending: true });

      if (error) throw error;
      setOptions(data || []);
    } catch (error) {
      console.error('Erro ao carregar opções de interesse:', error);
      toast.error('Erro ao carregar opções de interesse');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOptions();

    const channel = supabase
      .channel('lead_interest_options_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'lead_interest_options',
        },
        () => {
          loadOptions();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentAccountId]);

  const createOption = async (option: { name: string; order_index: number }) => {
    if (!currentAccountId) {
      toast.error('Nenhuma conta selecionada');
      return;
    }

    try {
      const { error } = await supabase
        .from('lead_interest_options')
        .insert({
          account_id: currentAccountId,
          name: option.name,
          order_index: option.order_index,
        });

      if (error) throw error;
      toast.success('Opção criada com sucesso');
      await loadOptions();
    } catch (error) {
      console.error('Erro ao criar opção:', error);
      toast.error('Erro ao criar opção');
      throw error;
    }
  };

  const updateOption = async (id: string, updates: Partial<InterestOption>) => {
    try {
      const { error } = await supabase
        .from('lead_interest_options')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
      toast.success('Opção atualizada com sucesso');
      await loadOptions();
    } catch (error) {
      console.error('Erro ao atualizar opção:', error);
      toast.error('Erro ao atualizar opção');
      throw error;
    }
  };

  const deleteOption = async (id: string) => {
    try {
      const { error } = await supabase
        .from('lead_interest_options')
        .delete()
        .eq('id', id);

      if (error) throw error;
      toast.success('Opção removida com sucesso');
      await loadOptions();
    } catch (error) {
      console.error('Erro ao remover opção:', error);
      toast.error('Erro ao remover opção');
      throw error;
    }
  };

  return {
    options,
    loading,
    createOption,
    updateOption,
    deleteOption,
    refresh: loadOptions,
  };
}

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface ContentOption {
  id: string;
  name: string;
  color: string | null;
  order_index: number;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export function useContentChannels() {
  const [options, setOptions] = useState<ContentOption[]>([]);
  const [allOptions, setAllOptions] = useState<ContentOption[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOptions = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('content_channels')
        .select('id, name, color, order_index, is_active, created_at, updated_at')
        .is('account_id', null)
        .order('order_index');

      if (error) throw error;

      const mapped = (data || []).map(item => ({
        id: item.id,
        name: item.name,
        color: item.color,
        order_index: item.order_index,
        is_active: item.is_active,
        created_at: item.created_at,
        updated_at: item.updated_at,
      }));

      setAllOptions(mapped);
      setOptions(mapped.filter(o => o.is_active));
    } catch (error) {
      console.error('Error loading channels:', error);
      toast.error('Erro ao carregar canais');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOptions();

    const channel = supabase
      .channel('content_channels_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'content_channels' },
        () => loadOptions()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadOptions]);

  const createOption = async (option: { name: string; order_index?: number }) => {
    try {
      const orderIndex = option.order_index ?? allOptions.length;
      const { data, error } = await supabase
        .from('content_channels')
        .insert({
          account_id: null,
          name: option.name,
          order_index: orderIndex,
        })
        .select()
        .single();

      if (error) throw error;
      toast.success('Canal criado com sucesso');
      return data;
    } catch (error) {
      console.error('Error creating channel:', error);
      toast.error('Erro ao criar canal');
      return null;
    }
  };

  const updateOption = async (id: string, updates: Partial<ContentOption>) => {
    try {
      const { error } = await supabase
        .from('content_channels')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
      toast.success('Canal atualizado com sucesso');
      return true;
    } catch (error) {
      console.error('Error updating channel:', error);
      toast.error('Erro ao atualizar canal');
      return false;
    }
  };

  const toggleActive = async (id: string) => {
    const option = allOptions.find(o => o.id === id);
    if (!option) return false;

    try {
      const { error } = await supabase
        .from('content_channels')
        .update({ is_active: !option.is_active })
        .eq('id', id);

      if (error) throw error;
      toast.success(option.is_active ? 'Canal desativado' : 'Canal ativado');
      return true;
    } catch (error) {
      console.error('Error toggling channel:', error);
      toast.error('Erro ao alterar status do canal');
      return false;
    }
  };

  return {
    options,
    allOptions,
    loading,
    createOption,
    updateOption,
    toggleActive,
    refresh: loadOptions,
  };
}

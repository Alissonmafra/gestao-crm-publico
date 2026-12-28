import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { ContentOption } from './useContentChannels';

export function useContentTypes() {
  const [options, setOptions] = useState<ContentOption[]>([]);
  const [allOptions, setAllOptions] = useState<ContentOption[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOptions = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('content_types')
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
      console.error('Error loading types:', error);
      toast.error('Erro ao carregar tipos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOptions();

    const channel = supabase
      .channel('content_types_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'content_types' },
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
        .from('content_types')
        .insert({
          account_id: null,
          name: option.name,
          order_index: orderIndex,
        })
        .select()
        .single();

      if (error) throw error;
      toast.success('Tipo criado com sucesso');
      return data;
    } catch (error) {
      console.error('Error creating type:', error);
      toast.error('Erro ao criar tipo');
      return null;
    }
  };

  const updateOption = async (id: string, updates: Partial<ContentOption>) => {
    try {
      const { error } = await supabase
        .from('content_types')
        .update(updates)
        .eq('id', id);

      if (error) throw error;
      toast.success('Tipo atualizado com sucesso');
      return true;
    } catch (error) {
      console.error('Error updating type:', error);
      toast.error('Erro ao atualizar tipo');
      return false;
    }
  };

  const toggleActive = async (id: string) => {
    const option = allOptions.find(o => o.id === id);
    if (!option) return false;

    try {
      const { error } = await supabase
        .from('content_types')
        .update({ is_active: !option.is_active })
        .eq('id', id);

      if (error) throw error;
      toast.success(option.is_active ? 'Tipo desativado' : 'Tipo ativado');
      return true;
    } catch (error) {
      console.error('Error toggling type:', error);
      toast.error('Erro ao alterar status do tipo');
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

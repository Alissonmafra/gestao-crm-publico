import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useCurrentAccount } from './useCurrentAccount';
import type { Pipeline } from '@/types/lead';

const storageKey = (accountId: string) => `crm:selectedPipeline:${accountId}`;

export function usePipelines() {
  const { currentAccountId } = useCurrentAccount();
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);

  const loadPipelines = useCallback(async () => {
    if (!currentAccountId) {
      setPipelines([]);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('pipelines')
        .select('*')
        .eq('account_id', currentAccountId)
        .order('is_default', { ascending: false })
        .order('name', { ascending: true });

      if (error) throw error;
      const list = (data || []) as Pipeline[];
      setPipelines(list);

      const active = list.filter((p) => p.is_active);
      const stored = localStorage.getItem(storageKey(currentAccountId));
      const valid = active.find((p) => p.id === stored) || active.find((p) => p.is_default) || active[0];
      setSelectedPipelineId(valid ? valid.id : null);
    } catch (error) {
      console.error('Erro ao carregar funis:', error);
      toast.error('Erro ao carregar funis');
    } finally {
      setLoading(false);
    }
  }, [currentAccountId]);

  useEffect(() => {
    setLoading(true);
    loadPipelines();
  }, [loadPipelines]);

  const selectPipeline = useCallback(
    (pipelineId: string) => {
      setSelectedPipelineId(pipelineId);
      if (currentAccountId) localStorage.setItem(storageKey(currentAccountId), pipelineId);
    },
    [currentAccountId]
  );

  const createPipeline = async (input: { name: string; description?: string | null; color?: string | null }) => {
    if (!currentAccountId) {
      toast.error('Nenhuma conta selecionada');
      throw new Error('missing account');
    }

    const { data, error } = await supabase
      .from('pipelines')
      .insert({
        account_id: currentAccountId,
        name: input.name.trim(),
        description: input.description || null,
        color: input.color || '#2563eb',
        is_default: pipelines.length === 0,
      })
      .select('*')
      .single();

    if (error) {
      console.error('Erro ao criar funil:', error);
      toast.error(`Erro ao criar funil: ${error.message}`);
      throw error;
    }

    toast.success('Funil criado');
    await loadPipelines();
    if (data?.id) selectPipeline(data.id);
    return data as Pipeline;
  };

  const updatePipeline = async (id: string, updates: Partial<Pipeline>) => {
    const { id: _ignored, created_at, updated_at, account_id, ...safe } = updates as any;
    const { error } = await supabase.from('pipelines').update(safe).eq('id', id);
    if (error) {
      console.error('Erro ao atualizar funil:', error);
      toast.error(`Erro ao atualizar funil: ${error.message}`);
      throw error;
    }
    toast.success('Funil atualizado');
    await loadPipelines();
  };

  const setDefaultPipeline = async (id: string) => {
    if (!currentAccountId) return;
    const { error: clearError } = await supabase
      .from('pipelines')
      .update({ is_default: false })
      .eq('account_id', currentAccountId);
    if (clearError) {
      toast.error('Erro ao definir funil padrão');
      throw clearError;
    }
    await updatePipeline(id, { is_default: true });
  };

  const deletePipeline = async (id: string) => {
    const { count, error: countError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('pipeline_id', id);

    if (countError) {
      toast.error('Erro ao verificar leads do funil');
      throw countError;
    }

    if ((count ?? 0) > 0) {
      toast.error('Não é possível excluir um funil com leads. Transfira os leads primeiro.');
      return;
    }

    const { error } = await supabase.from('pipelines').delete().eq('id', id);
    if (error) {
      console.error('Erro ao excluir funil:', error);
      toast.error(`Erro ao excluir funil: ${error.message}`);
      throw error;
    }
    toast.success('Funil excluído');
    await loadPipelines();
  };

  const activePipelines = useMemo(() => pipelines.filter((p) => p.is_active), [pipelines]);
  const selectedPipeline = useMemo(
    () => pipelines.find((p) => p.id === selectedPipelineId) || null,
    [pipelines, selectedPipelineId]
  );

  return {
    pipelines,
    activePipelines,
    loading,
    selectedPipelineId,
    selectedPipeline,
    selectPipeline,
    createPipeline,
    updatePipeline,
    setDefaultPipeline,
    deletePipeline,
    refresh: loadPipelines,
  };
}

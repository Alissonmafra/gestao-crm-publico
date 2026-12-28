import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { PipelineStage } from '@/types/lead';
import { toast } from 'sonner';
import { useCurrentAccount } from './useCurrentAccount';
import { withTimeout } from '@/lib/withTimeout';

export function usePipelineStages(pipelineId?: string | null) {
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentAccountId } = useCurrentAccount();

  const loadStages = async () => {
    if (!currentAccountId) {
      setLoading(false);
      return;
    }

    try {
      let query = supabase
        .from('pipeline_stages')
        .select('*')
        .eq('account_id', currentAccountId);

      if (pipelineId) {
        query = query.eq('pipeline_id', pipelineId);
      }

      const { data, error } = await withTimeout(
        query.order('order_index', { ascending: true }),
        8_000,
      );

      if (error) throw error;
      setStages((data || []) as PipelineStage[]);
    } catch (error) {
      console.error('Erro ao carregar etapas:', error);
      toast.error('Erro ao carregar etapas do funil');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStages();

    // Realtime subscription
    if (!currentAccountId) return;

    const channel = supabase
      .channel(`pipeline_stages_changes_${currentAccountId}_${pipelineId ?? 'all'}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pipeline_stages',
          filter: `account_id=eq.${currentAccountId}`,
        },
        () => {
          loadStages();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentAccountId, pipelineId]);

  const createStage = async (stage: Omit<PipelineStage, 'id' | 'created_at' | 'account_id' | 'order_index'>) => {
    try {
      if (!currentAccountId) {
        toast.error('Nenhuma conta selecionada');
        throw new Error('Account ID not found');
      }

      const targetPipelineId = stage.pipeline_id ?? pipelineId ?? null;
      if (!targetPipelineId) {
        toast.error('Selecione um funil antes de criar a etapa');
        throw new Error('Pipeline ID not found');
      }

      // Calcular a maior ordem existente
      const maxOrder = stages.length > 0 
        ? Math.max(...stages.map(s => s.order_index ?? 0))
        : -1;

      const { error } = await supabase
        .from('pipeline_stages')
        .insert({
          ...stage,
          pipeline_id: targetPipelineId,
          stage_type: stage.stage_type ?? 'normal',
          order_index: maxOrder + 1, // Sempre no final
          account_id: currentAccountId,
        });

      if (error) throw error;
      toast.success('Etapa criada com sucesso');
      await loadStages();
    } catch (error: any) {
      console.error('Erro ao criar etapa:', error);
      if (error?.code) toast.error(`Erro ao criar etapa: ${error.message}`);
      throw error;
    }
  };

  const updateStage = async (id: string, updates: Partial<Omit<PipelineStage, 'order_index'>>) => {
    try {
      // Não permitir atualização de order_index via updateStage
      const { order_index, ...safeUpdates } = updates as any;
      
      const { error } = await supabase
        .from('pipeline_stages')
        .update(safeUpdates)
        .eq('id', id);

      if (error) throw error;
      toast.success('Etapa atualizada com sucesso');
    } catch (error) {
      console.error('Erro ao atualizar etapa:', error);
      toast.error('Erro ao atualizar etapa');
      throw error;
    }
  };

  const deleteStage = async (id: string) => {
    try {
      // Verificar se existem leads com essa etapa
      const { data: leads, error: checkError } = await supabase
        .from('leads')
        .select('id')
        .eq('stage_id', id)
        .limit(1);

      if (checkError) throw checkError;

      if (leads && leads.length > 0) {
        toast.error('Não é possível deletar uma etapa com leads vinculados');
        return;
      }

      const { error } = await supabase
        .from('pipeline_stages')
        .delete()
        .eq('id', id);

      if (error) throw error;

      // Reordenar as etapas restantes (0, 1, 2, 3...)
      const remainingStages = stages
        .filter(s => s.id !== id)
        .sort((a, b) => a.order_index - b.order_index);

      for (let i = 0; i < remainingStages.length; i++) {
        if (remainingStages[i].order_index !== i) {
          await supabase
            .from('pipeline_stages')
            .update({ order_index: i })
            .eq('id', remainingStages[i].id);
        }
      }

      toast.success('Etapa deletada com sucesso');
    } catch (error) {
      console.error('Erro ao deletar etapa:', error);
      toast.error('Erro ao deletar etapa');
      throw error;
    }
  };

  const reorderStages = async (orderedStages: PipelineStage[]) => {
    try {
      // Atualizar ordem de cada etapa conforme posição no array
      for (let i = 0; i < orderedStages.length; i++) {
        if (orderedStages[i].order_index !== i) {
          await supabase
            .from('pipeline_stages')
            .update({ order_index: i })
            .eq('id', orderedStages[i].id);
        }
      }
      
      toast.success('Ordem das etapas atualizada');
      await loadStages();
    } catch (error) {
      console.error('Erro ao reordenar etapas:', error);
      toast.error('Erro ao reordenar etapas');
      throw error;
    }
  };

  return {
    stages,
    loading,
    createStage,
    updateStage,
    deleteStage,
    reorderStages,
    refresh: loadStages,
  };
}

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type CsFollowupCall = {
  id: string;
  client_id: string;
  account_id: string | null;
  scheduled_date: string;
  contact_made: boolean | null;
  notes: string | null;
  created_at: string;
};

export type CallInput = {
  client_id: string;
  account_id: string | null;
  scheduled_date: string;
  contact_made: boolean | null;
  notes: string | null;
};

const QUERY_KEY = ['cs-followup-calls'];

export function useCsFollowupCalls() {
  const queryClient = useQueryClient();

  const { data: calls = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cs_followup_calls')
        .select('*')
        .order('scheduled_date', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as CsFollowupCall[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const createCall = useMutation({
    mutationFn: async (input: CallInput) => {
      const { error } = await supabase.from('cs_followup_calls').insert(input as any);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Ligação registrada');
    },
    onError: (e: Error) => toast.error('Erro ao registrar ligação: ' + e.message),
  });

  const updateCall = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<CallInput>) => {
      const { error } = await supabase.from('cs_followup_calls').update(updates as any).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Ligação atualizada');
    },
    onError: (e: Error) => toast.error('Erro ao atualizar: ' + e.message),
  });

  const deleteCall = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cs_followup_calls').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Ligação excluída');
    },
    onError: (e: Error) => toast.error('Erro ao excluir: ' + e.message),
  });

  const updateCadence = useMutation({
    mutationFn: async ({ clientId, days }: { clientId: string; days: number | null }) => {
      const { data, error } = await supabase
        .from('agency_clients')
        .update({ cs_call_cadence_days: days })
        .eq('id', clientId)
        .select('id');
      if (error) throw error;
      if (!data?.length) throw new Error('sem permissão para alterar a cadência');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agency-clients'] });
    },
    onError: (e: Error) => toast.error('Erro ao salvar cadência: ' + e.message),
  });

  return { calls, isLoading, createCall, updateCall, deleteCall, updateCadence };
}

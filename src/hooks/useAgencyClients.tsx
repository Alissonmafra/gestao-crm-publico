import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { AgencyClient, AgencyClientContract } from '@/types/agency-client';
import { toast } from 'sonner';

const QUERY_KEY = ['agency-clients'];

export type RenewContractInput = {
  client_id: string;
  start_date: string | null;
  end_date: string | null;
  contract_months: number | null;
  monthly_value: number | null;
  monthly_value_tp: number | null;
  monthly_value_sm: number | null;
  notes?: string | null;
};

export function useAgencyClients() {
  const queryClient = useQueryClient();

  const { data: clients = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_clients')
        .select(`
          *,
          sm_responsible:sm_responsible_id(id, name),
          vm_responsible:vm_responsible_id(id, name),
          tp_responsible:tp_responsible_id(id, name),
          account:accounts(id, created_at),
          contracts:agency_client_contracts(*)
        `)
        .order('name');

      if (error) throw error;
      return data as unknown as AgencyClient[];
    },
  });

  const createClient = useMutation({
    mutationFn: async (client: Record<string, unknown>) => {
      const { data, error } = await supabase.from('agency_clients').insert(client as any).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Cliente criado com sucesso');
    },
    onError: (err: Error) => toast.error('Erro ao criar cliente: ' + err.message),
  });

  const updateClient = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Record<string, unknown>) => {
      const { error } = await supabase.from('agency_clients').update(updates as any).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Cliente atualizado com sucesso');
    },
    onError: (err: Error) => toast.error('Erro ao atualizar cliente: ' + err.message),
  });

  const deleteClient = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('agency_clients').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Cliente excluído com sucesso');
    },
    onError: (err: Error) => toast.error('Erro ao excluir cliente: ' + err.message),
  });

  const renewContract = useMutation({
    mutationFn: async (input: RenewContractInput) => {
      // Get client account_id
      const { data: client, error: clientErr } = await supabase
        .from('agency_clients')
        .select('account_id')
        .eq('id', input.client_id)
        .single();
      if (clientErr) throw clientErr;

      // Mark previous current contracts as not current
      const { error: clearErr } = await supabase
        .from('agency_client_contracts')
        .update({ is_current: false })
        .eq('client_id', input.client_id)
        .eq('is_current', true);
      if (clearErr) throw clearErr;

      // Insert new current contract
      const { error: insertErr } = await supabase.from('agency_client_contracts').insert({
        client_id: input.client_id,
        account_id: client.account_id,
        start_date: input.start_date,
        end_date: input.end_date,
        contract_months: input.contract_months,
        monthly_value: input.monthly_value,
        monthly_value_tp: input.monthly_value_tp,
        monthly_value_sm: input.monthly_value_sm,
        notes: input.notes ?? null,
        is_current: true,
      } as any);
      if (insertErr) throw insertErr;

      // Update client's headline fields with the new contract values
      const { error: updErr } = await supabase
        .from('agency_clients')
        .update({
          start_date: input.start_date,
          end_date: input.end_date,
          contract_months: input.contract_months,
          monthly_value: input.monthly_value,
          monthly_value_tp: input.monthly_value_tp,
          monthly_value_sm: input.monthly_value_sm,
        })
        .eq('id', input.client_id);
      if (updErr) throw updErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Contrato renovado com sucesso');
    },
    onError: (err: Error) => toast.error('Erro ao renovar contrato: ' + err.message),
  });

  const updateContract = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<AgencyClientContract>) => {
      const { error } = await supabase
        .from('agency_client_contracts')
        .update(updates as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Contrato atualizado');
    },
    onError: (err: Error) => toast.error('Erro ao atualizar contrato: ' + err.message),
  });

  const deleteContract = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('agency_client_contracts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Contrato excluído');
    },
    onError: (err: Error) => toast.error('Erro ao excluir contrato: ' + err.message),
  });

  return {
    clients,
    isLoading,
    createClient,
    updateClient,
    deleteClient,
    renewContract,
    updateContract,
    deleteContract,
  };
}

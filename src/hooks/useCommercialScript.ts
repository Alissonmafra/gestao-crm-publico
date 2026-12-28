import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { roteiroEfetivo, type RoteiroCloser } from '@/lib/comercial/roteiro';

/** O roteiro salvo (tabela commercial_script) com o padrão cobrindo o que faltar. */
export function useCommercialScript() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['commercial-script'],
    enabled: !!user?.id,
    queryFn: async (): Promise<RoteiroCloser> => {
      const { data, error } = await (supabase as any)
        .from('commercial_script')
        .select('content')
        .eq('id', 'geral')
        .maybeSingle();
      if (error) throw error;
      return roteiroEfetivo((data?.content as Partial<RoteiroCloser>) ?? null);
    },
  });
}

export function useSaveCommercialScript() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (roteiro: RoteiroCloser) => {
      const { data, error } = await (supabase as any)
        .from('commercial_script')
        .upsert({
          id: 'geral',
          content: {
            fases: roteiro.fases, objecoes: roteiro.objecoes, concessoes: roteiro.concessoes,
            frasesSoltas: roteiro.frasesSoltas, notas: roteiro.notas,
          },
          updated_by: user?.id ?? null,
        })
        .select('id');
      if (error) throw error;
      // RLS barrando o UPDATE não dá erro: volta 0 linhas.
      if (!data?.length) throw new Error('sem permissão para editar o roteiro');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['commercial-script'] });
      toast.success('Roteiro salvo. A equipe já vê a versão nova.');
    },
    onError: (e: Error) => toast.error(`Não consegui salvar o roteiro: ${e.message}`),
  });
}

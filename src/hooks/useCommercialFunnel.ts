import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { FunilAno } from '@/lib/comercial/funil/dados';
import type { LeadFunil } from '@/lib/comercial/funil/fontes';

/**
 * Funil Comercial (Fase 5): pedidos à edge function commercial-funnel, que
 * lê o Funil Agência da Central de Ads. O servidor guarda as respostas por
 * ~5 min; "Atualizar" sobe a `versao`, que entra na chave das consultas e
 * faz o servidor buscar de novo na Central (forcar).
 */

export type NivelOrigem = 'campaign' | 'adset' | 'ad';

export interface LinhaOrigem {
  /** id do Meta (bigint) como texto — número perderia precisão. */
  entity_id: string | null
  name: string | null
  campaign_name: string | null
  adset_name: string | null
  status: string | null
  spend: number
  impressions: number
  link_clicks: number
  leads: number
  mql: number
  agendadas: number
  realizadas: number
  vendas: number
  faturamento: number
  mql_agendadas: number
}

const CHAVE = ['commercial-funnel'] as const;
const FRESCO_MS = 5 * 60_000;

async function pedir<T>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('commercial-funnel', { body: corpo });
  if (error) {
    let msg = 'Não deu para falar com o servidor. Tente de novo.';
    try {
      const resp = await (error as any).context?.json?.();
      if (resp?.error) msg = String(resp.error);
    } catch { /* corpo não era JSON */ }
    throw new Error(msg);
  }
  if (data && data.ok === false) throw new Error(String(data.error || 'Erro desconhecido.'));
  return data as T;
}

/** Contador de "Atualizar": cada clique pede dados novos à Central. */
export function useVersaoFunil() {
  const [versao, setVersao] = useState(0);
  const atualizar = useCallback(() => setVersao((v) => v + 1), []);
  return { versao, atualizar };
}

/** As semanas do ano, no modelo do Hub (só o automático). */
export function useFunilSemanas(ano: number, versao: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...CHAVE, 'semanas', ano, versao],
    enabled: !!user?.id,
    staleTime: FRESCO_MS,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: () => pedir<FunilAno & { ok: true }>({ acao: 'semanas', ano, forcar: versao > 0 }),
  });
}

/** Os leads do ano (sem excluídos, sem dados de contato), para o filtro e as fontes. */
export function useFunilLeads(ano: number, versao: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...CHAVE, 'leads', ano, versao],
    enabled: !!user?.id,
    staleTime: FRESCO_MS,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      const r = await pedir<{ leads: LeadFunil[] }>({
        acao: 'leads', inicio: `${ano}-01-01`, fim: `${ano}-12-31`, forcar: versao > 0,
      });
      return r.leads || [];
    },
  });
}

/** Campanhas / conjuntos / anúncios do período (o relatório da Central). */
export function useFunilOrigem(inicio: string, fim: string, nivel: NivelOrigem, versao: number, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...CHAVE, 'origem', inicio, fim, nivel, versao],
    enabled: !!user?.id && enabled,
    staleTime: FRESCO_MS,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      const r = await pedir<{ linhas: Record<string, unknown>[] }>({ acao: 'origem', inicio, fim, nivel, forcar: versao > 0 });
      const n = (v: unknown) => { const x = Number(v ?? 0); return Number.isFinite(x) ? x : 0; };
      return (r.linhas || []).map((l): LinhaOrigem => ({
        entity_id: l.entity_id == null ? null : String(l.entity_id),
        name: (l.name as string) ?? null,
        campaign_name: (l.campaign_name as string) ?? null,
        adset_name: (l.adset_name as string) ?? null,
        status: (l.status as string) ?? null,
        spend: n(l.spend), impressions: n(l.impressions), link_clicks: n(l.link_clicks),
        leads: n(l.leads), mql: n(l.mql), agendadas: n(l.agendadas), realizadas: n(l.realizadas),
        vendas: n(l.vendas), faturamento: n(l.faturamento), mql_agendadas: n(l.mql_agendadas),
      }));
    },
  });
}

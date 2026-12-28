import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ContentDeliveryRow {
  accountId: string;
  clientName: string;
  tipo: 'criativos' | 'videos';
  metaSemanal: number;
  entregueSemanaAtual: number;
  metaMensal: number;
  entregueMesAtual: number;
  atrasoAcumulado: number;
  responsibleStaffId: string | null;
}

// Progresso/atraso de entregas semanais (Social Media/Video Maker), por cliente —
// calculado ao vivo via get_content_delivery_backlog (sem job/tabela nova).
export function useContentDeliveryBacklog() {
  return useQuery({
    queryKey: ['content-delivery-backlog'],
    queryFn: async () => {
      const { data: clients, error } = await supabase
        .from('agency_clients')
        .select('account_id, name, sm_responsible_id, vm_responsible_id')
        .eq('status', 'ativo')
        .or('has_social_media.eq.true,has_video_maker.eq.true')
        .not('account_id', 'is', null);
      if (error) throw error;

      const rows: ContentDeliveryRow[] = [];
      for (const c of clients || []) {
        const { data, error: rpcErr } = await supabase.rpc('get_content_delivery_backlog', {
          p_account_id: c.account_id,
        });
        if (rpcErr) { console.error(rpcErr); continue; }
        for (const r of data || []) {
          rows.push({
            accountId: c.account_id as string,
            clientName: c.name,
            tipo: r.tipo,
            metaSemanal: r.meta_semanal,
            entregueSemanaAtual: r.entregue_semana_atual,
            metaMensal: r.meta_mensal,
            entregueMesAtual: r.entregue_mes_atual,
            atrasoAcumulado: r.atraso_acumulado,
            responsibleStaffId: r.tipo === 'videos' ? c.vm_responsible_id : c.sm_responsible_id,
          });
        }
      }
      return rows;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export interface ContentDeliveryWeek {
  semana: string;
  metaCriativos: number;
  entregueCriativos: number;
  metaVideos: number;
  entregueVideos: number;
}

// Detalhamento semana a semana do atraso acumulado — só busca quando o drill-down
// é aberto (accountId truthy), pra não disparar N chamadas junto com a tabela principal.
export function useContentDeliveryWeeklyBreakdown(accountId: string | null) {
  return useQuery({
    queryKey: ['content-delivery-weekly-breakdown', accountId],
    enabled: !!accountId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_content_delivery_weekly_breakdown' as any, {
        p_account_id: accountId,
      });
      if (error) throw error;
      return (data || []).map((r: any) => ({
        semana: r.semana,
        metaCriativos: r.meta_criativos,
        entregueCriativos: r.entregue_criativos,
        metaVideos: r.meta_videos,
        entregueVideos: r.entregue_videos,
      })) as ContentDeliveryWeek[];
    },
  });
}

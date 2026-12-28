import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { PhoneForwarded } from 'lucide-react';
import { playNotificationSound } from '@/lib/notificationSound';

const POLL_INTERVAL_MS = 20000;

// Avisa (som + toast) quando o horário de "retornar" marcado num lead chega,
// enquanto o CRM estiver aberto. Só alerta o que vence a partir do momento em
// que o hook monta — não dispara em massa para follow-ups que já estavam
// atrasados antes de abrir a tela (esses continuam visíveis no badge do card).
export function useFollowUpReminders(accountId: string | null) {
  useEffect(() => {
    if (!accountId) return;

    const alerted = new Set<string>();
    const mountedAt = new Date().toISOString();
    let cancelled = false;

    async function checkDue() {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('leads')
        .select('id, nome, telefone, follow_up_date')
        .eq('account_id', accountId)
        .not('follow_up_date', 'is', null)
        .gte('follow_up_date', mountedAt)
        .lte('follow_up_date', nowIso);

      if (error || !data || cancelled) return;

      for (const lead of data) {
        if (!lead.follow_up_date) continue;
        const key = `${lead.id}-${lead.follow_up_date}`;
        if (alerted.has(key)) continue;
        alerted.add(key);

        playNotificationSound();
        toast.warning(`Hora de retornar para ${lead.nome}`, {
          description: lead.telefone,
          icon: <PhoneForwarded className="h-5 w-5" />,
          duration: 15000,
        });
      }
    }

    checkDue();
    const interval = setInterval(checkDue, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [accountId]);
}

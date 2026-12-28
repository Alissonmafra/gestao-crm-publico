import { supabase } from '@/integrations/supabase/client';

// Clientes cancelados não devem aparecer em calendários/listas cruzando
// contas (Calendário Geral, Agendamentos Vídeo Maker, etc.).
// Uma conta só é considerada cancelada quando NENHUMA ficha dela está
// ativa/pausada/prospecto — contas com ficha antiga cancelada + ficha atual
// continuam visíveis.
export async function getCancelledAccountIds(): Promise<string[]> {
  const { data } = await supabase
    .from('agency_clients')
    .select('account_id, status')
    .not('account_id', 'is', null);

  const byAccount = new Map<string, boolean>(); // accountId -> tem ficha não cancelada

  for (const row of data || []) {
    const id = row.account_id as string | null;
    if (!id) continue;
    const active = row.status !== 'cancelado';
    byAccount.set(id, (byAccount.get(id) || false) || active);
  }

  return Array.from(byAccount.entries())
    .filter(([, hasActive]) => !hasActive)
    .map(([id]) => id);
}

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { toast } from 'sonner';
import { parseTaskDate } from '@/lib/taskDate';

const PENDING_STATUSES = [
  'a_fazer',
  'em_andamento',
  'aguardando_cliente',
  'em_revisao',
  'atrasado',
];

function todayBR(): string {
  // YYYY-MM-DD em America/Sao_Paulo
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
}

export interface AlertTask {
  id: string;
  title: string;
  due_date: string | null;
  status: string;
  account_name: string | null;
  daysOverdue: number; // 0 = hoje, >0 = atrasada
}

export function useMyAgencyTasksAlert(enabled = true) {
  const { user } = useAuth();
  const { isAdmin: isGlobalAdmin, isStaff, staffId, staffRole } = useAccessProfile();
  const qc = useQueryClient();

  // Admin global (sem staff) também pode ver pendências de toda a agência
  const isAdminWithoutStaff = !isStaff && isGlobalAdmin;
  const queryEnabled = enabled && (!!staffId || isAdminWithoutStaff);
  const queryKeyId = staffId || (isAdminWithoutStaff ? `admin:${user?.id}` : null);

  const tasksQuery = useQuery({
    queryKey: ['my-agency-tasks-alert', queryKeyId],
    queryFn: async (): Promise<AlertTask[]> => {
      if (!queryEnabled) return [];
      const today = todayBR();
      let query = supabase
        .from('agency_tasks')
        .select(
          `id, title, due_date, status, account_id,
           account:accounts(name)`
        )
        .in('status', PENDING_STATUSES as any)
        .lte('due_date', today)
        .order('due_date', { ascending: true });

      if (staffId) {
        // Staff: só as próprias tarefas
        query = query.eq('assigned_to_staff_id', staffId);
      }
      // Admin global sem staff: todas as tarefas pendentes da agência

      const { data, error } = await query;

      if (error) throw error;

      const rows = data || [];

      // Enriquecer nomes via agency_clients quando o join com accounts falhar (RLS)
      const missingIds = Array.from(
        new Set(
          rows
            .filter((r: any) => !r.account?.name && r.account_id)
            .map((r: any) => r.account_id as string)
        )
      );
      const nameMap = new Map<string, string>();
      if (missingIds.length > 0) {
        const { data: clients } = await supabase
          .from('agency_clients')
          .select('account_id, name')
          .in('account_id', missingIds);
        (clients || []).forEach((c: any) => {
          if (c.account_id) nameMap.set(c.account_id, c.name);
        });
      }

      const t = new Date(today + 'T00:00:00');
      return rows.map((row: any) => {
        const due = parseTaskDate(row.due_date);
        const daysOverdue = due
          ? Math.max(0, Math.round((t.getTime() - due.getTime()) / 86400000))
          : 0;
        return {
          id: row.id,
          title: row.title,
          due_date: row.due_date,
          status: row.status,
          account_name:
            row.account?.name ?? (row.account_id ? nameMap.get(row.account_id) ?? null : null),
          daysOverdue,
        };
      });
    },
    enabled: queryEnabled,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });

  const tasks = tasksQuery.data || [];
  const overdue = tasks.filter((t) => t.daysOverdue > 0);
  const dueToday = tasks.filter((t) => t.daysOverdue === 0);
  const top3 = [...tasks].sort((a, b) => b.daysOverdue - a.daysOverdue).slice(0, 3);

  const markDone = useMutation({
    mutationFn: async (taskId: string) => {
      const { error } = await supabase
        .from('agency_tasks')
        .update({
          status: 'concluido',
          completed_at: new Date().toISOString(),
          completed_by: user?.id ?? null,
        })
        .eq('id', taskId);
      if (error) throw error;
    },
    onMutate: async (taskId) => {
      await qc.cancelQueries({ queryKey: ['my-agency-tasks-alert', queryKeyId] });
      const prev = qc.getQueryData<AlertTask[]>(['my-agency-tasks-alert', queryKeyId]);
      qc.setQueryData<AlertTask[]>(
        ['my-agency-tasks-alert', queryKeyId],
        (old) => (old || []).filter((t) => t.id !== taskId)
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) {
        qc.setQueryData(['my-agency-tasks-alert', queryKeyId], ctx.prev);
      }
      toast.error('Erro ao concluir tarefa');
    },
    onSuccess: () => {
      toast.success('Tarefa concluída');
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
    },
  });

  const isAdmin = staffRole === 'admin' || staffRole === 'owner' || isAdminWithoutStaff;

  return {
    isStaff: isStaff || isAdminWithoutStaff,
    isAdmin,
    isLoading: tasksQuery.isLoading,
    tasks,
    overdue,
    dueToday,
    total: tasks.length,
    top3,
    markDone: (id: string) => markDone.mutateAsync(id),
    refetch: () => qc.invalidateQueries({ queryKey: ['my-agency-tasks-alert', queryKeyId] }),
  };
}

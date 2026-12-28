import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type {
  AgencyTask,
  AgencyTaskWithRelations,
  AgencyTaskChecklistItem,
  AgencyTaskComment,
  AgencyTaskActivity,
  AgencyTaskAttachment,
  TaskStatus,
} from '@/types/agency-task';

export interface TaskFilters {
  search?: string;
  // 'abertos' = tudo que não está concluído (padrão da tela)
  status?: TaskStatus | 'all' | 'abertos';
  area?: string;
  priority?: string;
  assigneeStaffId?: string | 'all' | 'me' | 'unassigned';
  accountId?: string | 'all' | 'unassigned';
  startDate?: string;
  endDate?: string;
  onlyMine?: boolean;
  showArchived?: boolean;
}


export function useAgencyTasks(filters: TaskFilters = {}) {
  return useQuery({
    queryKey: ['agency-tasks', filters],
    queryFn: async () => {
      let query = supabase
        .from('agency_tasks')
        .select(
          `*,
          account:accounts(id,name),
          assignee:agency_staff(id,name,email)`
        )
        .order('due_date', { ascending: true, nullsFirst: false });

      if (filters.showArchived) query = query.eq('archived', true);
      else query = query.eq('archived', false);

      const isOverdueFilter = filters.status === 'atrasado';
      const todayBR = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
      }).format(new Date());

      if (isOverdueFilter) {
        // Filtro virtual: tudo com due_date < hoje E status != concluido
        // (inclui itens já marcados como 'atrasado' e os que ainda não foram processados pelo cron)
        query = query.lt('due_date', todayBR).neq('status', 'concluido');
      } else if (filters.status === 'abertos') {
        // Padrão da tela: esconde o histórico de concluídos (base já passa de 9 mil cartões)
        query = query.neq('status', 'concluido');
      } else if (filters.status && filters.status !== 'all') {
        query = query.eq('status', filters.status);
      }
      if (filters.area && filters.area !== 'all') query = query.eq('area', filters.area as any);
      if (filters.priority && filters.priority !== 'all')
        query = query.eq('priority', filters.priority as any);
      if (filters.accountId === 'unassigned') query = query.is('account_id', null);
      else if (filters.accountId && filters.accountId !== 'all')
        query = query.eq('account_id', filters.accountId);

      if (filters.assigneeStaffId === 'unassigned') query = query.is('assigned_to_staff_id', null);
      else if (filters.assigneeStaffId && !['all', 'me'].includes(filters.assigneeStaffId))
        query = query.eq('assigned_to_staff_id', filters.assigneeStaffId);
      if (filters.startDate && !isOverdueFilter) query = query.gte('due_date', filters.startDate);
      if (filters.endDate && !isOverdueFilter) query = query.lte('due_date', filters.endDate);
      if (filters.search) query = query.ilike('title', `%${filters.search}%`);

      // Paginar para superar o limite default de 1000 linhas do PostgREST,
      // com teto de segurança para nunca buscar a base inteira de uma vez.
      const PAGE_SIZE = 1000;
      const MAX_ROWS = 3000;
      let allRows: any[] = [];
      let from = 0;
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        const rows = data || [];
        allRows = allRows.concat(rows);
        if (rows.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
        if (allRows.length >= MAX_ROWS) break;
      }

      let result = allRows as unknown as AgencyTaskWithRelations[];

      // Resolver nomes de cliente via agency_clients (RLS de accounts pode bloquear colaboradores)
      const accountIds = Array.from(
        new Set(result.map((t) => t.account_id).filter((id): id is string => !!id))
      );
      if (accountIds.length > 0) {
        const { data: clients } = await supabase
          .from('agency_clients')
          .select('account_id, name')
          .in('account_id', accountIds);
        const nameMap = new Map<string, string>();
        (clients || []).forEach((c: any) => {
          if (c.account_id) nameMap.set(c.account_id, c.name);
        });
        result = result.map((t) => {
          if (!t.account_id) return t;
          const name = nameMap.get(t.account_id);
          if (!name) return t;
          if (!t.account || !t.account.name) {
            return { ...t, account: { id: t.account_id, name } as any };
          }
          return t;
        });
      }

      // "Minhas" filtra pelo staff logado
      if (filters.assigneeStaffId === 'me' || filters.onlyMine) {
        const { data: u } = await supabase.auth.getUser();
        if (u.user) {
          const { data: staff } = await supabase
            .from('agency_staff')
            .select('id')
            .eq('user_id', u.user.id)
            .maybeSingle();
          if (staff) result = result.filter((t) => t.assigned_to_staff_id === staff.id);
          else result = [];
        }
      }

      return result;
    },
  });
}

export function useAgencyTask(taskId: string | null) {
  return useQuery({
    queryKey: ['agency-task', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_tasks')
        .select(
          `*,
          account:accounts(id,name),
          assignee:agency_staff(id,name,email)`
        )
        .eq('id', taskId!)
        .maybeSingle();
      if (error) throw error;
      let task = data as unknown as AgencyTaskWithRelations | null;
      if (task && task.account_id && (!task.account || !task.account.name)) {
        const { data: client } = await supabase
          .from('agency_clients')
          .select('name')
          .eq('account_id', task.account_id)
          .maybeSingle();
        if (client?.name) {
          task = { ...task, account: { id: task.account_id, name: client.name } as any };
        }
      }
      return task;
    },
  });
}

export function useCreateAgencyTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<AgencyTask> & { title: string }) => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('agency_tasks')
        .insert({ ...(payload as any), created_by: u.user?.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: ['agency-tasks'] });
      const snapshots = qc.getQueriesData<AgencyTaskWithRelations[]>({ queryKey: ['agency-tasks'] });
      const tempId = `temp-${Date.now()}`;
      const optimistic = {
        id: tempId,
        status: 'a_fazer',
        ...(payload as any),
        created_at: new Date().toISOString(),
      } as unknown as AgencyTaskWithRelations;
      snapshots.forEach(([key, data]) => {
        if (!data) return;
        qc.setQueryData<AgencyTaskWithRelations[]>(key, (old) => [optimistic, ...(old || [])]);
      });
      return { snapshots, tempId };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      toast.success('Tarefa criada');
    },
    onError: (e: any, _vars, ctx: any) => {
      ctx?.snapshots?.forEach(([key, data]: any) => qc.setQueryData(key, data));
      toast.error(e.message || 'Erro ao criar tarefa');
    },
  });
}

export function useUpdateAgencyTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<AgencyTask> & { id: string }) => {
      const { error } = await supabase.from('agency_tasks').update(updates as any).eq('id', id);
      if (error) throw error;
    },
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: ['agency-tasks'] });
      const snapshots = qc.getQueriesData<AgencyTaskWithRelations[]>({ queryKey: ['agency-tasks'] });
      snapshots.forEach(([key, data]) => {
        if (!data) return;
        qc.setQueryData<AgencyTaskWithRelations[]>(key, (old) =>
          (old || []).map((t) => (t.id === vars.id ? ({ ...t, ...vars } as any) : t))
        );
      });
      const detail = qc.getQueryData<AgencyTaskWithRelations>(['agency-task', vars.id]);
      if (detail) {
        qc.setQueryData(['agency-task', vars.id], { ...detail, ...vars });
      }
      return { snapshots, detail };
    },
    onError: (e: any, vars, ctx: any) => {
      ctx?.snapshots?.forEach(([key, data]: any) => qc.setQueryData(key, data));
      if (ctx?.detail) qc.setQueryData(['agency-task', vars.id], ctx.detail);
      toast.error(e.message || 'Erro ao atualizar');
    },
    onSettled: (_d, _e, vars) => {
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      qc.invalidateQueries({ queryKey: ['agency-task', vars.id] });
      qc.invalidateQueries({ queryKey: ['agency-task-activity', vars.id] });
    },
  });
}

export function useDeleteAgencyTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('agency_tasks').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      toast.success('Tarefa excluída');
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao excluir'),
  });
}

export function useCompleteAgencyTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (taskId: string) => {
      const { data: u } = await supabase.auth.getUser();
      const userId = u.user?.id;
      const { data: task, error } = await supabase
        .from('agency_tasks')
        .update({
          status: 'concluido',
          completed_at: new Date().toISOString(),
          completed_by: userId,
        })
        .eq('id', taskId)
        .select('series_id')
        .single();
      if (error) throw error;
      // Failsafe: se for de uma série, garante que próxima ocorrência exista
      if (task?.series_id) {
        await supabase.rpc('generate_series_occurrences', {
          p_series_id: task.series_id,
          p_horizon_days: 30,
        });
      }
      return task;
    },
    onMutate: async (taskId: string) => {
      await qc.cancelQueries({ queryKey: ['agency-tasks'] });
      const snapshots = qc.getQueriesData<AgencyTaskWithRelations[]>({ queryKey: ['agency-tasks'] });
      const completedAt = new Date().toISOString();
      snapshots.forEach(([key, data]) => {
        if (!data) return;
        qc.setQueryData<AgencyTaskWithRelations[]>(key, (old) =>
          (old || []).map((t) =>
            t.id === taskId ? ({ ...t, status: 'concluido', completed_at: completedAt } as any) : t
          )
        );
      });
      return { snapshots };
    },
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      qc.invalidateQueries({ queryKey: ['agency-task', id] });
      qc.invalidateQueries({ queryKey: ['agency-task-activity', id] });
      toast.success('Tarefa concluída');
    },
    onError: (e: any, _id, ctx: any) => {
      ctx?.snapshots?.forEach(([key, data]: any) => qc.setQueryData(key, data));
      toast.error(e.message || 'Erro ao concluir');
    },
  });
}

export function useNextSeriesOccurrence(seriesId: string | null | undefined) {
  return useQuery({
    queryKey: ['agency-task-next-occurrence', seriesId],
    enabled: !!seriesId,
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from('agency_tasks')
        .select('id, occurrence_date, due_date, status')
        .eq('series_id', seriesId!)
        .eq('status', 'a_fazer')
        .gte('occurrence_date', today)
        .order('occurrence_date', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

// Checklist
export function useTaskChecklist(taskId: string | null) {
  return useQuery({
    queryKey: ['agency-task-checklist', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_task_checklist')
        .select('*')
        .eq('task_id', taskId!)
        .order('order_index');
      if (error) throw error;
      return (data || []) as AgencyTaskChecklistItem[];
    },
  });
}

export function useChecklistMutations(taskId: string, seriesId?: string | null) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['agency-task-checklist'] });
  return {
    add: useMutation({
      mutationFn: async (label: string) => {
        const { error } = await supabase
          .from('agency_task_checklist')
          .insert({ task_id: taskId, label, order_index: Date.now() });
        if (error) throw error;
      },
      onSuccess: invalidate,
      onError: (err: any) => {
        import('sonner').then(({ toast }) => toast.error(err?.message || 'Erro ao adicionar item'));
      },
    }),
    addToSeries: useMutation({
      mutationFn: async (label: string) => {
        if (!seriesId) throw new Error('Tarefa não pertence a uma série');
        const { data, error } = await supabase.rpc('add_checklist_item_to_series', {
          p_series_id: seriesId,
          p_label: label,
        });
        if (error) throw error;
        return (data as number) ?? 0;
      },
      onSuccess: (n) => {
        invalidate();
        import('sonner').then(({ toast }) =>
          toast.success(`Item adicionado em ${n} cartões da série`)
        );
      },
      onError: (err: any) => {
        import('sonner').then(({ toast }) => toast.error(err?.message || 'Erro ao replicar item na série'));
      },
    }),
    toggle: useMutation({
      mutationFn: async ({ id, done }: { id: string; done: boolean }) => {
        const { error } = await supabase.from('agency_task_checklist').update({ done }).eq('id', id);
        if (error) throw error;
      },
      onSuccess: invalidate,
      onError: (err: any) => {
        import('sonner').then(({ toast }) => toast.error(err?.message || 'Erro ao atualizar item'));
      },
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase.from('agency_task_checklist').delete().eq('id', id);
        if (error) throw error;
      },
      onSuccess: invalidate,
      onError: (err: any) => {
        import('sonner').then(({ toast }) => toast.error(err?.message || 'Erro ao remover item'));
      },
    }),
  };
}


// Comments
export function useTaskComments(taskId: string | null, seriesId?: string | null) {
  return useQuery({
    queryKey: ['agency-task-comments', seriesId || taskId],
    enabled: !!taskId,
    queryFn: async () => {
      let query = supabase
        .from('agency_task_comments')
        .select('*, task:agency_tasks(occurrence_date, due_date)')
        .order('created_at', { ascending: true });

      if (seriesId) {
        const { data: siblings, error: sErr } = await supabase
          .from('agency_tasks')
          .select('id')
          .eq('series_id', seriesId);
        if (sErr) throw sErr;
        const ids = (siblings || []).map((t: any) => t.id);
        if (ids.length === 0) return [] as AgencyTaskComment[];
        query = query.in('task_id', ids);
      } else {
        query = query.eq('task_id', taskId!);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as AgencyTaskComment[];
    },
  });
}

export function useAddTaskComment(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (message: string) => {
      const { data: u } = await supabase.auth.getUser();
      const userId = u.user?.id;
      if (!userId) throw new Error('Não autenticado');
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name,email')
        .eq('id', userId)
        .maybeSingle();
      const author_name = profile?.full_name || profile?.email || 'Usuário';
      const { error } = await supabase
        .from('agency_task_comments')
        .insert({ task_id: taskId, author_id: userId, author_name, message });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-comments'] });
      qc.invalidateQueries({ queryKey: ['agency-task-activity', taskId] });
    },
  });
}

// Activity
export function useTaskActivity(taskId: string | null) {
  return useQuery({
    queryKey: ['agency-task-activity', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_task_activity_log')
        .select('*')
        .eq('task_id', taskId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as AgencyTaskActivity[];
    },
  });
}

// Attachments
export function useTaskAttachments(taskId: string | null) {
  return useQuery({
    queryKey: ['agency-task-attachments', taskId],
    enabled: !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_task_attachments')
        .select('*')
        .eq('task_id', taskId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as AgencyTaskAttachment[];
    },
  });
}

export function useAddTaskAttachment(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File | { external_url: string; file_name: string }) => {
      const { data: u } = await supabase.auth.getUser();
      const userId = u.user?.id;
      if ('external_url' in file) {
        const { error } = await supabase.from('agency_task_attachments').insert({
          task_id: taskId,
          file_name: file.file_name,
          external_url: file.external_url,
          uploaded_by: userId,
        });
        if (error) throw error;
        return;
      }
      const path = `${taskId}/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from('task-attachments').upload(path, file);
      if (upErr) throw upErr;
      const { error } = await supabase.from('agency_task_attachments').insert({
        task_id: taskId,
        file_name: file.name,
        file_path: path,
        mime_type: file.type,
        file_size: file.size,
        uploaded_by: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agency-task-attachments', taskId] }),
    onError: (e: any) => toast.error(e.message || 'Erro ao anexar'),
  });
}

export function useRemoveTaskAttachment(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (att: AgencyTaskAttachment) => {
      if (att.file_path) {
        await supabase.storage.from('task-attachments').remove([att.file_path]);
      }
      const { error } = await supabase.from('agency_task_attachments').delete().eq('id', att.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agency-task-attachments', taskId] }),
  });
}

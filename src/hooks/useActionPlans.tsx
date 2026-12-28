import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useToast } from '@/hooks/use-toast';

// Tabelas novas do Plano de Ação (tipagem própria para não depender do arquivo gerado)
const db = supabase as any;

export type ApStatus = 'pendente' | 'em_andamento' | 'aguardando_cliente' | 'em_revisao' | 'concluido' | 'cancelado';
export type ApPriority = 'baixa' | 'media' | 'alta' | 'urgente';

export const AP_STATUS_LABELS: Record<ApStatus, string> = {
  pendente: 'Pendente',
  em_andamento: 'Em andamento',
  aguardando_cliente: 'Aguardando cliente',
  em_revisao: 'Em revisão',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};
export const AP_PRIORITY_LABELS: Record<ApPriority, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };

export interface ActionPlan {
  id: string; account_id: string; name: string; description: string | null; status: string;
  start_date: string | null; target_date: string | null; created_at: string; updated_at: string;
}
export interface ApSection { id: string; action_plan_id: string; name: string; position: number }
export interface ApItem {
  id: string; action_plan_id: string; section_id: string | null; account_id: string;
  title: string; description: string | null; observations: string | null;
  status: ApStatus; priority: ApPriority; assigned_to_staff_id: string | null; responsible_type: 'staff' | 'cliente';
  assigned_staff_ids: string[]; client_responsible: boolean;
  start_date: string | null; due_date: string | null; completed_at: string | null; completed_by_name: string | null;
  position: number; auto_complete_on_checklist: boolean; linked_agency_task_id: string | null;
  created_at: string; updated_at: string;
}
export interface ApChecklist { id: string; item_id: string; title: string; completed: boolean; position: number }

export function todayStr() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}
export function isOverdue(i: Pick<ApItem, 'status' | 'due_date'>) {
  return !!i.due_date && i.status !== 'concluido' && i.status !== 'cancelado' && i.due_date < todayStr();
}

export function useActionPlans() {
  const { currentAccountId } = useCurrentAccount();
  const qc = useQueryClient();
  const { toast } = useToast();

  const plans = useQuery({
    queryKey: ['action-plans', currentAccountId],
    enabled: !!currentAccountId,
    queryFn: async (): Promise<ActionPlan[]> => {
      const { data, error } = await db.from('client_action_plans').select('*').eq('account_id', currentAccountId).order('created_at');
      if (error) throw error;
      return data || [];
    },
  });

  const createPlan = useMutation({
    mutationFn: async (p: { name: string; description?: string; target_date?: string | null }) => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await db.from('client_action_plans')
        .insert({ ...p, account_id: currentAccountId, created_by: u.user?.id, start_date: todayStr() })
        .select().single();
      if (error) throw error;
      return data as ActionPlan;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['action-plans', currentAccountId] }),
    onError: (e: any) => toast({ title: 'Erro ao criar plano', description: e.message, variant: 'destructive' }),
  });

  const updatePlan = useMutation({
    mutationFn: async ({ id, ...u }: Partial<ActionPlan> & { id: string }) => {
      const { error } = await db.from('client_action_plans').update(u).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['action-plans', currentAccountId] }),
  });

  const deletePlan = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from('client_action_plans').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['action-plans', currentAccountId] }),
  });

  return { plans: plans.data || [], isLoading: plans.isLoading, createPlan, updatePlan, deletePlan, accountId: currentAccountId };
}

export function usePlanContent(planId: string | null) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const key = ['action-plan-content', planId];

  const q = useQuery({
    queryKey: key,
    enabled: !!planId,
    queryFn: async () => {
      const [s, i] = await Promise.all([
        db.from('client_action_plan_sections').select('*').eq('action_plan_id', planId).order('position'),
        db.from('client_action_plan_items').select('*').eq('action_plan_id', planId).order('position'),
      ]);
      if (s.error) throw s.error;
      if (i.error) throw i.error;
      const items = (i.data || []) as ApItem[];
      const ids = items.map((x) => x.id);
      let checklist: ApChecklist[] = [];
      if (ids.length) {
        const c = await db.from('client_action_plan_checklist').select('id,item_id,title,completed,position').in('item_id', ids);
        checklist = c.data || [];
      }
      return { sections: (s.data || []) as ApSection[], items, checklist };
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const onError = (e: any) => toast({ title: 'Não foi possível salvar', description: e.message, variant: 'destructive' });

  // Atualização otimista genérica: aplica a mudança na tela na hora e desfaz se der erro
  const optimistic = (fn: (prev: any) => any) => async () => {
    await qc.cancelQueries({ queryKey: key });
    const prev = qc.getQueryData<any>(key);
    if (prev) qc.setQueryData(key, fn(prev));
    return { prev };
  };
  const rollback = (ctx: any, e?: any) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); if (e) onError(e); };

  const addSection = useMutation({
    mutationFn: async (name: string) => {
      const pos = (q.data?.sections.length ?? 0);
      const { data, error } = await db.from('client_action_plan_sections').insert({ action_plan_id: planId, name, position: pos }).select().single();
      if (error) throw error;
      return data as ApSection;
    },
    onMutate: (name) => optimistic((prev) => ({
      ...prev,
      sections: [...prev.sections, { id: `tmp-${Date.now()}`, action_plan_id: planId, name, position: prev.sections.length }],
    }))(),
    onError: (e, _v, ctx: any) => rollback(ctx, e),
    onSettled: refresh,
  });
  const updateSection = useMutation({
    mutationFn: async ({ id, ...u }: Partial<ApSection> & { id: string }) => {
      const { error } = await db.from('client_action_plan_sections').update(u).eq('id', id);
      if (error) throw error;
    },
    onMutate: ({ id, ...u }) => optimistic((prev) => ({
      ...prev,
      sections: prev.sections.map((x: ApSection) => (x.id === id ? { ...x, ...u } : x)),
    }))(),
    onError: (e, _v, ctx: any) => rollback(ctx, e),
    onSettled: refresh,
  });
  const deleteSection = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from('client_action_plan_sections').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: (id) => optimistic((prev) => ({ ...prev, sections: prev.sections.filter((x: ApSection) => x.id !== id) }))(),
    onError: (e, _v, ctx: any) => rollback(ctx, e),
    onSettled: refresh,
  });

  const addItem = useMutation({
    mutationFn: async (p: Partial<ApItem> & { title: string }) => {
      const { data: u } = await supabase.auth.getUser();
      const pos = (q.data?.items.filter((x) => x.section_id === (p.section_id ?? null)).length ?? 0);
      const { data, error } = await db.from('client_action_plan_items')
        .insert({ action_plan_id: planId, position: pos, created_by: u.user?.id, ...p }).select().single();
      if (error) throw error;
      return data as ApItem;
    },
    onMutate: (p) => optimistic((prev) => ({
      ...prev,
      items: [...prev.items, { id: `tmp-${Date.now()}`, action_plan_id: planId, account_id: '', status: 'pendente', priority: 'media', position: prev.items.length, auto_complete_on_checklist: false, ...p }],
    }))(),
    onError: (e, _v, ctx: any) => rollback(ctx, e),
    onSettled: refresh,
  });

  const updateItem = useMutation({
    mutationFn: async ({ id, ...u }: Partial<ApItem> & { id: string }) => {
      const { error } = await db.from('client_action_plan_items').update(u).eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, ...u }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<any>(key);
      if (prev) qc.setQueryData(key, { ...prev, items: prev.items.map((x: ApItem) => (x.id === id ? { ...x, ...u } : x)) });
      return { prev };
    },
    onError: (e, _v, ctx: any) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); onError(e); },
    onSettled: () => { refresh(); qc.invalidateQueries({ queryKey: ['action-plan-activity'] }); },
  });

  const deleteItem = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from('client_action_plan_items').delete().eq('id', id);
      if (error) throw error;
    },
    onMutate: (id) => optimistic((prev) => ({ ...prev, items: prev.items.filter((x: ApItem) => x.id !== id) }))(),
    onError: (e, _v, ctx: any) => rollback(ctx, e),
    onSettled: refresh,
  });

  // Reordenação (seções e ações)
  const reorder = async (table: 'client_action_plan_sections' | 'client_action_plan_items', rows: { id: string; position: number; section_id?: string | null }[]) => {
    const prev = qc.getQueryData<any>(key);
    if (prev) {
      const map = new Map(rows.map((r) => [r.id, r]));
      const field = table === 'client_action_plan_sections' ? 'sections' : 'items';
      qc.setQueryData(key, { ...prev, [field]: prev[field].map((x: any) => (map.has(x.id) ? { ...x, ...map.get(x.id) } : x)) });
    }
    await Promise.all(rows.map(({ id, ...u }) => db.from(table).update(u).eq('id', id)));
    refresh();
  };

  return { data: q.data, isLoading: q.isLoading, refresh, addSection, updateSection, deleteSection, addItem, updateItem, deleteItem, reorder };
}

export function useItemDetails(itemId: string | null) {
  const qc = useQueryClient();
  const enabled = !!itemId;
  const checklist = useQuery({
    queryKey: ['action-plan-checklist', itemId], enabled,
    queryFn: async () => (await db.from('client_action_plan_checklist').select('*').eq('item_id', itemId).order('position')).data || [],
  });
  const attachments = useQuery({
    queryKey: ['action-plan-attachments', itemId], enabled,
    queryFn: async () => (await db.from('client_action_plan_attachments').select('*').eq('item_id', itemId).order('created_at')).data || [],
  });
  const comments = useQuery({
    queryKey: ['action-plan-comments', itemId], enabled,
    queryFn: async () => (await db.from('client_action_plan_comments').select('*').eq('item_id', itemId).order('created_at')).data || [],
  });
  const activity = useQuery({
    queryKey: ['action-plan-activity', itemId], enabled,
    queryFn: async () => (await db.from('client_action_plan_activity').select('*').eq('item_id', itemId).order('created_at', { ascending: false }).limit(100)).data || [],
  });
  const refresh = () => {
    ['action-plan-checklist', 'action-plan-attachments', 'action-plan-comments', 'action-plan-activity'].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k, itemId] }));
    qc.invalidateQueries({ queryKey: ['action-plan-content'] });
  };
  return { checklist: checklist.data || [], attachments: attachments.data || [], comments: comments.data || [], activity: activity.data || [], refresh, db };
}

export async function actorName(): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return '';
  const { data: s } = await supabase.from('agency_staff').select('name').eq('user_id', u.user.id).maybeSingle();
  if (s?.name) return s.name;
  const { data: p } = await supabase.from('profiles').select('full_name').eq('id', u.user.id).maybeSingle();
  return (p as any)?.full_name || u.user.email || '';
}

export function useActiveStaff() {
  return useQuery({
    queryKey: ['action-plan-staff'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.from('agency_staff').select('id,name,user_id').eq('is_active', true).order('name');
      return (data || []) as { id: string; name: string; user_id: string | null }[];
    },
  });
}

export { db as apDb };

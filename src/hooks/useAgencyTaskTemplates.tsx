import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { AgencyTaskTemplate, AgencyTaskTemplateItem } from '@/types/agency-task';

export function useAgencyTaskTemplates(options?: { activeOnly?: boolean }) {
  const activeOnly = options?.activeOnly ?? false;
  return useQuery({
    queryKey: ['agency-task-templates', activeOnly],
    queryFn: async () => {
      let query = supabase.from('agency_task_templates').select('*').order('created_at', { ascending: false });
      if (activeOnly) query = query.eq('is_active', true);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as AgencyTaskTemplate[];
    },
  });
}

export function useTemplateItems(templateId: string | null) {
  return useQuery({
    queryKey: ['agency-task-template-items', templateId],
    enabled: !!templateId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_task_template_items')
        .select('*')
        .eq('template_id', templateId!)
        .order('order_index');
      if (error) throw error;
      return (data || []) as unknown as AgencyTaskTemplateItem[];
    },
  });
}

export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { name: string; description?: string; is_onboarding?: boolean }) => {
      const { data, error } = await supabase
        .from('agency_task_templates')
        .insert(payload)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-templates'] });
      toast.success('Modelo criado');
    },
    onError: (e: any) => toast.error(e.message),
  });
}

export function useUpdateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<AgencyTaskTemplate> & { id: string }) => {
      const { error } = await supabase
        .from('agency_task_templates')
        .update(updates as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-templates'] });
      toast.success('Modelo atualizado');
    },
    onError: (e: any) => toast.error(e.message),
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('agency_task_templates').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-templates'] });
      toast.success('Modelo excluído');
    },
  });
}

export function useDuplicateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (templateId: string) => {
      const { data: orig, error: e1 } = await supabase
        .from('agency_task_templates')
        .select('*')
        .eq('id', templateId)
        .single();
      if (e1) throw e1;

      const { data: copy, error: e2 } = await supabase
        .from('agency_task_templates')
        .insert({
          name: `${orig.name} (cópia)`,
          description: orig.description,
          is_onboarding: orig.is_onboarding,
        })
        .select()
        .single();
      if (e2) throw e2;

      const { data: items, error: e3 } = await supabase
        .from('agency_task_template_items')
        .select('*')
        .eq('template_id', templateId)
        .order('order_index');
      if (e3) throw e3;

      if (items && items.length > 0) {
        const inserts = items.map((it: any) => {
          const { id, created_at, template_id, ...rest } = it;
          return { ...rest, template_id: copy.id };
        });
        const { error: e4 } = await supabase
          .from('agency_task_template_items')
          .insert(inserts);
        if (e4) throw e4;
      }

      return copy;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-templates'] });
      toast.success('Modelo duplicado');
    },
    onError: (e: any) => toast.error(e.message),
  });
}

export function useTemplateItemMutations(templateId: string) {
  const qc = useQueryClient();
  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ['agency-task-template-items', templateId] });
  return {
    add: useMutation({
      mutationFn: async (payload: Partial<AgencyTaskTemplateItem> & { title: string }) => {
        const { error } = await supabase
          .from('agency_task_template_items')
          .insert({ template_id: templateId, ...(payload as any) });
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: async ({ id, ...updates }: Partial<AgencyTaskTemplateItem> & { id: string }) => {
        const { error } = await supabase
          .from('agency_task_template_items')
          .update(updates as any)
          .eq('id', id);
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase.from('agency_task_template_items').delete().eq('id', id);
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
  };
}

// Aplicar template => cria tarefas únicas + séries recorrentes para uma account
export function useApplyTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      templateId,
      accountId,
      defaultAssignedStaffId,
      baseDate,
      seriesEndDate,
      seriesEndSource = 'manual',
    }: {
      templateId: string;
      accountId: string | null;
      defaultAssignedStaffId?: string | null;
      baseDate?: string;
      seriesEndDate?: string | null;
      seriesEndSource?: 'manual' | 'contract';
    }) => {
      const { data: items, error: iErr } = await supabase
        .from('agency_task_template_items')
        .select('*')
        .eq('template_id', templateId)
        .order('order_index');
      if (iErr) throw iErr;

      const { data: u } = await supabase.auth.getUser();
      const baseStr = baseDate || new Date().toISOString().slice(0, 10);
      const base = new Date(baseStr + 'T00:00:00');

      // Cliente alvo (pra resolver responsável por papel e filtrar itens só-food).
      let client: Record<string, unknown> | null = null;
      if (accountId) {
        const { data: c } = await supabase
          .from('agency_clients')
          .select('is_food_client, has_social_media, has_traffic_paid, has_google_meu_negocio, sm_responsible_id, vm_responsible_id, tp_responsible_id, cs_responsible_id, pm_responsible_id, cardapio_responsible_id, has_ifood, has_99food, has_keeta, has_own_menu_channel')
          .eq('account_id', accountId)
          .maybeSingle();
        client = c || null;
      }
      const ROLE_COLUMN: Record<string, string> = {
        sm: 'sm_responsible_id', vm: 'vm_responsible_id', tp: 'tp_responsible_id',
        cs: 'cs_responsible_id', pm: 'pm_responsible_id', cardapio: 'cardapio_responsible_id',
      };
      const resolveAssignee = (role: string | null | undefined): string | null => {
        if (role && client && ROLE_COLUMN[role]) {
          const fromRole = client[ROLE_COLUMN[role]] as string | null;
          if (fromRole) return fromRole;
        }
        return defaultAssignedStaffId || null;
      };
      const activeChannels: string[] = client
        ? [
            client.has_ifood ? 'iFood' : null,
            client.has_99food ? '99Food' : null,
            client.has_keeta ? 'Keeta' : null,
            client.has_own_menu_channel ? 'Cardápio Próprio' : null,
          ].filter((v): v is string => !!v)
        : [];
      const expandChecklist = (list: { label: string }[], perChannel?: boolean) => {
        if (!perChannel || activeChannels.length === 0) return list.filter((c) => c.label);
        const out: { label: string }[] = [];
        for (const c of list) {
          if (!c.label) continue;
          for (const ch of activeChannels) out.push({ label: `${c.label} — ${ch}` });
        }
        return out;
      };

      const SERVICE_FIELD_MAP: Record<string, string> = {
        has_social_media: 'has_social_media', has_traffic_paid: 'has_traffic_paid', has_google_meu_negocio: 'has_google_meu_negocio',
      };
      const eligibleItems = (items || []).filter((it: any) => {
        if (it.is_food_only && !client?.is_food_client) return false;
        if (it.required_service_field && SERVICE_FIELD_MAP[it.required_service_field] && !client?.[SERVICE_FIELD_MAP[it.required_service_field]]) return false;
        return true;
      });
      const singleItems = eligibleItems.filter((it: any) => it.recurrence === 'unica');
      const recurringItems = eligibleItems.filter((it: any) => it.recurrence !== 'unica');

      if (recurringItems.length > 0 && seriesEndDate && seriesEndDate < baseStr) {
        throw new Error('A data final da recorrência não pode ser anterior à data de início.');
      }

      // ----- Tarefas únicas -----
      let singleCreatedIds: string[] = [];
      if (singleItems.length > 0) {
        const inserts = singleItems.map((it: any) => {
          const due = new Date(base);
          due.setDate(due.getDate() + (it.due_offset_days || 0));
          return {
            title: it.title,
            description: it.description,
            area: it.area,
            priority: it.priority,
            recurrence: 'unica',
            template_id: templateId,
            template_item_id: it.id,
            account_id: accountId,
            assigned_to_staff_id: resolveAssignee(it.default_assigned_role),
            responsible_role: it.default_assigned_role || null,
            start_date: baseStr,
            due_date: due.toISOString().slice(0, 10),
            drive_url: it.drive_url || null,
            created_by: u.user?.id,
          };
        });

        const { data: createdTasks, error } = await supabase
          .from('agency_tasks')
          .insert(inserts as any)
          .select('id');
        if (error) throw error;
        singleCreatedIds = (createdTasks || []).map((t: any) => t.id);

        const checklistRows: any[] = [];
        singleItems.forEach((it: any, idx: number) => {
          const list = expandChecklist((it.checklist || []) as { label: string }[], it.checklist_per_channel);
          list.forEach((c, ci) => {
            checklistRows.push({
              task_id: singleCreatedIds[idx],
              label: c.label,
              order_index: ci,
            });
          });
        });
        if (checklistRows.length > 0) {
          await supabase.from('agency_task_checklist').insert(checklistRows);
        }

        // Dependências entre itens do modelo -> dependências reais entre as tarefas criadas.
        const itemIdToTaskId = new Map(singleItems.map((it: any, idx: number) => [it.id, singleCreatedIds[idx]]));
        const { data: deps } = await supabase
          .from('agency_task_template_item_dependencies')
          .select('item_id, depends_on_item_id')
          .in('item_id', singleItems.map((it: any) => it.id));
        const depRows = (deps || [])
          .map((d: any) => ({ task_id: itemIdToTaskId.get(d.item_id), depends_on_task_id: itemIdToTaskId.get(d.depends_on_item_id) }))
          .filter((d) => d.task_id && d.depends_on_task_id);
        if (depRows.length > 0) {
          await supabase.from('agency_task_dependencies').insert(depRows as any);
        }
      }

      // ----- Séries recorrentes -----
      let seriesCount = 0;
      if (recurringItems.length > 0) {
        if (!seriesEndDate) {
          throw new Error(
            'Para itens recorrentes, é necessário informar a data final da série (vencimento do contrato ou data manual).'
          );
        }
        for (const it of recurringItems as any[]) {
          // Para mensal com dia escolhido, ajustar start_date para o próximo dia N
          let seriesStart = baseStr;
          if ((it.recurrence === 'mensal' || it.recurrence === 'trimestral') && it.weekdays && it.weekdays[0]) {
            const dom = it.weekdays[0];
            const d = new Date(baseStr + 'T00:00:00');
            const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
            let y = d.getFullYear();
            let m = d.getMonth();
            let day = Math.min(dom, lastDay(y, m));
            let target = new Date(y, m, day);
            if (target < d) {
              m += 1;
              if (m > 11) { m = 0; y += 1; }
              day = Math.min(dom, lastDay(y, m));
              target = new Date(y, m, day);
            }
            seriesStart = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
          }

          const { data: series, error: sErr } = await supabase
            .from('agency_task_series')
            .insert({
              title: it.title,
              description: it.description,
              account_id: accountId,
              assigned_to_staff_id: resolveAssignee(it.default_assigned_role),
              responsible_role: it.default_assigned_role || null,
              auto_distribute: !!it.auto_distribute,
              checklist_per_channel: !!it.checklist_per_channel,
              monday_note: it.monday_note || null,
              area: it.area,
              priority: it.priority,
              recurrence_type: it.recurrence,
              business_days_only: !!it.business_days_only,
              weekdays: it.weekdays && it.weekdays.length > 0 ? it.weekdays : null,
              start_date: seriesStart,
              end_date: seriesEndDate,
              end_source: seriesEndSource,
              template_id: templateId,
              template_item_id: it.id,
              drive_url: it.drive_url || null,
              created_by: u.user?.id,
              active: true,
            })
            .select()
            .single();
          if (sErr) throw sErr;

          if (!it.auto_distribute) {
            const { error: rpcErr } = await supabase.rpc('generate_series_occurrences', { p_series_id: series.id });
            if (rpcErr) throw rpcErr;
          }

          seriesCount += 1;
        }
      }

      return { count: singleCreatedIds.length, seriesCount };
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      qc.invalidateQueries({ queryKey: ['agency-task-series'] });
      const parts: string[] = [];
      if (res.count > 0) parts.push(`${res.count} tarefa(s) única(s)`);
      if (res.seriesCount > 0) parts.push(`${res.seriesCount} série(s) recorrente(s)`);
      toast.success(`Modelo aplicado: ${parts.join(' + ') || 'nenhum item'}`);
    },
    onError: (e: any) => toast.error(e.message),
  });
}

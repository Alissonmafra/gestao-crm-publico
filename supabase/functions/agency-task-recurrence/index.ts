import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function nextDate(base: Date, recurrence: string): Date | null {
  const d = new Date(base);
  switch (recurrence) {
    case 'diaria': d.setDate(d.getDate() + 1); return d;
    case 'semanal': d.setDate(d.getDate() + 7); return d;
    case 'quinzenal': d.setDate(d.getDate() + 14); return d;
    case 'mensal': d.setMonth(d.getMonth() + 1); return d;
    default: return null;
  }
}

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Segunda da semana ISO que contém `d` (America/Sao_Paulo já resolvido pelo chamador). */
export function mondayOfWeek(d: Date): Date {
  const out = new Date(d);
  const dow = out.getDay(); // 0=domingo..6=sábado
  const diff = dow === 0 ? -6 : 1 - dow;
  out.setDate(out.getDate() + diff);
  return out;
}

/** Sorteio ponderado: dia com menos carga pesa mais (peso = 1/(1+carga)). */
export function weightedPickDay(days: number[], loadByDay: Record<number, number>, rnd = Math.random): number {
  const weights = days.map((d) => 1 / (1 + (loadByDay[d] || 0)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (let i = 0; i < days.length; i++) {
    r -= weights[i];
    if (r <= 0) return days[i];
  }
  return days[days.length - 1];
}

/** Dias úteis (seg-sex) do mês de `d`, a partir de `fromDay` (inclusive). */
export function businessDaysOfMonth(year: number, month0: number, fromDay = 1): number[] {
  const lastDay = new Date(year, month0 + 1, 0).getDate();
  const out: number[] = [];
  for (let day = fromDay; day <= lastDay; day++) {
    const dow = new Date(year, month0, day).getDay();
    if (dow !== 0 && dow !== 6) out.push(day);
  }
  return out;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const nowBR = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const todayISO = toISO(nowBR);
    const weekStart = mondayOfWeek(nowBR);
    const weekStartISO = toISO(weekStart);
    const weekEnd = new Date(weekStart); weekEnd.setDate(weekEnd.getDate() + 6);
    const weekEndISO = toISO(weekEnd);
    const monthStartISO = `${nowBR.getFullYear()}-${String(nowBR.getMonth() + 1).padStart(2, '0')}-01`;
    const monthEndDay = new Date(nowBR.getFullYear(), nowBR.getMonth() + 1, 0).getDate();
    const monthEndISO = `${nowBR.getFullYear()}-${String(nowBR.getMonth() + 1).padStart(2, '0')}-${String(monthEndDay).padStart(2, '0')}`;

    // clientes cancelados nunca geram card novo (série já foi desativada pelo trigger de
    // cancelamento, mas a função abaixo confere de novo por segurança).
    const { data: cancelledAccounts } = await supabase
      .from('agency_clients')
      .select('account_id')
      .eq('status', 'cancelado')
      .not('account_id', 'is', null);
    const cancelledSet = new Set((cancelledAccounts || []).map((c: any) => c.account_id));

    let autoDistributed = 0;
    let legacyCreated = 0;

    // 1) SÉRIES NORMAIS — motor genérico (generate_series_occurrences), sem horizonte
    //    fixo (a própria função já limita à semana atual). Processa todas as séries
    //    ativas numa ÚNICA chamada (run_weekly_task_generation), em vez de uma RPC por
    //    série — com ~265 séries ativas, 265 requisições HTTP sequenciais estouravam o
    //    limite de CPU do isolate do edge-runtime; dentro do Postgres isso roda em <1s.
    const { data: seriesGenerated, error: seriesErr } = await supabase.rpc('run_weekly_task_generation');
    if (seriesErr) throw seriesErr;

    // 2) AUTO-DISTRIBUÍDAS — Tráfego Pago Otimização Semanal (dia da semana) e GMN
    //    Otimização Mensal (dia do mês), escolhidos sorteando o dia com menos carga do
    //    gestor responsável. Não cabem no motor genérico porque comparam a carga de
    //    TODOS os clientes do mesmo gestor, não só desta série.
    const { data: autoSeriesRaw, error: autoErr } = await supabase
      .from('agency_task_series')
      .select('id, account_id, title, area, priority, responsible_role, recurrence_type, template_id, template_item_id, drive_url, created_by, end_date')
      .eq('active', true)
      .eq('auto_distribute', true);
    if (autoErr) throw autoErr;

    const autoSeries = (autoSeriesRaw || []).filter(
      (s) => s.account_id && !cancelledSet.has(s.account_id) && (!s.end_date || s.end_date >= todayISO)
    );

    const ROLE_COLUMN: Record<string, string> = {
      sm: 'sm_responsible_id', vm: 'vm_responsible_id', tp: 'tp_responsible_id',
      cs: 'cs_responsible_id', pm: 'pm_responsible_id', cardapio: 'cardapio_responsible_id',
    };

    // Carrega tudo que as ~50 séries auto-distribuídas precisam em poucas consultas em
    // lote (1 por tipo de dado), em vez de várias consultas POR série — com ~50 séries
    // x ~5 consultas sequenciais cada, as requisições HTTP sequenciais sozinhas já
    // estouravam o limite de CPU do isolate do edge-runtime.
    const accountIds = Array.from(new Set(autoSeries.map((s) => s.account_id!)));
    const itemIds = Array.from(new Set(autoSeries.map((s) => s.template_item_id).filter(Boolean))) as string[];
    const seriesIds = autoSeries.map((s) => s.id);

    const [{ data: clients }, { data: items }, { data: existingTasks }] = await Promise.all([
      accountIds.length
        ? supabase.from('agency_clients').select('account_id, sm_responsible_id, vm_responsible_id, tp_responsible_id, cs_responsible_id, pm_responsible_id, cardapio_responsible_id').in('account_id', accountIds)
        : Promise.resolve({ data: [] as any[] }),
      itemIds.length
        ? supabase.from('agency_task_template_items').select('id, checklist').in('id', itemIds)
        : Promise.resolve({ data: [] as any[] }),
      seriesIds.length
        ? supabase.from('agency_tasks').select('series_id, due_date').in('series_id', seriesIds)
            .gte('due_date', weekStartISO < monthStartISO ? weekStartISO : monthStartISO)
            .lte('due_date', weekEndISO > monthEndISO ? weekEndISO : monthEndISO)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    const clientMap = new Map((clients || []).map((c: any) => [c.account_id, c]));
    const checklistMap = new Map((items || []).map((i: any) => [i.id, i.checklist as { label: string }[] | null]));
    const existingBySeriesId = new Map<string, string[]>();
    for (const t of existingTasks || []) {
      if (!t.series_id) continue;
      const arr = existingBySeriesId.get(t.series_id) || [];
      arr.push(t.due_date);
      existingBySeriesId.set(t.series_id, arr);
    }

    const staffIds = Array.from(new Set(
      autoSeries.map((s) => {
        const c = clientMap.get(s.account_id!);
        const col = s.responsible_role ? ROLE_COLUMN[s.responsible_role] : null;
        return col && c ? (c as any)[col] : null;
      }).filter(Boolean)
    )) as string[];

    // carga de cada gestor: tarefas já existentes (de qualquer série auto-distribuída,
    // semanal ou mensal) na semana/mês atual, pra balancear o sorteio do dia.
    const { data: loadTasks } = staffIds.length
      ? await supabase.from('agency_tasks').select('assigned_to_staff_id, due_date, series_id')
          .in('assigned_to_staff_id', staffIds)
          .gte('due_date', weekStartISO < monthStartISO ? weekStartISO : monthStartISO)
          .lte('due_date', weekEndISO > monthEndISO ? weekEndISO : monthEndISO)
      : { data: [] as any[] };
    const autoSeriesIdSet = new Set(seriesIds);
    const weeklyLoadByStaff = new Map<string, Record<number, number>>();
    const monthlyLoadByStaff = new Map<string, Record<number, number>>();
    for (const t of loadTasks || []) {
      if (!t.series_id || !autoSeriesIdSet.has(t.series_id) || !t.assigned_to_staff_id) continue;
      const d = new Date(t.due_date + 'T00:00:00');
      const dow = d.getDay();
      if (dow >= 1 && dow <= 5) {
        const m = weeklyLoadByStaff.get(t.assigned_to_staff_id) || {};
        m[dow] = (m[dow] || 0) + 1;
        weeklyLoadByStaff.set(t.assigned_to_staff_id, m);
      }
      const day = d.getDate();
      const mm = monthlyLoadByStaff.get(t.assigned_to_staff_id) || {};
      mm[day] = (mm[day] || 0) + 1;
      monthlyLoadByStaff.set(t.assigned_to_staff_id, mm);
    }

    const newTasksToInsert: any[] = [];
    const checklistsToInsert: { seriesIdx: number; checklist: { label: string }[] }[] = [];

    for (const s of autoSeries) {
      const client = clientMap.get(s.account_id!);
      const roleCol = s.responsible_role ? ROLE_COLUMN[s.responsible_role] : null;
      const staffId = roleCol && client ? (client as any)[roleCol] : null;
      const checklist = s.template_item_id ? checklistMap.get(s.template_item_id) : null;
      const alreadyDates = existingBySeriesId.get(s.id) || [];

      let dueISO: string | null = null;
      if (s.recurrence_type === 'semanal') {
        if (alreadyDates.some((d) => d >= weekStartISO && d <= weekEndISO)) continue;
        const weekdayDates: Record<number, string> = {};
        for (let d = 1; d <= 5; d++) {
          const dt = new Date(weekStart); dt.setDate(dt.getDate() + (d - 1));
          weekdayDates[d] = toISO(dt);
        }
        const loadByDay = staffId ? weeklyLoadByStaff.get(staffId) || {} : {};
        dueISO = weekdayDates[weightedPickDay([1, 2, 3, 4, 5], loadByDay)];
      } else if (s.recurrence_type === 'mensal') {
        if (alreadyDates.some((d) => d >= monthStartISO && d <= monthEndISO)) continue;
        const candidates = businessDaysOfMonth(nowBR.getFullYear(), nowBR.getMonth(), nowBR.getDate())
          .filter((d) => d >= nowBR.getDate());
        const days = candidates.length > 0 ? candidates : [nowBR.getDate()];
        const loadByDay = staffId ? monthlyLoadByStaff.get(staffId) || {} : {};
        const chosenDay = weightedPickDay(days, loadByDay);
        dueISO = `${nowBR.getFullYear()}-${String(nowBR.getMonth() + 1).padStart(2, '0')}-${String(chosenDay).padStart(2, '0')}`;
      }

      if (!dueISO) continue;
      if (checklist && checklist.length > 0) {
        checklistsToInsert.push({ seriesIdx: newTasksToInsert.length, checklist });
      }
      newTasksToInsert.push({
        title: s.title, account_id: s.account_id, assigned_to_staff_id: staffId,
        responsible_role: s.responsible_role, area: s.area, priority: s.priority,
        status: 'a_fazer', start_date: dueISO, due_date: dueISO,
        recurrence: s.recurrence_type, series_id: s.id, occurrence_date: dueISO,
        drive_url: s.drive_url, template_id: s.template_id, created_by: s.created_by,
      });
    }

    if (newTasksToInsert.length > 0) {
      const { data: createdTasks, error: insErr } = await supabase
        .from('agency_tasks').insert(newTasksToInsert).select('id');
      if (insErr) {
        console.error('auto-distribute bulk insert error', insErr);
      } else {
        autoDistributed += createdTasks?.length || 0;
        const checklistRows: any[] = [];
        for (const { seriesIdx, checklist } of checklistsToInsert) {
          const taskId = createdTasks?.[seriesIdx]?.id;
          if (!taskId) continue;
          checklist.filter((c) => c.label).forEach((c, i) =>
            checklistRows.push({ task_id: taskId, label: c.label, order_index: i })
          );
        }
        if (checklistRows.length > 0) await supabase.from('agency_task_checklist').insert(checklistRows);
      }
    }

    // 3) LEGADO — tarefas antigas com recurrence != 'unica' e SEM series_id
    const { data: completed } = await supabase
      .from('agency_tasks')
      .select('*')
      .neq('recurrence', 'unica')
      .is('series_id', null)
      .eq('status', 'concluido')
      .not('completed_at', 'is', null);

    for (const t of completed || []) {
      if (!t.due_date) continue;
      const baseDue = new Date(t.due_date);
      const next = nextDate(baseDue, t.recurrence);
      if (!next) continue;
      const nextISO = toISO(next);
      const parentId = t.recurrence_parent_id || t.id;
      const { data: existing } = await supabase
        .from('agency_tasks')
        .select('id')
        .eq('recurrence_parent_id', parentId)
        .eq('due_date', nextISO)
        .maybeSingle();
      if (existing) continue;
      if (nextISO > weekEndISO) continue;

      const {
        title, description, account_id, assigned_to_staff_id, area, priority,
        recurrence, template_id, observations, external_links, created_by,
      } = t;
      await supabase.from('agency_tasks').insert({
        title, description, account_id, assigned_to_staff_id, area, priority,
        recurrence, template_id, observations, external_links, created_by,
        status: 'a_fazer',
        start_date: todayISO,
        due_date: nextISO,
        recurrence_parent_id: parentId,
      });
      legacyCreated++;
    }

    return new Response(
      JSON.stringify({ success: true, seriesGenerated, autoDistributed, legacyCreated }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    console.error('recurrence error', e);
    return new Response(JSON.stringify({ success: false, error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

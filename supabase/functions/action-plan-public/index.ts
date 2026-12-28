import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return json({ error: 'Link inválido' }, 400);

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: share } = await db
      .from('client_action_plan_shares')
      .select('action_plan_id, account_id, is_active, expires_at, permissions')
      .eq('token', token)
      .maybeSingle();
    if (!share || !share.is_active || (share.expires_at && new Date(share.expires_at) < new Date()))
      return json({ error: 'Este link não está mais disponível.' }, 404);
    const perms = (share.permissions || {}) as Record<string, boolean>;

    // Client may toggle an item when allowed
    if (body.action === 'toggle') {
      if (!perms.client_can_check) return json({ error: 'Não permitido' }, 403);
      const itemId = String(body.item_id || '');
      const done = !!body.done;
      const { error } = await db
        .from('client_action_plan_items')
        .update({ status: done ? 'concluido' : 'pendente', completed_by_name: done ? 'Cliente' : null })
        .eq('id', itemId)
        .eq('action_plan_id', share.action_plan_id);
      if (error) return json({ error: 'Não foi possível atualizar' }, 500);
      return json({ ok: true });
    }

    const [{ data: plan }, { data: account }, { data: sections }, { data: items }] = await Promise.all([
      db.from('client_action_plans').select('id, name, description, start_date, target_date, updated_at').eq('id', share.action_plan_id).single(),
      db.from('accounts').select('name').eq('id', share.account_id).single(),
      db.from('client_action_plan_sections').select('id, name, position').eq('action_plan_id', share.action_plan_id).order('position'),
      db.from('client_action_plan_items')
        .select('id, section_id, title, description, status, priority, responsible_type, assigned_to_staff_id, assigned_staff_ids, client_responsible, due_date, completed_at, completed_by_name, position, updated_at')
        .eq('action_plan_id', share.action_plan_id).neq('status', 'cancelado').order('position'),
    ]);
    const list = items || [];
    const ids = list.map((i) => i.id);

    const idsOf = (i: any): string[] => (i.assigned_staff_ids?.length ? i.assigned_staff_ids : i.assigned_to_staff_id ? [i.assigned_to_staff_id] : []);
    const staffIds = [...new Set(list.flatMap(idsOf))] as string[];
    const staffMap: Record<string, string> = {};
    if (perms.responsibles && staffIds.length) {
      const { data: st } = await db.from('agency_staff').select('id, name').in('id', staffIds);
      (st || []).forEach((s) => (staffMap[s.id] = s.name.split(' ')[0]));
    }

    let attachments: any[] = [];
    if (perms.attachments && ids.length) {
      const { data: att } = await db.from('client_action_plan_attachments').select('item_id, type, name, url, storage_path').in('item_id', ids);
      attachments = await Promise.all((att || []).map(async (a) => {
        let url = a.url;
        if (a.type === 'file' && a.storage_path) {
          const { data: s } = await db.storage.from('action-plan-attachments').createSignedUrl(a.storage_path, 3600);
          url = s?.signedUrl ?? null;
        }
        return { item_id: a.item_id, name: a.name, url };
      }));
    }
    let comments: any[] = [];
    if (perms.comments && ids.length) {
      const { data: c } = await db.from('client_action_plan_comments').select('item_id, user_name, content, created_at').in('item_id', ids).eq('is_internal', false).order('created_at');
      comments = c || [];
    }

    const lastUpdate = [plan?.updated_at, ...list.map((i) => i.updated_at)].filter(Boolean).sort().pop();
    return json({
      account_name: account?.name ?? '',
      plan: { name: plan?.name, description: plan?.description, target_date: perms.deadlines ? plan?.target_date : null },
      last_update: lastUpdate,
      permissions: perms,
      sections: sections || [],
      items: perms.tasks === false ? [] : list.map((i) => ({
        id: i.id, section_id: i.section_id, title: i.title, description: i.description, status: i.status,
        due_date: perms.deadlines ? i.due_date : null,
        responsible: perms.responsibles ? ([...((i as any).client_responsible || i.responsible_type === 'cliente' ? ['Cliente'] : []), ...idsOf(i).map((id) => staffMap[id]).filter(Boolean)].join(', ') || null) : null,
        completed_at: i.completed_at, completed_by_name: i.completed_by_name,
      })),
      totals: {
        total: list.length,
        done: list.filter((i) => i.status === 'concluido').length,
      },
      attachments,
      comments,
    });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro ao carregar o plano' }, 500);
  }
});

import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Trash2, ArrowLeft, Play, Pencil } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { apDb, todayStr, ApItem, ApSection } from '@/hooks/useActionPlans';

const ROLES: Record<string, string> = { none: 'Sem responsável', tp: 'Tráfego Pago', sm: 'Social Media', vm: 'Vídeo Maker', cliente: 'Cliente' };

interface TplItem { title: string; responsible_role: string; due_offset_days: number; checklist: string }
interface TplSection { name: string; items: TplItem[] }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  accountId: string;
  currentPlan?: { id: string; name: string; sections: ApSection[]; items: ApItem[] } | null;
  onApplied: (planId: string) => void;
}

function addDays(base: string, n: number) {
  const d = new Date(`${base}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export function TemplatesDialog({ open, onOpenChange, accountId, currentPlan, onApplied }: Props) {
  const { toast } = useToast();
  const [list, setList] = useState<any[]>([]);
  const [editing, setEditing] = useState<{ id?: string; name: string; description: string; sections: TplSection[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await apDb.from('action_plan_templates').select('*').order('name');
    setList(data || []);
  };
  useEffect(() => { if (open) { load(); setEditing(null); } }, [open]);

  const openEditor = async (tpl?: any) => {
    if (!tpl) return setEditing({ name: '', description: '', sections: [{ name: '01. Onboarding', items: [] }] });
    const [s, i] = await Promise.all([
      apDb.from('action_plan_template_sections').select('*').eq('template_id', tpl.id).order('position'),
      apDb.from('action_plan_template_items').select('*').eq('template_id', tpl.id).order('position'),
    ]);
    setEditing({
      id: tpl.id, name: tpl.name, description: tpl.description || '',
      sections: (s.data || []).map((sec: any) => ({
        name: sec.name,
        items: (i.data || []).filter((it: any) => it.section_id === sec.id).map((it: any) => ({
          title: it.title, responsible_role: it.responsible_role || 'none', due_offset_days: it.due_offset_days,
          checklist: (it.checklist || []).map((c: any) => c.label).join('\n'),
        })),
      })),
    });
  };

  const saveTemplate = async (tpl = editing) => {
    if (!tpl?.name.trim()) return toast({ title: 'Dê um nome ao modelo', variant: 'destructive' });
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      let id = tpl.id;
      if (id) {
        await apDb.from('action_plan_templates').update({ name: tpl.name, description: tpl.description }).eq('id', id);
        await apDb.from('action_plan_template_sections').delete().eq('template_id', id);
      } else {
        const { data, error } = await apDb.from('action_plan_templates').insert({ name: tpl.name, description: tpl.description, created_by: u.user?.id }).select().single();
        if (error) throw error;
        id = data.id;
      }
      for (const [si, sec] of tpl.sections.entries()) {
        const { data: s, error } = await apDb.from('action_plan_template_sections').insert({ template_id: id, name: sec.name || `Seção ${si + 1}`, position: si }).select().single();
        if (error) throw error;
        if (sec.items.length) {
          const { error: e2 } = await apDb.from('action_plan_template_items').insert(sec.items.filter((it) => it.title.trim()).map((it, ii) => ({
            template_id: id, section_id: s.id, title: it.title.trim(), position: ii,
            responsible_role: it.responsible_role === 'none' ? null : it.responsible_role,
            due_offset_days: Number(it.due_offset_days) || 0,
            checklist: it.checklist.split('\n').map((l) => l.trim()).filter(Boolean).map((label) => ({ label })),
          })));
          if (e2) throw e2;
        }
      }
      toast({ title: 'Modelo salvo' });
      setEditing(null); load();
    } catch (e: any) {
      toast({ title: 'Erro ao salvar modelo', description: e.message, variant: 'destructive' });
    } finally { setBusy(false); }
  };

  const saveCurrentAsTemplate = async () => {
    if (!currentPlan) return;
    const checklists = currentPlan.items.length
      ? (await apDb.from('client_action_plan_checklist').select('item_id,title').in('item_id', currentPlan.items.map((i) => i.id)).order('position')).data || []
      : [];
    const base = currentPlan.items.map((i) => i.due_date).filter(Boolean).sort()[0] as string | undefined;
    const diff = (d: string | null) => (d && base ? Math.round((+new Date(d) - +new Date(base)) / 86400000) : 0);
    await saveTemplate({
      name: `Modelo - ${currentPlan.name}`, description: '',
      sections: [...currentPlan.sections, { id: null, name: 'Outras ações' } as any].map((sec) => ({
        name: sec.name,
        items: currentPlan.items.filter((i) => (i.section_id ?? null) === (sec.id ?? null)).map((i) => ({
          title: i.title, responsible_role: i.responsible_type === 'cliente' ? 'cliente' : 'none', due_offset_days: diff(i.due_date),
          checklist: checklists.filter((c: any) => c.item_id === i.id).map((c: any) => c.title).join('\n'),
        })),
      })).filter((s) => s.items.length || s.name !== 'Outras ações'),
    });
  };

  const apply = async (tpl: any) => {
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const [s, i, ac] = await Promise.all([
        apDb.from('action_plan_template_sections').select('*').eq('template_id', tpl.id).order('position'),
        apDb.from('action_plan_template_items').select('*').eq('template_id', tpl.id).order('position'),
        supabase.from('agency_clients').select('sm_responsible_id,vm_responsible_id,tp_responsible_id,status').eq('account_id', accountId).order('created_at', { ascending: false }),
      ]);
      const client: any = (ac.data || []).find((c: any) => c.status !== 'cancelado') || (ac.data || [])[0] || {};
      const roleStaff: Record<string, string | null> = { tp: client.tp_responsible_id ?? null, sm: client.sm_responsible_id ?? null, vm: client.vm_responsible_id ?? null };
      const today = todayStr();
      const { data: plan, error } = await apDb.from('client_action_plans').insert({ account_id: accountId, name: tpl.name.replace(/^Modelo\s*-?\s*/i, '') || tpl.name, description: tpl.description, start_date: today, created_by: u.user?.id }).select().single();
      if (error) throw error;
      for (const sec of s.data || []) {
        const { data: ns } = await apDb.from('client_action_plan_sections').insert({ action_plan_id: plan.id, name: sec.name, position: sec.position }).select().single();
        for (const it of (i.data || []).filter((x: any) => x.section_id === sec.id)) {
          const isClient = it.responsible_role === 'cliente';
          const { data: ni } = await apDb.from('client_action_plan_items').insert({
            action_plan_id: plan.id, section_id: ns.id, title: it.title, description: it.description, priority: it.priority || 'media',
            position: it.position, responsible_type: isClient ? 'cliente' : 'staff',
            status: isClient ? 'aguardando_cliente' : 'pendente',
            assigned_to_staff_id: isClient ? null : roleStaff[it.responsible_role] ?? null,
            client_responsible: isClient,
            assigned_staff_ids: !isClient && roleStaff[it.responsible_role] ? [roleStaff[it.responsible_role]] : [],
            start_date: today, due_date: addDays(today, it.due_offset_days || 0), created_by: u.user?.id,
          }).select().single();
          const cl = (it.checklist || []) as { label: string }[];
          if (ni && cl.length) await apDb.from('client_action_plan_checklist').insert(cl.map((c, idx) => ({ item_id: ni.id, title: c.label, position: idx })));
        }
      }
      toast({ title: 'Plano criado a partir do modelo' });
      onApplied(plan.id);
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: 'Erro ao aplicar modelo', description: e.message, variant: 'destructive' });
    } finally { setBusy(false); }
  };

  const del = async (id: string) => {
    if (!confirm('Excluir este modelo?')) return;
    await apDb.from('action_plan_templates').delete().eq('id', id);
    load();
  };

  const setSec = (si: number, u: Partial<TplSection>) => setEditing((e) => e && ({ ...e, sections: e.sections.map((s, i) => (i === si ? { ...s, ...u } : s)) }));
  const setIt = (si: number, ii: number, u: Partial<TplItem>) => setSec(si, { items: editing!.sections[si].items.map((it, i) => (i === ii ? { ...it, ...u } : it)) });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? (editing.id ? 'Editar modelo' : 'Novo modelo') : 'Modelos de Plano de Ação'}</DialogTitle>
          <DialogDescription>
            {editing ? 'Prazo em dias a partir do dia em que o modelo for aplicado. O responsável por função vem do cadastro do cliente em Clientes da Agência.' : 'Aplique um modelo para gerar o plano deste cliente automaticamente.'}
          </DialogDescription>
        </DialogHeader>

        {!editing ? (
          <div className="space-y-2">
            {list.length === 0 && <p className="text-sm text-muted-foreground">Nenhum modelo criado ainda.</p>}
            {list.map((t) => (
              <div key={t.id} className="flex items-center gap-2 rounded-md border border-border p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.name}</p>
                  {t.description && <p className="truncate text-xs text-muted-foreground">{t.description}</p>}
                </div>
                <Button size="sm" onClick={() => apply(t)} disabled={busy}><Play className="mr-1 h-3.5 w-3.5" />Aplicar</Button>
                <Button size="icon" variant="ghost" onClick={() => openEditor(t)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => del(t.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="outline" onClick={() => openEditor()}><Plus className="mr-1 h-4 w-4" />Novo modelo</Button>
              {currentPlan && <Button variant="outline" onClick={saveCurrentAsTemplate} disabled={busy}>Salvar plano atual como modelo</Button>}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Button variant="ghost" size="sm" onClick={() => setEditing(null)}><ArrowLeft className="mr-1 h-4 w-4" />Voltar</Button>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label>Nome</Label><Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Modelo Onboarding Tráfego Pago" /></div>
              <div className="space-y-1"><Label>Descrição</Label><Input value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} /></div>
            </div>
            {editing.sections.map((sec, si) => (
              <div key={si} className="space-y-2 rounded-md border border-border p-3">
                <div className="flex gap-2">
                  <Input value={sec.name} onChange={(e) => setSec(si, { name: e.target.value })} className="font-semibold" />
                  <Button size="icon" variant="ghost" onClick={() => setEditing({ ...editing, sections: editing.sections.filter((_, i) => i !== si) })}><Trash2 className="h-4 w-4" /></Button>
                </div>
                {sec.items.map((it, ii) => (
                  <div key={ii} className="grid gap-2 rounded bg-muted/40 p-2 sm:grid-cols-[1fr_150px_90px_32px]">
                    <div className="space-y-1">
                      <Input placeholder="Ação" value={it.title} onChange={(e) => setIt(si, ii, { title: e.target.value })} />
                      <Textarea rows={2} placeholder="Checklist (um item por linha)" value={it.checklist} onChange={(e) => setIt(si, ii, { checklist: e.target.value })} className="text-xs" />
                    </div>
                    <Select value={it.responsible_role} onValueChange={(v) => setIt(si, ii, { responsible_role: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{Object.entries(ROLES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                    </Select>
                    <div className="flex items-center gap-1"><span className="text-xs text-muted-foreground">Dia +</span><Input type="number" min={0} value={it.due_offset_days} onChange={(e) => setIt(si, ii, { due_offset_days: Number(e.target.value) })} /></div>
                    <Button size="icon" variant="ghost" onClick={() => setSec(si, { items: sec.items.filter((_, i) => i !== ii) })}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setSec(si, { items: [...sec.items, { title: '', responsible_role: 'none', due_offset_days: 0, checklist: '' }] })}><Plus className="mr-1 h-3.5 w-3.5" />Ação</Button>
              </div>
            ))}
            <div className="flex justify-between">
              <Button variant="outline" onClick={() => setEditing({ ...editing, sections: [...editing.sections, { name: `0${editing.sections.length + 1}. Nova seção`, items: [] }] })}><Plus className="mr-1 h-4 w-4" />Seção</Button>
              <Button onClick={() => saveTemplate()} disabled={busy}>Salvar modelo</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

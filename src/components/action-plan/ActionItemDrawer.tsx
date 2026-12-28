import { useEffect, useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Link2, Lock, MessageCircle, Paperclip, Trash2, Upload, ListChecks, ExternalLink, ClipboardList, ChevronDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  AP_PRIORITY_LABELS, AP_STATUS_LABELS, ApItem, ApSection, actorName, useActiveStaff, useItemDetails, usePlanContent,
} from '@/hooks/useActionPlans';

const ACTION_LABELS: Record<string, string> = {
  criada: 'criou a ação', concluida: 'concluiu a ação', reaberta: 'reabriu a ação', status: 'alterou o status',
  responsavel: 'alterou o responsável', prazo: 'alterou o prazo', editada: 'editou a ação',
  comentario: 'comentou', arquivo: 'anexou um arquivo', link: 'adicionou um link',
};
const fmtDT = (s: string) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

interface Props {
  item: ApItem | null;
  sections: ApSection[];
  planId: string;
  canEdit: boolean;
  onClose: () => void;
}

export function ActionItemDrawer({ item, sections, planId, canEdit, onClose }: Props) {
  const { toast } = useToast();
  const { updateItem, deleteItem } = usePlanContent(planId);
  const { data: staff = [] } = useActiveStaff();
  const d = useItemDetails(item?.id ?? null);
  const [form, setForm] = useState<Partial<ApItem>>({});
  const [newCheck, setNewCheck] = useState('');
  const [link, setLink] = useState({ name: '', url: '' });
  const [comment, setComment] = useState('');
  const [internal, setInternal] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);

  const [linkedCount, setLinkedCount] = useState(0);
  useEffect(() => { if (item) setForm(item); }, [item?.id]);
  useEffect(() => {
    if (!item?.id) return;
    (supabase as any).from('agency_tasks').select('assigned_to_staff_id').eq('action_plan_item_id', item.id)
      .then(({ data }: any) => setLinkedCount(new Set((data || []).map((t: any) => t.assigned_to_staff_id)).size));
  }, [item?.id]);
  if (!item) return null;

  const save = (u: Partial<ApItem>) => {
    setForm((f) => ({ ...f, ...u }));
    updateItem.mutate({ id: item.id, ...u });
  };
  const saveText = (k: 'title' | 'description' | 'observations') => {
    if ((form[k] ?? '') !== (item[k] ?? '')) updateItem.mutate({ id: item.id, [k]: form[k] || (k === 'title' ? item.title : null) });
  };

  const respIds: string[] = form.assigned_staff_ids?.length ? form.assigned_staff_ids : form.assigned_to_staff_id ? [form.assigned_to_staff_id] : [];
  const respClient = !!(form.client_responsible || form.responsible_type === 'cliente');
  const setResp = (ids: string[], client: boolean) => {
    const u: Partial<ApItem> = {
      assigned_staff_ids: ids, assigned_to_staff_id: ids[0] ?? null, client_responsible: client,
      responsible_type: client && ids.length === 0 ? 'cliente' : 'staff',
    };
    if (client && !respClient && form.status !== 'concluido') u.status = 'aguardando_cliente';
    save(u);
  };
  const toggleStaff = (id: string) => setResp(respIds.includes(id) ? respIds.filter((x) => x !== id) : [...respIds, id], respClient);

  const addCheck = async () => {
    if (!newCheck.trim()) return;
    await d.db.from('client_action_plan_checklist').insert({ item_id: item.id, title: newCheck.trim(), position: d.checklist.length });
    setNewCheck(''); d.refresh();
  };
  const toggleCheck = async (c: any) => {
    const { data: u } = await supabase.auth.getUser();
    await d.db.from('client_action_plan_checklist').update({ completed: !c.completed, completed_at: !c.completed ? new Date().toISOString() : null, completed_by: !c.completed ? u.user?.id : null }).eq('id', c.id);
    d.refresh();
  };
  const delCheck = async (id: string) => { await d.db.from('client_action_plan_checklist').delete().eq('id', id); d.refresh(); };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const name = await actorName();
      const { data: u } = await supabase.auth.getUser();
      for (const f of Array.from(files)) {
        if (f.size > 20 * 1024 * 1024) { toast({ title: `${f.name} passa de 20 MB`, variant: 'destructive' }); continue; }
        const path = `${item.account_id}/${item.id}/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`;
        const { error } = await supabase.storage.from('action-plan-attachments').upload(path, f, { contentType: f.type });
        if (error) throw error;
        await d.db.from('client_action_plan_attachments').insert({ item_id: item.id, type: 'file', name: f.name, storage_path: path, mime_type: f.type, created_by: u.user?.id, created_by_name: name });
      }
      d.refresh();
    } catch (e: any) {
      toast({ title: 'Erro ao enviar arquivo', description: e.message, variant: 'destructive' });
    } finally { setUploading(false); }
  };
  const addLink = async () => {
    let url = link.url.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    const { data: u } = await supabase.auth.getUser();
    await d.db.from('client_action_plan_attachments').insert({ item_id: item.id, type: 'link', name: link.name.trim() || url, url, created_by: u.user?.id, created_by_name: await actorName() });
    setLink({ name: '', url: '' }); d.refresh();
  };
  const openAttachment = async (a: any) => {
    if (a.type === 'link') return window.open(a.url, '_blank', 'noopener');
    const { data } = await supabase.storage.from('action-plan-attachments').createSignedUrl(a.storage_path, 600);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
  };
  const delAttachment = async (a: any) => {
    if (a.storage_path) await supabase.storage.from('action-plan-attachments').remove([a.storage_path]);
    await d.db.from('client_action_plan_attachments').delete().eq('id', a.id);
    d.refresh();
  };

  const sendComment = async () => {
    if (!comment.trim()) return;
    const { data: u } = await supabase.auth.getUser();
    await d.db.from('client_action_plan_comments').insert({ item_id: item.id, user_id: u.user?.id, user_name: await actorName(), content: comment.trim(), is_internal: internal });
    setComment(''); d.refresh();
  };

  const createTask = async () => {
    if (!respIds.length || !form.due_date) {
      toast({ title: 'Defina ao menos um funcionário responsável e o prazo antes', variant: 'destructive' });
      return;
    }
    setCreatingTask(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { data: existing } = await (supabase as any).from('agency_tasks').select('assigned_to_staff_id').eq('action_plan_item_id', item.id);
      const have = new Set((existing || []).map((t: any) => t.assigned_to_staff_id));
      const missing = respIds.filter((id) => !have.has(id));
      if (!missing.length) { toast({ title: 'Todos os responsáveis já têm cartão' }); return; }
      const { data: ts, error } = await supabase.from('agency_tasks').insert(missing.map((sid) => ({
        title: form.title || item.title,
        description: form.description ?? null,
        account_id: item.account_id,
        assigned_to_staff_id: sid,
        area: 'outro', priority: (form.priority || 'media') as any, status: 'a_fazer',
        start_date: form.start_date ?? null, due_date: form.due_date, recurrence: 'unica',
        observations: 'Criado a partir do Plano de Ação',
        created_by: u.user?.id,
        action_plan_item_id: item.id,
      })) as any).select('id');
      if (error) throw error;
      if (!item.linked_agency_task_id && ts?.[0]) save({ linked_agency_task_id: ts[0].id });
      setLinkedCount((have.size || 0) + missing.length);
      toast({ title: missing.length > 1 ? `${missing.length} cartões criados na Gestão de Tarefas` : 'Tarefa criada na Gestão de Tarefas' });
    } catch (e: any) {
      toast({ title: 'Erro ao criar tarefa', description: e.message, variant: 'destructive' });
    } finally { setCreatingTask(false); }
  };

  const doneCount = d.checklist.filter((c: any) => c.completed).length;
  const staffName = (id: string | null) => staff.find((s) => s.id === id)?.name;

  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="sr-only">Detalhes da ação</SheetTitle>
          <Input
            value={form.title ?? ''} disabled={!canEdit}
            onChange={(e) => setForm({ ...form, title: e.target.value })} onBlur={() => saveText('title')}
            className="border-none px-0 text-lg font-semibold shadow-none focus-visible:ring-0"
          />
          {item.completed_at && (
            <p className="text-xs text-muted-foreground">Concluído por {item.completed_by_name || '—'} • {new Date(item.completed_at).toLocaleDateString('pt-BR')}</p>
          )}
        </SheetHeader>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Status</Label>
            <Select value={form.status} onValueChange={(v) => save({ status: v as any })} disabled={!canEdit}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(AP_STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Prioridade</Label>
            <Select value={form.priority} onValueChange={(v) => save({ priority: v as any })} disabled={!canEdit}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(AP_PRIORITY_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Responsável</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" disabled={!canEdit} className="w-full justify-between font-normal">
                  <span className="truncate">
                    {[...(respClient ? ['Cliente'] : []), ...respIds.map((id) => staffName(id)?.split(' ')[0]).filter(Boolean)].join(', ') || 'Sem responsável'}
                  </span>
                  <ChevronDown className="h-4 w-4 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="max-h-72 w-64 overflow-y-auto p-2" align="start">
                <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
                  <Checkbox checked={respClient} onCheckedChange={() => setResp(respIds, !respClient)} />Cliente
                </label>
                {staff.map((s) => (
                  <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
                    <Checkbox checked={respIds.includes(s.id)} onCheckedChange={() => toggleStaff(s.id)} />{s.name}
                  </label>
                ))}
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Seção</Label>
            <Select value={form.section_id || 'none'} onValueChange={(v) => save({ section_id: v === 'none' ? null : v })} disabled={!canEdit}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem seção</SelectItem>
                {sections.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Data inicial</Label>
            <Input type="date" value={form.start_date ?? ''} disabled={!canEdit} onChange={(e) => save({ start_date: e.target.value || null })} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Prazo</Label>
            <Input type="date" value={form.due_date ?? ''} disabled={!canEdit} onChange={(e) => save({ due_date: e.target.value || null })} />
          </div>
        </div>

        {canEdit && (
          <div className="mt-3 flex items-center justify-between rounded-md border border-border p-3">
            <div className="text-sm">
              <p className="font-medium">Tarefa na Gestão de Tarefas</p>
              <p className="text-xs text-muted-foreground">
                {linkedCount > 0 ? `${linkedCount} de ${respIds.length || linkedCount} responsáveis com cartão. Concluir a ação conclui todos os cartões; a ação conclui sozinha quando todos forem concluídos.` : 'Cria um cartão para cada funcionário responsável, ligado a esta ação.'}
              </p>
            </div>
            {linkedCount > 0 && linkedCount >= respIds.length
              ? <Badge variant="secondary"><ClipboardList className="mr-1 h-3 w-3" />Ligada</Badge>
              : <Button size="sm" variant="outline" onClick={createTask} disabled={creatingTask}>{linkedCount > 0 ? 'Criar para os demais' : respIds.length > 1 ? 'Criar tarefas' : 'Criar tarefa'}</Button>}
          </div>
        )}

        <div className="mt-4 space-y-1">
          <Label className="text-xs">Descrição</Label>
          <Textarea rows={3} value={form.description ?? ''} disabled={!canEdit} onChange={(e) => setForm({ ...form, description: e.target.value })} onBlur={() => saveText('description')} />
        </div>
        {canEdit && (
          <div className="mt-3 space-y-1">
            <Label className="text-xs">Observações</Label>
            <Textarea rows={2} value={form.observations ?? ''} onChange={(e) => setForm({ ...form, observations: e.target.value })} onBlur={() => saveText('observations')} />
          </div>
        )}

        <Tabs defaultValue="checklist" className="mt-5">
          <TabsList className="w-full">
            <TabsTrigger value="checklist" className="flex-1"><ListChecks className="mr-1 h-4 w-4" />Checklist {d.checklist.length > 0 && `${doneCount}/${d.checklist.length}`}</TabsTrigger>
            <TabsTrigger value="anexos" className="flex-1"><Paperclip className="mr-1 h-4 w-4" />Anexos</TabsTrigger>
            <TabsTrigger value="comentarios" className="flex-1"><MessageCircle className="mr-1 h-4 w-4" />Comentários</TabsTrigger>
            {canEdit && <TabsTrigger value="historico" className="flex-1">Histórico</TabsTrigger>}
          </TabsList>

          <TabsContent value="checklist" className="space-y-2">
            {d.checklist.map((c: any) => (
              <div key={c.id} className="group flex items-center gap-2">
                <Checkbox checked={c.completed} disabled={!canEdit} onCheckedChange={() => toggleCheck(c)} />
                <span className={c.completed ? 'flex-1 text-sm text-muted-foreground line-through' : 'flex-1 text-sm'}>{c.title}</span>
                {canEdit && <Button size="icon" variant="ghost" className="h-7 w-7 opacity-0 group-hover:opacity-100" onClick={() => delCheck(c.id)}><Trash2 className="h-3.5 w-3.5" /></Button>}
              </div>
            ))}
            {canEdit && (
              <>
                <div className="flex gap-2">
                  <Input placeholder="Novo item..." value={newCheck} onChange={(e) => setNewCheck(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCheck()} />
                  <Button variant="outline" onClick={addCheck}>Adicionar</Button>
                </div>
                <label className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                  <Switch checked={!!form.auto_complete_on_checklist} onCheckedChange={(v) => save({ auto_complete_on_checklist: v })} />
                  Concluir a ação automaticamente quando todos os itens forem marcados
                </label>
              </>
            )}
          </TabsContent>

          <TabsContent value="anexos" className="space-y-2">
            {d.attachments.length === 0 && <p className="text-sm text-muted-foreground">Nenhum anexo ainda.</p>}
            {d.attachments.map((a: any) => (
              <div key={a.id} className="flex items-center gap-2 rounded-md border border-border p-2">
                {a.type === 'link' ? <Link2 className="h-4 w-4 text-primary" /> : <Paperclip className="h-4 w-4 text-primary" />}
                <div className="min-w-0 flex-1">
                  <button className="block truncate text-left text-sm font-medium hover:underline" onClick={() => openAttachment(a)}>{a.name}</button>
                  <p className="text-[11px] text-muted-foreground">{a.created_by_name || '—'} • {fmtDT(a.created_at)}</p>
                </div>
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openAttachment(a)}><ExternalLink className="h-3.5 w-3.5" /></Button>
                {canEdit && <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => delAttachment(a)}><Trash2 className="h-3.5 w-3.5" /></Button>}
              </div>
            ))}
            {canEdit && (
              <div className="space-y-2 pt-2">
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground hover:bg-muted/50">
                  <Upload className="h-4 w-4" />{uploading ? 'Enviando...' : 'Adicionar arquivo (até 20 MB)'}
                  <input type="file" multiple className="hidden" onChange={(e) => upload(e.target.files)} disabled={uploading} />
                </label>
                <div className="flex gap-2">
                  <Input placeholder="Nome do link" value={link.name} onChange={(e) => setLink({ ...link, name: e.target.value })} className="w-1/3" />
                  <Input placeholder="https://..." value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
                  <Button variant="outline" onClick={addLink}>Adicionar</Button>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="comentarios" className="space-y-2">
            {d.comments.length === 0 && <p className="text-sm text-muted-foreground">Nenhum comentário.</p>}
            {d.comments.map((c: any) => (
              <div key={c.id} className="rounded-md border border-border p-2">
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="font-medium text-foreground">{c.user_name || '—'}</span>
                  <span>{fmtDT(c.created_at)}</span>
                  {c.is_internal ? <Badge variant="outline" className="h-5 text-[10px]"><Lock className="mr-1 h-3 w-3" />Interno</Badge> : <Badge variant="secondary" className="h-5 text-[10px]">Compartilhado</Badge>}
                </div>
                <p className="mt-1 whitespace-pre-wrap text-sm">{c.content}</p>
              </div>
            ))}
            {canEdit && (
              <div className="space-y-2 pt-2">
                <Textarea rows={2} placeholder="Escreva um comentário..." value={comment} onChange={(e) => setComment(e.target.value)} />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Switch checked={internal} onCheckedChange={setInternal} />
                    {internal ? 'Interno (só a equipe vê)' : 'Compartilhado (o cliente pode ver)'}
                  </label>
                  <Button size="sm" onClick={sendComment}>Comentar</Button>
                </div>
              </div>
            )}
          </TabsContent>

          {canEdit && (
            <TabsContent value="historico" className="space-y-2">
              {d.activity.map((a: any) => (
                <div key={a.id} className="border-l-2 border-border pl-3 text-sm">
                  <p><span className="font-medium">{a.user_name || 'Sistema'}</span> {ACTION_LABELS[a.action] || a.action}
                    {a.action === 'status' || a.action === 'concluida' || a.action === 'reaberta'
                      ? <span className="text-muted-foreground"> — {AP_STATUS_LABELS[a.old_value as keyof typeof AP_STATUS_LABELS] || a.old_value} → {AP_STATUS_LABELS[a.new_value as keyof typeof AP_STATUS_LABELS] || a.new_value}</span>
                      : a.old_value || a.new_value ? <span className="text-muted-foreground"> — {a.old_value ? `${a.old_value} → ` : ''}{a.new_value}</span> : null}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{fmtDT(a.created_at)}</p>
                </div>
              ))}
            </TabsContent>
          )}
        </Tabs>

        {canEdit && (
          <div className="mt-6 border-t border-border pt-4">
            <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { if (confirm('Excluir esta ação?')) { deleteItem.mutate(item.id); onClose(); } }}>
              <Trash2 className="mr-2 h-4 w-4" />Excluir ação
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { DndContext, DragEndEvent, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ChevronDown, ChevronRight, GripVertical, LayoutTemplate, ListChecks, MoreHorizontal, Plus, Search, Share2, Sparkles, Target, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import {
  AP_PRIORITY_LABELS, AP_STATUS_LABELS, ApItem, ApSection, isOverdue, useActionPlans, useActiveStaff, usePlanContent,
} from '@/hooks/useActionPlans';
import { StatusDot } from '@/components/action-plan/StatusDot';
import { ActionItemDrawer } from '@/components/action-plan/ActionItemDrawer';
import { ShareDialog } from '@/components/action-plan/ShareDialog';
import { TemplatesDialog } from '@/components/action-plan/TemplatesDialog';
import { AIGenerateDialog } from '@/components/action-plan/AIGenerateDialog';

const fmtDate = (d: string | null) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '');

function SortableRow({ id, disabled, children }: { id: string; disabled?: boolean; children: (handle: any) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && 'relative z-10 opacity-80')}>
      {children({ ...attributes, ...listeners })}
    </div>
  );
}

export default function PlanoDeAcao() {
  const { currentAccountName } = useCurrentAccount();
  const { isAdmin, isStaff } = useAccessProfile();
  const { permissions } = useStaffPermissions();
  const canEdit = isAdmin || isStaff || permissions.isAgencyStaff;
  const { plans, isLoading, createPlan, updatePlan, deletePlan, accountId } = useActionPlans();
  const [planId, setPlanId] = useState<string | null>(null);
  const content = usePlanContent(planId);
  const { data: staff = [] } = useActiveStaff();

  const [search, setSearch] = useState('');
  const [fStatus, setFStatus] = useState('todos');
  const [fResp, setFResp] = useState('todos');
  const [fPrio, setFPrio] = useState('todas');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({ name: '', description: '', target_date: '' });
  const [renaming, setRenaming] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [reopen, setReopen] = useState<ApItem | null>(null);
  const [quickAdd, setQuickAdd] = useState<Record<string, string>>({});

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  useEffect(() => {
    if (!plans.length) { setPlanId(null); return; }
    if (!planId || !plans.find((p) => p.id === planId)) setPlanId(plans[plans.length - 1].id);
  }, [plans]);

  const plan = plans.find((p) => p.id === planId) || null;
  const sections = content.data?.sections || [];
  const items = content.data?.items || [];
  const checklist = content.data?.checklist || [];

  const stats = useMemo(() => {
    const active = items.filter((i) => i.status !== 'cancelado');
    const done = active.filter((i) => i.status === 'concluido').length;
    return {
      total: active.length, done,
      doing: active.filter((i) => i.status === 'em_andamento' || i.status === 'em_revisao').length,
      pending: active.filter((i) => i.status === 'pendente' || i.status === 'aguardando_cliente').length,
      waiting: active.filter((i) => i.status === 'aguardando_cliente').length,
      late: active.filter(isOverdue).length,
      pct: active.length ? Math.round((done / active.length) * 100) : 0,
    };
  }, [items]);

  const filtered = useMemo(() => items.filter((i) => {
    if (search && !i.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (fStatus === 'atrasadas' && !isOverdue(i)) return false;
    if (fStatus !== 'todos' && fStatus !== 'atrasadas' && i.status !== fStatus) return false;
    if (fResp === 'cliente' && !i.client_responsible && i.responsible_type !== 'cliente') return false;
    if (fResp !== 'todos' && fResp !== 'cliente' && !(i.assigned_staff_ids || []).includes(fResp) && i.assigned_to_staff_id !== fResp) return false;
    if (fPrio !== 'todas' && i.priority !== fPrio) return false;
    return true;
  }), [items, search, fStatus, fResp, fPrio]);
  const hasFilters = !!search || fStatus !== 'todos' || fResp !== 'todos' || fPrio !== 'todas';

  const groups: { section: ApSection | null; items: ApItem[]; all: ApItem[] }[] = [
    ...sections.map((s) => ({ section: s, items: filtered.filter((i) => i.section_id === s.id), all: items.filter((i) => i.section_id === s.id) })),
  ];
  const orphan = items.filter((i) => !i.section_id || !sections.find((s) => s.id === i.section_id));
  if (orphan.length) groups.push({ section: null, items: filtered.filter((i) => orphan.includes(i)), all: orphan });

  const toggleDone = (i: ApItem) => {
    if (!canEdit) return;
    if (i.status === 'concluido') setReopen(i);
    else content.updateItem.mutate({ id: i.id, status: 'concluido' });
  };

  const onSectionDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = sections.map((s) => s.id);
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    content.reorder('client_action_plan_sections', next.map((id, position) => ({ id, position })));
  };
  const onItemDragEnd = (list: ApItem[]) => (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = list.map((i) => i.id);
    const next = arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id)));
    content.reorder('client_action_plan_items', next.map((id, position) => ({ id, position })));
  };

  const submitPlan = async () => {
    if (!planForm.name.trim()) return;
    if (renaming && plan) {
      await updatePlan.mutateAsync({ id: plan.id, name: planForm.name.trim(), description: planForm.description || null, target_date: planForm.target_date || null });
    } else {
      const p = await createPlan.mutateAsync({ name: planForm.name.trim(), description: planForm.description || undefined, target_date: planForm.target_date || null });
      setPlanId(p.id);
    }
    setNewPlanOpen(false);
  };

  const addQuick = (sectionId: string | null) => {
    const key = sectionId ?? 'none';
    const title = (quickAdd[key] || '').trim();
    if (!title) return;
    content.addItem.mutate({ title, section_id: sectionId });
    setQuickAdd({ ...quickAdd, [key]: '' });
  };

  const staffName = (id: string | null) => staff.find((s) => s.id === id)?.name.split(' ')[0];
  const openItem = items.find((i) => i.id === openItemId) || null;

  const renderItem = (i: ApItem, handle: any) => {
    const late = isOverdue(i);
    const done = i.status === 'concluido';
    const cl = checklist.filter((c) => c.item_id === i.id);
    return (
      <div className="group flex items-center gap-2 rounded-md px-2 py-2 hover:bg-muted/50">
        {canEdit && !hasFilters && <button {...handle} className="cursor-grab text-muted-foreground/40 opacity-0 group-hover:opacity-100" aria-label="Mover"><GripVertical className="h-4 w-4" /></button>}
        <Checkbox checked={done} disabled={!canEdit} onCheckedChange={() => toggleDone(i)} aria-label="Concluir" />
        <StatusDot status={late ? 'atrasado' : i.status} />
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpenItemId(i.id)}>
          <p className={cn('truncate text-sm font-medium', done && 'text-muted-foreground line-through')}>{i.title}</p>
          {done && i.completed_at && (
            <p className="text-[11px] text-muted-foreground">Concluído por {i.completed_by_name || '—'} • {new Date(i.completed_at).toLocaleDateString('pt-BR')}</p>
          )}
          {!done && i.status !== 'pendente' && (
            <p className={cn('text-[11px]', i.status === 'aguardando_cliente' ? 'text-warning' : 'text-primary')}>{AP_STATUS_LABELS[i.status]}</p>
          )}
        </button>
        {cl.length > 0 && <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex"><ListChecks className="h-3.5 w-3.5" />{cl.filter((c) => c.completed).length}/{cl.length}</span>}
        {(i.priority === 'alta' || i.priority === 'urgente') && !done && (
          <span className={cn('hidden rounded px-1.5 py-0.5 text-[10px] font-medium sm:inline', i.priority === 'urgente' ? 'bg-destructive/10 text-destructive' : 'bg-warning/10 text-warning')}>{AP_PRIORITY_LABELS[i.priority]}</span>
        )}
        {(() => {
          const names = [
            ...(i.client_responsible || i.responsible_type === 'cliente' ? ['Cliente'] : []),
            ...((i.assigned_staff_ids?.length ? i.assigned_staff_ids : i.assigned_to_staff_id ? [i.assigned_to_staff_id] : []).map((id) => staffName(id)).filter(Boolean) as string[]),
          ];
          return (
            <span className="hidden w-32 truncate text-right text-xs text-muted-foreground sm:block" title={names.join(', ')}>
              {names.join(', ')}
            </span>
          );
        })()}
        <span className={cn('w-12 text-right text-xs', late ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{fmtDate(i.due_date)}</span>
      </div>
    );
  };

  return (
    <MainLayout showStats={false}>
      <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Target className="h-6 w-6 text-primary" />Plano de Ação</h1>
            <p className="text-sm text-muted-foreground">Planejamento e acompanhamento das ações de {currentAccountName || 'cliente'}.</p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => { setRenaming(false); setPlanForm({ name: '', description: '', target_date: '' }); setNewPlanOpen(true); }}><Plus className="mr-1 h-4 w-4" />Novo Plano</Button>
              <Button variant="outline" onClick={() => setTplOpen(true)}><LayoutTemplate className="mr-1 h-4 w-4" />Modelos</Button>
              <Button variant="outline" onClick={() => setAiOpen(true)}><Sparkles className="mr-1 h-4 w-4" />Gerar com IA</Button>
              {plan && <Button variant="outline" onClick={() => setShareOpen(true)}><Share2 className="mr-1 h-4 w-4" />Compartilhar</Button>}
            </div>
          )}
        </div>

        {isLoading ? <Skeleton className="h-40 w-full" /> : !plan ? (
          <Card><CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <Target className="h-10 w-10 text-muted-foreground/50" />
            <p className="font-medium">Nenhum plano de ação ainda</p>
            <p className="max-w-sm text-sm text-muted-foreground">Crie um plano em branco ou aplique um modelo para começar.</p>
            {canEdit && <div className="flex gap-2"><Button onClick={() => setNewPlanOpen(true)}>Criar plano</Button><Button variant="outline" onClick={() => setTplOpen(true)}>Usar modelo</Button><Button variant="outline" onClick={() => setAiOpen(true)}><Sparkles className="mr-1 h-4 w-4" />Gerar com IA</Button></div>}
          </CardContent></Card>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={planId ?? ''} onValueChange={setPlanId}>
                <SelectTrigger className="w-auto min-w-[260px] font-semibold"><SelectValue /></SelectTrigger>
                <SelectContent>{plans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
              {canEdit && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onClick={() => { setRenaming(true); setPlanForm({ name: plan.name, description: plan.description || '', target_date: plan.target_date || '' }); setNewPlanOpen(true); }}>Editar plano</DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive" onClick={() => { if (confirm(`Excluir o plano "${plan.name}" e todas as suas ações?`)) deletePlan.mutate(plan.id); }}>Excluir plano</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {plan.target_date && <span className="text-xs text-muted-foreground">Meta: {plan.target_date.split('-').reverse().join('/')}</span>}
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
              <Card className="col-span-2"><CardContent className="p-4">
                <p className="text-xs font-medium uppercase text-muted-foreground">Progresso geral</p>
                <p className="text-3xl font-bold text-primary">{stats.pct}%</p>
                <Progress value={stats.pct} className="mt-2 h-2" />
                <p className="mt-1 text-xs text-muted-foreground">{stats.done} de {stats.total} ações concluídas</p>
              </CardContent></Card>
              {[
                { l: 'Total', v: stats.total, c: '' , f: 'todos'},
                { l: 'Concluídas', v: stats.done, c: 'text-success', f: 'concluido' },
                { l: 'Em andamento', v: stats.doing, c: 'text-primary', f: 'em_andamento' },
                { l: 'Atrasadas', v: stats.late, c: 'text-destructive', f: 'atrasadas' },
              ].map((k) => (
                <Card key={k.l} className="cursor-pointer transition-colors hover:bg-muted/40" onClick={() => setFStatus(k.f)}><CardContent className="p-4">
                  <p className="text-xs font-medium uppercase text-muted-foreground">{k.l}</p>
                  <p className={cn('text-2xl font-bold', k.c)}>{k.v}</p>
                  {k.l === 'Total' && <p className="text-[11px] text-muted-foreground">{stats.pending} pendentes • {stats.waiting} aguardando cliente</p>}
                </CardContent></Card>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Buscar ação..." value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <Select value={fStatus} onValueChange={setFStatus}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os status</SelectItem>
                  <SelectItem value="atrasadas">Atrasadas</SelectItem>
                  {Object.entries(AP_STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={fResp} onValueChange={setFResp}>
                <SelectTrigger className="w-44"><User className="mr-1 h-3.5 w-3.5" /><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos responsáveis</SelectItem>
                  <SelectItem value="cliente">Cliente</SelectItem>
                  {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={fPrio} onValueChange={setFPrio}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Prioridade</SelectItem>
                  {Object.entries(AP_PRIORITY_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
              {hasFilters && <Button variant="ghost" onClick={() => { setSearch(''); setFStatus('todos'); setFResp('todos'); setFPrio('todas'); }}>Limpar</Button>}
            </div>

            {content.isLoading ? <Skeleton className="h-64 w-full" /> : (
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onSectionDragEnd}>
                <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-3">
                    {groups.map(({ section, items: vis, all }) => {
                      const key = section?.id ?? 'none';
                      const isCol = collapsed[key];
                      const doneCount = all.filter((i) => i.status === 'concluido').length;
                      if (hasFilters && vis.length === 0) return null;
                      const body = (handle: any) => (
                        <Card>
                          <div className="group flex items-center gap-2 border-b border-border px-3 py-2.5">
                            {canEdit && section && <button {...handle} className="cursor-grab text-muted-foreground/40 opacity-0 group-hover:opacity-100" aria-label="Mover seção"><GripVertical className="h-4 w-4" /></button>}
                            <button className="flex flex-1 items-center gap-2 text-left" onClick={() => setCollapsed({ ...collapsed, [key]: !isCol })}>
                              {isCol ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              <span className="text-sm font-semibold uppercase tracking-wide">{section?.name ?? 'Sem seção'}</span>
                            </button>
                            <span className={cn('text-xs font-medium', all.length && doneCount === all.length ? 'text-success' : 'text-muted-foreground')}>{doneCount}/{all.length}</span>
                            {canEdit && section && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent>
                                  <DropdownMenuItem onClick={() => { const n = prompt('Nome da seção', section.name); if (n?.trim()) content.updateSection.mutate({ id: section.id, name: n.trim() }); }}>Renomear</DropdownMenuItem>
                                  <DropdownMenuItem className="text-destructive" onClick={() => { if (confirm('Excluir a seção? As ações ficam em "Sem seção".')) content.deleteSection.mutate(section.id); }}>Excluir seção</DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </div>
                          {!isCol && (
                            <div className="p-1">
                              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onItemDragEnd(vis)}>
                                <SortableContext items={vis.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                                  {vis.map((i) => <SortableRow key={i.id} id={i.id} disabled={!canEdit || hasFilters}>{(h) => renderItem(i, h)}</SortableRow>)}
                                </SortableContext>
                              </DndContext>
                              {vis.length === 0 && <p className="px-3 py-2 text-xs text-muted-foreground">Nenhuma ação nesta seção.</p>}
                              {canEdit && (
                                <div className="flex items-center gap-2 px-2 py-1">
                                  <Plus className="h-4 w-4 text-muted-foreground" />
                                  <Input
                                    value={quickAdd[key] || ''} onChange={(e) => setQuickAdd({ ...quickAdd, [key]: e.target.value })}
                                    onKeyDown={(e) => e.key === 'Enter' && addQuick(section?.id ?? null)}
                                    placeholder="Nova ação (Enter para adicionar)" className="h-8 border-none shadow-none focus-visible:ring-0"
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </Card>
                      );
                      return section
                        ? <SortableRow key={key} id={section.id} disabled={!canEdit}>{body}</SortableRow>
                        : <div key={key}>{body(null)}</div>;
                    })}
                  </div>
                </SortableContext>
              </DndContext>
            )}
            {canEdit && (
              <Button variant="outline" onClick={() => { const n = prompt('Nome da nova seção', `${String(sections.length + 1).padStart(2, '0')}. `); if (n?.trim()) content.addSection.mutate(n.trim()); }}>
                <Plus className="mr-1 h-4 w-4" />Nova seção
              </Button>
            )}
          </>
        )}
      </div>

      {plan && openItem && (
        <ActionItemDrawer item={openItem} sections={sections} planId={plan.id} canEdit={canEdit} onClose={() => setOpenItemId(null)} />
      )}
      {plan && <ShareDialog planId={plan.id} open={shareOpen} onOpenChange={setShareOpen} />}
      {accountId && (
        <TemplatesDialog open={tplOpen} onOpenChange={setTplOpen} accountId={accountId}
          currentPlan={plan ? { id: plan.id, name: plan.name, sections, items } : null}
          onApplied={(id) => setPlanId(id)} />
      )}
      {accountId && (
        <AIGenerateDialog open={aiOpen} onOpenChange={setAiOpen} accountId={accountId}
          onApplied={(id) => setPlanId(id)} />
      )}

      <Dialog open={newPlanOpen} onOpenChange={setNewPlanOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{renaming ? 'Editar plano' : 'Novo Plano de Ação'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1"><Label>Nome</Label><Input autoFocus value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} placeholder="Plano Estratégico Setembro/2026" /></div>
            <div className="space-y-1"><Label>Descrição</Label><Input value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} /></div>
            <div className="space-y-1"><Label>Data meta</Label><Input type="date" value={planForm.target_date} onChange={(e) => setPlanForm({ ...planForm, target_date: e.target.value })} /></div>
          </div>
          <DialogFooter><Button onClick={submitPlan} disabled={!planForm.name.trim()}>Salvar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!reopen} onOpenChange={(o) => !o && setReopen(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reabrir ação?</AlertDialogTitle>
            <AlertDialogDescription>"{reopen?.title}" voltará para Pendente{reopen?.linked_agency_task_id ? ' e o cartão na Gestão de Tarefas também será reaberto' : ''}.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (reopen) content.updateItem.mutate({ id: reopen.id, status: 'pendente' }); setReopen(null); }}>Reabrir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}

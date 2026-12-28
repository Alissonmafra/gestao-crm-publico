import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2, ArrowLeft, ChevronRight, X, Copy, Pencil, FolderOpen } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { WeekdaysPicker, formatWeekdays } from '@/components/agency-tasks/WeekdaysPicker';
import {
  useAgencyTaskTemplates,
  useTemplateItems,
  useCreateTemplate,
  useDeleteTemplate,
  useDuplicateTemplate,
  useUpdateTemplate,
  useTemplateItemMutations,
} from '@/hooks/useAgencyTaskTemplates';
import {
  TASK_AREA_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_RECURRENCE_LABELS,
  TaskArea,
  TaskPriority,
  TaskRecurrence,
} from '@/types/agency-task';

export default function AdminTarefasModelos() {
  const navigate = useNavigate();
  const { data: templates = [], isLoading } = useAgencyTaskTemplates();
  const createT = useCreateTemplate();
  const delT = useDeleteTemplate();
  const dupT = useDuplicateTemplate();
  const updT = useUpdateTemplate();
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [newTemplate, setNewTemplate] = useState({ name: '', description: '', is_onboarding: false });
  const [editTarget, setEditTarget] = useState<{ id: string; name: string; description: string; is_onboarding: boolean } | null>(null);

  return (
    <AdminLayout>
      <div className="container mx-auto p-4 md:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/admin/tarefas')}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Modelos de Processo</h1>
              <p className="text-sm text-muted-foreground">
                Crie templates reutilizáveis (onboarding, rotinas mensais, etc).
              </p>
            </div>
          </div>
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4 mr-1" /> Novo modelo
          </Button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {isLoading && <p>Carregando...</p>}
          {templates.map((t) => (
            <Card
              key={t.id}
              className="p-4 cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => setSelected(t.id)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2 flex-wrap">
                    <h3 className="font-semibold break-words">{t.name}</h3>
                    {t.is_onboarding && <Badge variant="secondary">Onboarding</Badge>}
                  </div>
                  {t.description && (
                    <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                      {t.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    title="Editar"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditTarget({
                        id: t.id,
                        name: t.name,
                        description: t.description || '',
                        is_onboarding: !!t.is_onboarding,
                      });
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    title="Duplicar"
                    disabled={dupT.isPending}
                    onClick={(e) => {
                      e.stopPropagation();
                      dupT.mutate(t.id);
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    title="Excluir"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (confirm('Excluir este modelo?')) delT.mutate(t.id);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>
            </Card>
          ))}
        </div>

        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo modelo</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div>
                <Label>Nome *</Label>
                <Input
                  value={newTemplate.name}
                  onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
                />
              </div>
              <div>
                <Label>Descrição</Label>
                <Textarea
                  value={newTemplate.description}
                  onChange={(e) =>
                    setNewTemplate({ ...newTemplate, description: e.target.value })
                  }
                />
              </div>
              <label className="flex items-center gap-2">
                <Checkbox
                  checked={newTemplate.is_onboarding}
                  onCheckedChange={(v) =>
                    setNewTemplate({ ...newTemplate, is_onboarding: !!v })
                  }
                />
                <span className="text-sm">Marcar como modelo de onboarding</span>
              </label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCreate(false)}>
                Cancelar
              </Button>
              <Button
                disabled={!newTemplate.name || createT.isPending}
                onClick={async () => {
                  await createT.mutateAsync(newTemplate);
                  setNewTemplate({ name: '', description: '', is_onboarding: false });
                  setShowCreate(false);
                }}
              >
                Criar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!editTarget} onOpenChange={(v) => !v && setEditTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar modelo</DialogTitle>
            </DialogHeader>
            {editTarget && (
              <div className="space-y-3 py-2">
                <div>
                  <Label>Nome *</Label>
                  <Input
                    value={editTarget.name}
                    onChange={(e) => setEditTarget({ ...editTarget, name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Descrição</Label>
                  <Textarea
                    value={editTarget.description}
                    onChange={(e) =>
                      setEditTarget({ ...editTarget, description: e.target.value })
                    }
                  />
                </div>
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={editTarget.is_onboarding}
                    onCheckedChange={(v) =>
                      setEditTarget({ ...editTarget, is_onboarding: !!v })
                    }
                  />
                  <span className="text-sm">Marcar como modelo de onboarding</span>
                </label>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditTarget(null)}>
                Cancelar
              </Button>
              <Button
                disabled={!editTarget?.name || updT.isPending}
                onClick={async () => {
                  if (!editTarget) return;
                  await updT.mutateAsync({
                    id: editTarget.id,
                    name: editTarget.name,
                    description: editTarget.description || null,
                    is_onboarding: editTarget.is_onboarding,
                  } as any);
                  setEditTarget(null);
                }}
              >
                Salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <TemplateItemsDialog templateId={selected} onClose={() => setSelected(null)} />
      </div>
    </AdminLayout>
  );
}

function TemplateItemsDialog({
  templateId,
  onClose,
}: {
  templateId: string | null;
  onClose: () => void;
}) {
  const { data: items = [] } = useTemplateItems(templateId);
  const m = useTemplateItemMutations(templateId || '');
  const [showAdd, setShowAdd] = useState(false);
  const initialForm = {
    title: '',
    description: '',
    area: 'administrativo' as TaskArea,
    priority: 'media' as TaskPriority,
    recurrence: 'unica' as TaskRecurrence,
    due_offset_days: 7,
    business_days_only: false,
    weekdays: [] as number[],
    default_assigned_role: '',
    checklist: [] as { label: string }[],
    drive_url: '',
  };
  const [form, setForm] = useState(initialForm);
  const [newChecklistItem, setNewChecklistItem] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const isRecurring = form.recurrence !== 'unica';

  const startEditItem = (it: any) => {
    setEditingItemId(it.id);
    setShowAdd(false);
    setForm({
      title: it.title || '',
      description: it.description || '',
      area: (it.area || 'administrativo') as TaskArea,
      priority: (it.priority || 'media') as TaskPriority,
      recurrence: (it.recurrence || 'unica') as TaskRecurrence,
      due_offset_days: it.due_offset_days ?? 7,
      business_days_only: !!it.business_days_only,
      weekdays: Array.isArray(it.weekdays) ? it.weekdays : [],
      default_assigned_role: it.default_assigned_role || '',
      checklist: Array.isArray(it.checklist) ? it.checklist : [],
      drive_url: it.drive_url || '',
    });
  };

  const cancelForm = () => {
    setForm(initialForm);
    setNewChecklistItem('');
    setShowAdd(false);
    setEditingItemId(null);
  };

  const isFormOpen = showAdd || !!editingItemId;

  const renderItemBadges = (it: any) => {
    const badges: { label: string; variant?: 'outline' | 'secondary' }[] = [
      { label: TASK_AREA_LABELS[it.area as TaskArea], variant: 'outline' },
      { label: TASK_PRIORITY_LABELS[it.priority as TaskPriority], variant: 'outline' },
    ];
    if (it.recurrence === 'unica') {
      badges.push({ label: 'Única', variant: 'outline' });
      badges.push({ label: `+${it.due_offset_days || 0}d`, variant: 'outline' });
    } else if (it.recurrence === 'semanal') {
      const days = formatWeekdays(it.weekdays);
      badges.push({ label: days ? `Semanal • ${days}` : 'Semanal (a cada 7d)', variant: 'outline' });
    } else if (it.recurrence === 'diaria') {
      badges.push({
        label: it.business_days_only ? 'Diária • dias úteis' : 'Diária',
        variant: 'outline',
      });
    } else if (it.recurrence === 'mensal' || it.recurrence === 'trimestral') {
      const dom = Array.isArray(it.weekdays) && it.weekdays.length > 0 ? it.weekdays[0] : null;
      const label = TASK_RECURRENCE_LABELS[it.recurrence as TaskRecurrence];
      badges.push({ label: dom ? `${label} • Dia ${dom}` : label, variant: 'outline' });
    } else {
      badges.push({ label: TASK_RECURRENCE_LABELS[it.recurrence as TaskRecurrence], variant: 'outline' });
    }
    if (it.default_assigned_role) {
      badges.push({ label: it.default_assigned_role, variant: 'secondary' });
    }
    return badges;
  };

  return (
    <Dialog open={!!templateId} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Itens do modelo</DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum item ainda.</p>
          )}
          {items.map((it) => (
            <Card key={it.id} className="p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-medium">{it.title}</p>
                  <div className="flex flex-wrap gap-1 mt-1 text-xs">
                    {renderItemBadges(it).map((b, idx) => (
                      <Badge key={idx} variant={b.variant}>
                        {b.label}
                      </Badge>
                    ))}
                  </div>
                  {it.description && (
                    <p className="text-xs text-muted-foreground mt-1">{it.description}</p>
                  )}
                  {it.checklist?.length > 0 && (
                    <ul className="text-xs text-muted-foreground mt-1 list-disc pl-4">
                      {it.checklist.map((c, i) => (
                        <li key={i}>{c.label}</li>
                      ))}
                    </ul>
                  )}
                  {it.drive_url && (
                    <a
                      href={it.drive_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1"
                    >
                      <FolderOpen className="h-3 w-3" />
                      Abrir Drive
                    </a>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Editar"
                    onClick={() => startEditItem(it)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Remover" onClick={() => m.remove.mutate(it.id)}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>

        {!isFormOpen && (
          <Button variant="outline" onClick={() => { setForm(initialForm); setShowAdd(true); }}>
            <Plus className="h-4 w-4 mr-1" /> Adicionar item
          </Button>
        )}

        {isFormOpen && (
          <div className="space-y-3 border rounded-lg p-3">
            <p className="text-sm font-medium">{editingItemId ? 'Editar item' : 'Novo item'}</p>
            <Input
              placeholder="Título da tarefa"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <Textarea
              placeholder="Descrição (opcional)"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={2}
            />
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              <div>
                <Label className="text-xs">Área</Label>
                <Select value={form.area} onValueChange={(v) => setForm({ ...form, area: v as TaskArea })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TASK_AREA_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Prioridade</Label>
                <Select
                  value={form.priority}
                  onValueChange={(v) => setForm({ ...form, priority: v as TaskPriority })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TASK_PRIORITY_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Recorrência</Label>
                <Select
                  value={form.recurrence}
                  onValueChange={(v) => setForm({ ...form, recurrence: v as TaskRecurrence })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TASK_RECURRENCE_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Campos específicos por tipo de recorrência */}
            {form.recurrence === 'unica' && (
              <div>
                <Label className="text-xs">Prazo (+ dias após aplicar o modelo)</Label>
                <Input
                  type="number"
                  value={form.due_offset_days}
                  onChange={(e) =>
                    setForm({ ...form, due_offset_days: parseInt(e.target.value) || 0 })
                  }
                />
              </div>
            )}

            {form.recurrence === 'diaria' && (
              <div className="flex items-center gap-2 rounded-md bg-muted/40 p-2">
                <Checkbox
                  id="tpl-business-days"
                  checked={form.business_days_only}
                  onCheckedChange={(v) => setForm({ ...form, business_days_only: !!v })}
                />
                <Label htmlFor="tpl-business-days" className="font-normal cursor-pointer text-sm">
                  Apenas dias úteis (segunda a sexta)
                </Label>
              </div>
            )}

            {form.recurrence === 'semanal' && (
              <div className="space-y-2 rounded-md bg-muted/40 p-3">
                <Label className="text-xs">Dias da semana</Label>
                <WeekdaysPicker
                  value={form.weekdays}
                  onChange={(v) => setForm({ ...form, weekdays: v })}
                />
                <p className="text-[11px] text-muted-foreground">
                  Escolha em quais dias a tarefa será gerada (ex.: 3 criativos = Seg, Qua, Sex). Se
                  nenhum for marcado, repete a cada 7 dias.
                </p>
              </div>
            )}

            {(form.recurrence === 'mensal' || form.recurrence === 'trimestral') && (
              <div className="space-y-2 rounded-md bg-muted/40 p-3">
                <Label className="text-xs">Dia do mês</Label>
                <Select
                  value={form.weekdays?.[0] != null ? String(form.weekdays[0]) : ''}
                  onValueChange={(v) =>
                    setForm({ ...form, weekdays: v ? [parseInt(v)] : [] })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o dia (1-31)" />
                  </SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        Dia {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  A tarefa será gerada {form.recurrence === 'trimestral' ? 'a cada 3 meses' : 'todo mês'}{' '}
                  neste dia. Se o mês não tiver esse dia (ex.: 31 em fevereiro), será usado o
                  último dia do mês. Se nenhum for escolhido, gera no mesmo dia da aplicação do
                  modelo.
                </p>
              </div>
            )}

            {isRecurring && (
              <p className="text-[11px] text-muted-foreground">
                A data final da série será definida no momento de aplicar este modelo a um cliente
                (vencimento do contrato ou data manual).
              </p>
            )}

            <div>
              <Label className="text-xs">Função padrão (livre)</Label>
              <Input
                value={form.default_assigned_role}
                onChange={(e) => setForm({ ...form, default_assigned_role: e.target.value })}
                placeholder="Ex: social_media"
              />
            </div>

            <div>
              <Label className="text-xs">Link do Drive (opcional)</Label>
              <Input
                type="url"
                value={form.drive_url}
                onChange={(e) => setForm({ ...form, drive_url: e.target.value })}
                placeholder="https://drive.google.com/..."
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Copiado para as tarefas geradas por este item, com um botão pra abrir a pasta.
              </p>
            </div>

            <div>
              <Label className="text-xs">Checklist</Label>
              <div className="space-y-2 mt-1">
                {form.checklist.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2 group">
                    <Input
                      className="flex-1 h-8 text-sm"
                      value={item.label}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          checklist: form.checklist.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          ),
                        })
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 opacity-60 group-hover:opacity-100"
                      onClick={() =>
                        setForm({
                          ...form,
                          checklist: form.checklist.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Input
                    placeholder="Adicionar item..."
                    value={newChecklistItem}
                    onChange={(e) => setNewChecklistItem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newChecklistItem.trim()) {
                        e.preventDefault();
                        setForm({
                          ...form,
                          checklist: [...form.checklist, { label: newChecklistItem.trim() }],
                        });
                        setNewChecklistItem('');
                      }
                    }}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    onClick={() => {
                      if (newChecklistItem.trim()) {
                        setForm({
                          ...form,
                          checklist: [...form.checklist, { label: newChecklistItem.trim() }],
                        });
                        setNewChecklistItem('');
                      }
                    }}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancelForm}>
                Cancelar
              </Button>
              <Button
                onClick={async () => {
                  if (!form.title.trim()) return;
                  const payload = {
                    title: form.title,
                    description: form.description || null,
                    area: form.area,
                    priority: form.priority,
                    recurrence: form.recurrence,
                    due_offset_days: form.recurrence === 'unica' ? form.due_offset_days : 0,
                    business_days_only:
                      form.recurrence === 'diaria' ? form.business_days_only : false,
                    weekdays:
                      (form.recurrence === 'semanal' ||
                        form.recurrence === 'mensal' ||
                        form.recurrence === 'trimestral') &&
                      form.weekdays.length > 0
                        ? form.weekdays
                        : null,
                    default_assigned_role: form.default_assigned_role || null,
                    checklist: form.checklist,
                    drive_url: form.drive_url.trim() || null,
                  };
                  if (editingItemId) {
                    await m.update.mutateAsync({ id: editingItemId, ...payload } as any);
                  } else {
                    await m.add.mutateAsync({ ...payload, order_index: items.length } as any);
                  }
                  cancelForm();
                }}
              >
                {editingItemId ? 'Salvar alterações' : 'Salvar item'}
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

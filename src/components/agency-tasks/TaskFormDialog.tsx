import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { WeekdaysPicker } from './WeekdaysPicker';
import { useAgencyStaff } from '@/hooks/useAgencyStaff';
import { supabase } from '@/integrations/supabase/client';
import { useCreateAgencyTask, useUpdateAgencyTask } from '@/hooks/useAgencyTasks';
import { useCreateAgencyTaskSeries, useUpdateSeriesScope } from '@/hooks/useAgencyTaskSeries';
import { Repeat } from 'lucide-react';
import {
  TASK_AREA_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_RECURRENCE_LABELS,
  TASK_STATUS_LABELS,
  TaskArea,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
  AgencyTask,
} from '@/types/agency-task';
import { isTaskDateValueAllowed, TASK_DATE_MAX, TASK_DATE_MIN } from '@/lib/taskDate';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  task?: AgencyTask | null;
  defaultAccountId?: string | null;
}

export function TaskFormDialog({ open, onOpenChange, task, defaultAccountId }: Props) {
  const { staff } = useAgencyStaff();
  const create = useCreateAgencyTask();
  const update = useUpdateAgencyTask();
  const createSeries = useCreateAgencyTaskSeries();
  const updateSeriesScope = useUpdateSeriesScope();
  const [accounts, setAccounts] = useState<{ id: string; name: string; end_date?: string | null }[]>([]);
  const [seriesScope, setSeriesScope] = useState<'single' | 'future' | 'all'>('single');

  const [form, setForm] = useState({
    title: '',
    description: '',
    area: 'administrativo' as TaskArea,
    priority: 'media' as TaskPriority,
    status: 'a_fazer' as TaskStatus,
    recurrence: 'unica' as TaskRecurrence,
    start_date: '',
    due_date: '',
    account_id: '' as string,
    assigned_to_staff_id: '' as string,
    client_responsible: false,
    observations: '',
    drive_url: '',
    business_days_only: false,
    end_source: 'manual' as 'manual' | 'contract',
    end_date_manual: '',
    weekdays: [] as number[],
  });

  useEffect(() => {
    // Lista a partir de agency_clients (liberado pra qualquer membro da agência),
    // não de accounts diretamente — accounts tem RLS por staff_client_permissions,
    // que é uma permissão formal separada do campo de "responsável" usado aqui,
    // e deixava clientes sumirem do seletor pra quem não tinha essa permissão.
    supabase
      .from('agency_clients')
      .select('account_id, name, end_date')
      .not('account_id', 'is', null)
      .order('name')
      .then(({ data }) => {
        const seen = new Set<string>();
        const merged = (data || [])
          .filter((c: any) => {
            if (!c.account_id || seen.has(c.account_id)) return false;
            seen.add(c.account_id);
            return true;
          })
          .map((c: any) => ({ id: c.account_id as string, name: c.name as string, end_date: c.end_date || null }));
        setAccounts(merged);
      });
  }, []);

  useEffect(() => {
    if (task) {
      setForm((f) => ({
        ...f,
        title: task.title,
        description: task.description || '',
        area: task.area,
        priority: task.priority,
        status: task.status,
        recurrence: task.recurrence,
        start_date: task.start_date || '',
        due_date: task.due_date || '',
        account_id: task.account_id || '',
        assigned_to_staff_id: task.assigned_to_staff_id || '',
        client_responsible: task.client_responsible || false,
        observations: task.observations || '',
        drive_url: task.drive_url || '',
      }));
    } else if (open) {
      setForm((f) => ({
        ...f,
        account_id: defaultAccountId || '',
        title: '',
        description: '',
        recurrence: 'unica',
        end_source: 'manual',
        end_date_manual: '',
        drive_url: '',
        business_days_only: false,
        weekdays: [],
      }));
    }
  }, [task, open, defaultAccountId]);

  useEffect(() => {
    if (open) setSeriesScope('single');
  }, [open, task?.id]);


  const isRecurring = form.recurrence !== 'unica';
  const isCreatingNewSeries = !task && isRecurring;
  const selectedAccount = accounts.find((a) => a.id === form.account_id);
  const contractEndDate = selectedAccount?.end_date;

  const computedEndDate =
    form.end_source === 'contract' ? contractEndDate || '' : form.end_date_manual;

  const handleSubmit = async () => {
    if (!form.title.trim()) return;
    if (!form.account_id) {
      return alert('Selecione o cliente da tarefa.');
    }
    if ([form.start_date, form.due_date, form.end_date_manual].some((value) => !isTaskDateValueAllowed(value))) {
      toast.error('Informe uma data válida entre 2000 e 2100.');
      return;
    }


    if (isCreatingNewSeries) {
      // Criar SÉRIE em vez de tarefa única
      if (!form.start_date) {
        return alert('Defina a data de início para a série recorrente.');
      }
      if (!computedEndDate) {
        return alert(
          form.end_source === 'contract'
            ? 'O cliente selecionado não possui data de fim de contrato. Escolha "Data manual".'
            : 'Defina a data final da série.'
        );
      }
      await createSeries.mutateAsync({
        title: form.title,
        description: form.description || null,
        account_id: form.account_id || null,
        assigned_to_staff_id: form.assigned_to_staff_id || null,
        area: form.area,
        priority: form.priority,
        recurrence_type: form.recurrence as any,
        business_days_only: form.business_days_only,
        weekdays:
          form.recurrence === 'semanal' && form.weekdays.length > 0 ? form.weekdays : null,
        start_date: form.start_date,
        end_date: computedEndDate,
        end_source: form.end_source,
        observations: form.observations || null,
        drive_url: form.drive_url.trim() || null,
      });
      onOpenChange(false);
      return;
    }

    const payload = {
      title: form.title,
      description: form.description || null,
      area: form.area,
      priority: form.priority,
      status: form.status,
      recurrence: form.recurrence,
      start_date: form.start_date || null,
      due_date: form.due_date || null,
      account_id: form.account_id || null,
      assigned_to_staff_id: form.client_responsible ? null : form.assigned_to_staff_id || null,
      client_responsible: form.client_responsible,
      observations: form.observations || null,
      drive_url: form.drive_url.trim() || null,
    };
    if (task) {
      await update.mutateAsync({ id: task.id, ...(payload as any) });

      // Propagar para a série quando solicitado
      if (task.series_id && seriesScope !== 'single') {
        await updateSeriesScope.mutateAsync({
          seriesId: task.series_id,
          scope: seriesScope,
          fromOccurrenceDate:
            seriesScope === 'future'
              ? (task.occurrence_date || task.due_date || form.due_date || undefined)
              : undefined,
          updates: {
            title: form.title,
            description: form.description || null,
            assigned_to_staff_id: form.assigned_to_staff_id || null,
            area: form.area,
            priority: form.priority,
            observations: form.observations || null,
            drive_url: form.drive_url.trim() || null,
          },
        });
      }
    } else {
      // Fire-and-forget: fecha o diálogo imediatamente, o hook faz update otimista
      create.mutate(payload as any);
      onOpenChange(false);
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{task ? 'Editar Tarefa' : 'Nova Tarefa'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {task?.series_id && (
            <div className="rounded-lg border border-violet-500/30 bg-violet-500/5 p-3 space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-violet-700 dark:text-violet-300">
                <Repeat className="h-4 w-4" />
                Esta tarefa faz parte de uma série recorrente
              </div>
              <p className="text-xs text-muted-foreground">
                Escolha onde aplicar as alterações de título, descrição, área, prioridade,
                responsável e observações. Tarefas já concluídas nunca são alteradas.
              </p>
              <RadioGroup
                value={seriesScope}
                onValueChange={(v) => setSeriesScope(v as any)}
                className="space-y-1"
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="single" id="scope-single" />
                  <Label htmlFor="scope-single" className="font-normal cursor-pointer">
                    Apenas esta ocorrência
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="future" id="scope-future" />
                  <Label htmlFor="scope-future" className="font-normal cursor-pointer">
                    Esta e as futuras (recomendado para troca de responsável)
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem value="all" id="scope-all" />
                  <Label htmlFor="scope-all" className="font-normal cursor-pointer">
                    Toda a série (passadas e futuras, exceto concluídas)
                  </Label>
                </div>
              </RadioGroup>
            </div>
          )}

          <div>
            <Label>Título *</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ex: Otimizar campanhas"
            />
          </div>
          <div>
            <Label>Descrição</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={3}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Cliente *</Label>
              <Select
                value={form.account_id || undefined}
                onValueChange={(v) => setForm({ ...form, account_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecionar cliente..." />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Responsável</Label>
              <Select
                value={form.client_responsible ? '__cliente' : form.assigned_to_staff_id || 'none'}
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    client_responsible: v === '__cliente',
                    assigned_to_staff_id: v === 'none' || v === '__cliente' ? '' : v,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— Não atribuído —</SelectItem>
                  <SelectItem value="__cliente">Cliente</SelectItem>
                  {staff
                    .filter((s) => s.is_active)
                    .map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <Label>Área</Label>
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
              <Label>Prioridade</Label>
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
            {!isCreatingNewSeries && (
              <div>
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) => setForm({ ...form, status: v as TaskStatus })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TASK_STATUS_LABELS).map(([k, l]) => (
                      <SelectItem key={k} value={k}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>Recorrência</Label>
              <Select
                value={form.recurrence}
                onValueChange={(v) => setForm({ ...form, recurrence: v as TaskRecurrence })}
                disabled={!!task}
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isCreatingNewSeries ? 'Início da série *' : 'Data de início'}</Label>
              <Input
                type="date"
                min={TASK_DATE_MIN}
                max={TASK_DATE_MAX}
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </div>
            {!isCreatingNewSeries && (
              <div>
                <Label>Prazo</Label>
                <Input
                  type="date"
                  min={TASK_DATE_MIN}
                  max={TASK_DATE_MAX}
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </div>
            )}
          </div>

          {isCreatingNewSeries && (
            <div className="rounded-lg border p-4 bg-muted/30 space-y-3">
              <h4 className="font-medium text-sm">Configuração da série recorrente</h4>

              <div>
                <Label className="mb-2 block">Data final da série</Label>
                <RadioGroup
                  value={form.end_source}
                  onValueChange={(v) => setForm({ ...form, end_source: v as any })}
                  className="space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="contract" id="end-contract" />
                    <Label htmlFor="end-contract" className="font-normal cursor-pointer">
                      Vencimento do contrato do cliente
                      {contractEndDate ? (
                        <span className="text-muted-foreground ml-1">({contractEndDate})</span>
                      ) : (
                        <span className="text-destructive ml-1">(cliente sem data de contrato)</span>
                      )}
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="manual" id="end-manual" />
                    <Label htmlFor="end-manual" className="font-normal cursor-pointer">
                      Data manual
                    </Label>
                  </div>
                </RadioGroup>
                {form.end_source === 'manual' && (
                  <Input
                    type="date"
                    className="mt-2"
                    min={TASK_DATE_MIN}
                    max={TASK_DATE_MAX}
                    value={form.end_date_manual}
                    onChange={(e) => setForm({ ...form, end_date_manual: e.target.value })}
                  />
                )}
              </div>

              {form.recurrence === 'diaria' && (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="business-days"
                    checked={form.business_days_only}
                    onCheckedChange={(v) => setForm({ ...form, business_days_only: !!v })}
                  />
                  <Label htmlFor="business-days" className="font-normal cursor-pointer">
                    Repetir apenas em dias úteis (segunda a sexta)
                  </Label>
                </div>
              )}

              {form.recurrence === 'semanal' && (
                <div className="space-y-2">
                  <Label className="text-sm">Dias da semana</Label>
                  <WeekdaysPicker
                    value={form.weekdays}
                    onChange={(v) => setForm({ ...form, weekdays: v })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Escolha em quais dias a tarefa será criada (ex.: 3 criativos por semana = Seg, Qua, Sex).
                    Deixe em branco para repetir a cada 7 dias a partir da data de início.
                  </p>
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                Serão geradas automaticamente até 180 dias de ocorrências por vez. O sistema continua
                gerando o próximo lote diariamente até a data final.
              </p>
            </div>
          )}

          <div>
            <Label>Observações</Label>
            <Textarea
              value={form.observations}
              onChange={(e) => setForm({ ...form, observations: e.target.value })}
              rows={2}
            />
          </div>

          <div>
            <Label>Link do Drive (opcional)</Label>
            <Input
              type="url"
              value={form.drive_url}
              onChange={(e) => setForm({ ...form, drive_url: e.target.value })}
              placeholder="https://drive.google.com/..."
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={create.isPending || update.isPending || createSeries.isPending || updateSeriesScope.isPending}
          >
            {task ? 'Salvar' : isCreatingNewSeries ? 'Criar série' : 'Criar tarefa'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Search, Filter } from 'lucide-react';
import { useAgencyTasks, TaskFilters } from '@/hooks/useAgencyTasks';
import { useAgencyStaff } from '@/hooks/useAgencyStaff';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { useIsAgencyMember } from '@/hooks/useAgencyTaskNotifications';
import { useAgencyTaskTemplates, useApplyTemplate } from '@/hooks/useAgencyTaskTemplates';
import {
  TASK_AREA_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from '@/types/agency-task';
import { TaskFormDialog } from '@/components/agency-tasks/TaskFormDialog';
import { TaskDetailDrawer } from '@/components/agency-tasks/TaskDetailDrawer';
import { TaskKanban } from '@/components/agency-tasks/TaskKanban';
import { TaskList } from '@/components/agency-tasks/TaskList';
import { TaskDashboard } from '@/components/agency-tasks/TaskDashboard';
import { TaskCalendar } from '@/components/agency-tasks/TaskCalendar';
import { OrphanSeriesPanel } from '@/components/agency-tasks/OrphanSeriesPanel';
import { useContentDeliveryBacklog } from '@/hooks/useContentDeliveryBacklog';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Check, ChevronsUpDown, UserPlus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useQueryClient, useMutation } from '@tanstack/react-query';

export default function AdminTarefas() {
  const navigate = useNavigate();
  const { data: membership, isLoading, isError, refetch: refetchMembership } = useIsAgencyMember();
  const { staff } = useAgencyStaff();
  const { canCreateTasks } = useAccessProfile();
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([]);
  const [currentStaff, setCurrentStaff] = useState<{ id: string; role: string } | null>(null);
  const isCollaborator = !!currentStaff && !['owner', 'admin'].includes(currentStaff.role);
  const [filters, setFilters] = useState<TaskFilters>({ status: 'abertos', area: 'all', priority: 'all', assigneeStaffId: 'all', accountId: 'all' });
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showApplyTemplate, setShowApplyTemplate] = useState(false);
  const [cardapioTipo, setCardapioTipo] = useState<'all' | 'diaria' | 'semanal' | 'relatorio' | 'onboarding'>('all');

  const queryFilters = useMemo<TaskFilters>(() => {
    const base: TaskFilters = { ...filters, search };
    if (period !== 'all') {
      const today = new Date();
      const startISO = today.toISOString().slice(0, 10);
      const end = new Date(today);
      if (period === 'today') {
        // mesmo dia
      } else if (period === 'week') {
        end.setDate(end.getDate() + 7);
      } else if (period === 'month') {
        end.setMonth(end.getMonth() + 1);
      }
      base.startDate = startISO;
      base.endDate = end.toISOString().slice(0, 10);
    }
    return base;
  }, [filters, search, period]);
  const { data: tasksRaw = [], isLoading: tasksLoading } = useAgencyTasks(queryFilters);
  // "Tipo" dentro de Cardápio Digital é um recorte local (as 3 séries recorrentes têm
  // título fixo; o resto da área é onboarding) — não precisa de filtro no servidor.
  const tasks = useMemo(() => {
    if (filters.area !== 'cardapio_digital' || cardapioTipo === 'all') return tasksRaw;
    const TITLES: Record<string, string> = {
      diaria: 'Cardápio – Verificação Diária de Marketplace',
      semanal: 'Cardápio – Otimização Semanal',
      relatorio: 'Cardápio – Relatório Mensal de Marketplace',
    };
    if (cardapioTipo === 'onboarding') {
      const recurrentTitles = new Set(Object.values(TITLES));
      return tasksRaw.filter((t) => !recurrentTitles.has(t.title.split(' — ')[0]));
    }
    return tasksRaw.filter((t) => t.title.split(' — ')[0] === TITLES[cardapioTipo]);
  }, [tasksRaw, filters.area, cardapioTipo]);

  useEffect(() => {
    (async () => {
      // Identificar staff logado e seu papel
      const { data: u } = await supabase.auth.getUser();
      let staffRow: { id: string; role: string } | null = null;
      if (u.user) {
        const { data: s } = await supabase
          .from('agency_staff')
          .select('id, role')
          .eq('user_id', u.user.id)
          .eq('is_active', true)
          .maybeSingle();
        if (s) staffRow = s as any;
      }
      setCurrentStaff(staffRow);

      // Colaborador: força o filtro de responsável para o próprio staff
      if (staffRow && !['owner', 'admin'].includes(staffRow.role)) {
        setFilters((prev) => ({ ...prev, assigneeStaffId: staffRow!.id }));
      }

      const isCollaboratorRole = !!staffRow && !['owner', 'admin'].includes(staffRow.role);

      let q = supabase
        .from('agency_clients')
        .select('name, account_id, sm_responsible_id, vm_responsible_id, tp_responsible_id')
        .not('account_id', 'is', null)
        .eq('status', 'ativo')
        .order('name');

      // Colaborador (não owner/admin) → só clientes onde é responsável
      if (isCollaboratorRole) {
        q = q.or(
          `sm_responsible_id.eq.${staffRow!.id},vm_responsible_id.eq.${staffRow!.id},tp_responsible_id.eq.${staffRow!.id}`
        );
      }

      const { data } = await q;

      const seen = new Set<string>();
      const unique = (data || [])
        .filter((c: any) => {
          if (!c.account_id || seen.has(c.account_id)) return false;
          seen.add(c.account_id);
          return true;
        })
        .map((c: any) => ({ id: c.account_id as string, name: c.name as string }));

      // Colaborador também precisa ver clientes ativos onde tem tarefa atribuída,
      // mesmo sem ser o responsável formal (SM/VM/Tráfego Pago) — sem isso o
      // cliente some da lista mesmo tendo tarefas dele pra fazer.
      if (isCollaboratorRole) {
        const { data: assignedTasks } = await supabase
          .from('agency_tasks')
          .select('account_id')
          .eq('assigned_to_staff_id', staffRow!.id)
          .not('account_id', 'is', null);

        const extraAccountIds = Array.from(
          new Set(
            (assignedTasks || [])
              .map((t: any) => t.account_id as string)
              .filter((id) => !seen.has(id))
          )
        );

        if (extraAccountIds.length > 0) {
          const { data: extraClients } = await supabase
            .from('agency_clients')
            .select('name, account_id')
            .eq('status', 'ativo')
            .in('account_id', extraAccountIds);

          for (const c of (extraClients || []) as any[]) {
            if (!c.account_id || seen.has(c.account_id)) continue;
            seen.add(c.account_id);
            unique.push({ id: c.account_id, name: c.name });
          }
          unique.sort((a, b) => a.name.localeCompare(b.name));
        }
      }

      setAccounts(unique);
    })();
  }, []);

  useEffect(() => {
    if (!isLoading && membership && !membership.isMember) {
      toast.error('Acesso restrito à equipe da agência');
      navigate('/admin');
    }
  }, [membership, isLoading, navigate]);

  if (isError) {
    return (
      <AdminLayout>
        <div className="container mx-auto p-6 space-y-3">
          <p className="text-sm text-muted-foreground">
            Não foi possível verificar seu acesso agora. A conexão pode ter demorado demais.
          </p>
          <Button onClick={() => refetchMembership()}>Tentar novamente</Button>
        </div>
      </AdminLayout>
    );
  }

  if (isLoading || !membership?.isMember) {
    return (
      <AdminLayout>
        <div className="container mx-auto p-6">Carregando...</div>
      </AdminLayout>
    );
  }

  const openTask = (id: string) => {
    setSelectedTaskId(id);
    setDrawerOpen(true);
  };

  return (
    <AdminLayout>
      <div className="container mx-auto p-4 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Gestão de Tarefas</h1>
            <p className="text-sm text-muted-foreground">
              Acompanhe as entregas da equipe da agência por cliente, responsável e prazo.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate('/admin/tarefas/modelos')}>
              Modelos
            </Button>
            {canCreateTasks && (
              <Button variant="outline" onClick={() => setShowApplyTemplate(true)}>
                Aplicar modelo
              </Button>
            )}
            {canCreateTasks && (
              <Button onClick={() => setShowCreate(true)}>
                <Plus className="h-4 w-4 mr-1" /> Nova tarefa
              </Button>
            )}
          </div>
        </div>

        {!isCollaborator && <OrphanSeriesPanel accounts={accounts} />}
        {currentStaff && <ContentDeliveryBanner staffId={currentStaff.id} />}


        {/* Filtros */}
        <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg border bg-card">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-4 w-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Buscar tarefa..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select value={period} onValueChange={(v) => setPeriod(v as any)}>
            <SelectTrigger className="w-[130px]">
              <SelectValue placeholder="Período" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todo período</SelectItem>
              <SelectItem value="today">Hoje</SelectItem>
              <SelectItem value="week">Esta semana</SelectItem>
              <SelectItem value="month">Este mês</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={filters.status as string}
            onValueChange={(v) => setFilters({ ...filters, status: v as any })}
          >
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="abertos">Em aberto</SelectItem>
              <SelectItem value="all">Todos status</SelectItem>
              {Object.entries(TASK_STATUS_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant={filters.showArchived ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilters({ ...filters, showArchived: !filters.showArchived })}
          >
            Arquivadas
          </Button>
          <Select
            value={filters.area as string}
            onValueChange={(v) => setFilters({ ...filters, area: v })}
          >
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Área" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas áreas</SelectItem>
              {Object.entries(TASK_AREA_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {filters.area === 'cardapio_digital' && (
            <Select value={cardapioTipo} onValueChange={(v) => setCardapioTipo(v as any)}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="diaria">Diária</SelectItem>
                <SelectItem value="semanal">Semanal</SelectItem>
                <SelectItem value="relatorio">Relatório</SelectItem>
                <SelectItem value="onboarding">Onboarding</SelectItem>
              </SelectContent>
            </Select>
          )}
          <Select
            value={filters.priority as string}
            onValueChange={(v) => setFilters({ ...filters, priority: v })}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Prioridade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {Object.entries(TASK_PRIORITY_LABELS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!isCollaborator && (
            <Select
              value={filters.assigneeStaffId as string}
              onValueChange={(v) => setFilters({ ...filters, assigneeStaffId: v as any })}
            >
              <SelectTrigger className="w-[170px]">
                <SelectValue placeholder="Responsável" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="me">Apenas minhas</SelectItem>
                <SelectItem value="unassigned">Sem responsável</SelectItem>
                {staff.filter((s) => s.is_active).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select
            value={filters.accountId as string}
            onValueChange={(v) => setFilters({ ...filters, accountId: v })}
          >
            <SelectTrigger className="w-[170px]">
              <SelectValue placeholder="Cliente" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos clientes</SelectItem>
              <SelectItem value="unassigned">Sem cliente</SelectItem>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

        </div>

        <Tabs defaultValue="kanban" className="space-y-4">
          <TabsList>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="kanban">Kanban</TabsTrigger>
            <TabsTrigger value="list">Lista</TabsTrigger>
            <TabsTrigger value="calendar">Calendário</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            <TaskDashboard tasks={tasks} />
          </TabsContent>
          <TabsContent value="kanban">
            {tasksLoading ? <p>Carregando...</p> : <TaskKanban tasks={tasks} onSelect={openTask} />}
          </TabsContent>
          <TabsContent value="list">
            {tasksLoading ? <p>Carregando...</p> : <TaskList tasks={tasks} onSelect={openTask} />}
          </TabsContent>
          <TabsContent value="calendar">
            {tasksLoading ? <p>Carregando...</p> : <TaskCalendar tasks={tasks} onSelect={openTask} />}
          </TabsContent>
        </Tabs>

        <TaskFormDialog open={showCreate} onOpenChange={setShowCreate} />
        <TaskDetailDrawer
          taskId={selectedTaskId}
          open={drawerOpen}
          onOpenChange={(v) => {
            setDrawerOpen(v);
            if (!v) setSelectedTaskId(null);
          }}
        />
        <ApplyTemplateDialog
          open={showApplyTemplate}
          onOpenChange={setShowApplyTemplate}
          accounts={accounts}
        />
      </div>
    </AdminLayout>
  );
}

function ApplyTemplateDialog({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  accounts: { id: string; name: string }[];
}) {
  const { data: templates = [] } = useAgencyTaskTemplates({ activeOnly: true });
  const apply = useApplyTemplate();
  const { staff } = useAgencyStaff();
  const queryClient = useQueryClient();
  const [templateId, setTemplateId] = useState<string>('');
  const [accountIds, setAccountIds] = useState<string[]>([]);
  const [staffId, setStaffId] = useState<string>('');
  const [isBatchApplying, setIsBatchApplying] = useState(false);
  const [clientOpen, setClientOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [localAccounts, setLocalAccounts] = useState<{ id: string; name: string }[]>([]);
  const defaultEnd = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 12);
    return d.toISOString().slice(0, 10);
  })();
  const [seriesEndDate, setSeriesEndDate] = useState<string>(defaultEnd);
  const todayISO = new Date().toISOString().slice(0, 10);
  const hasInvalidSeriesEnd = !!seriesEndDate && seriesEndDate < todayISO;

  const allAccounts = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    [...accounts, ...localAccounts].forEach((a) => map.set(a.id, a));
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [accounts, localAccounts]);

  const selectedLabel =
    accountIds.length === 0
      ? '— Sem cliente —'
      : accountIds.length === 1
      ? allAccounts.find((a) => a.id === accountIds[0])?.name ?? '1 cliente selecionado'
      : `${accountIds.length} clientes selecionados`;

  const searchTrimmed = clientSearch.trim();
  const exactMatch = allAccounts.some(
    (a) => a.name.toLowerCase() === searchTrimmed.toLowerCase()
  );

  const createQuick = useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await (supabase.rpc as any)('create_account_quick', {
        p_name: name,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (newId, name) => {
      const created = { id: newId, name: name.trim() };
      setLocalAccounts((prev) =>
        prev.some((a) => a.id === newId) ? prev : [...prev, created]
      );
      setAccountIds((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
      setClientSearch('');
      toast.success('Cliente criado');
      queryClient.invalidateQueries({ queryKey: ['agency-clients'] });
    },
    onError: (e: any) => toast.error(e?.message || 'Erro ao criar cliente'),
  });


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Aplicar modelo de processo</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label>Modelo</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um modelo..." />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Clientes (opcional — selecione um ou vários)</Label>
            <Popover open={clientOpen} onOpenChange={setClientOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  role="combobox"
                  aria-expanded={clientOpen}
                  className="w-full justify-between font-normal"
                >
                  <span className={cn(accountIds.length === 0 && 'text-muted-foreground')}>
                    {selectedLabel}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command shouldFilter>
                  <CommandInput
                    placeholder="Buscar ou digitar novo cliente..."
                    value={clientSearch}
                    onValueChange={setClientSearch}
                  />
                  <div className="flex items-center justify-between px-3 py-1.5 border-b text-xs">
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      onClick={() => setAccountIds(allAccounts.map((a) => a.id))}
                    >
                      Marcar todos
                    </button>
                    <button
                      type="button"
                      className="text-muted-foreground hover:underline"
                      onClick={() => setAccountIds([])}
                    >
                      Limpar seleção
                    </button>
                  </div>
                  <CommandList>
                    <CommandEmpty>
                      {searchTrimmed.length >= 2 ? (
                        <button
                          type="button"
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-accent"
                          disabled={createQuick.isPending}
                          onClick={() => createQuick.mutate(searchTrimmed)}
                        >
                          <UserPlus className="h-4 w-4" />
                          Criar cliente "{searchTrimmed}"
                        </button>
                      ) : (
                        <div className="px-3 py-2 text-sm text-muted-foreground">
                          Digite pelo menos 2 letras
                        </div>
                      )}
                    </CommandEmpty>
                    <CommandGroup>
                      <CommandItem
                        value="__none__"
                        onSelect={() => setAccountIds([])}
                      >
                        <Check
                          className={cn(
                            'mr-2 h-4 w-4',
                            accountIds.length === 0 ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        — Sem cliente —
                      </CommandItem>
                      {allAccounts.map((a) => (
                        <CommandItem
                          key={a.id}
                          value={a.name}
                          onSelect={() => {
                            setAccountIds((prev) =>
                              prev.includes(a.id)
                                ? prev.filter((id) => id !== a.id)
                                : [...prev, a.id]
                            );
                          }}
                        >
                          <Check
                            className={cn(
                              'mr-2 h-4 w-4',
                              accountIds.includes(a.id) ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          {a.name}
                        </CommandItem>
                      ))}
                      {searchTrimmed.length >= 2 && !exactMatch && (
                        <CommandItem
                          value={`__create_${searchTrimmed}`}
                          onSelect={() => createQuick.mutate(searchTrimmed)}
                          disabled={createQuick.isPending}
                          className="text-primary"
                        >
                          <UserPlus className="mr-2 h-4 w-4" />
                          Criar cliente "{searchTrimmed}"
                        </CommandItem>
                      )}
                    </CommandGroup>
                  </CommandList>
                </Command>
                <div className="border-t p-2">
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    onClick={() => setClientOpen(false)}
                  >
                    Concluído
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div>
            <Label>Responsável padrão (opcional)</Label>
            <Select value={staffId || 'none'} onValueChange={(v) => setStaffId(v === 'none' ? '' : v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— Não atribuir —</SelectItem>
                {staff.filter((s) => s.is_active).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Recorrência até</Label>
            <Input
              type="date"
              value={seriesEndDate}
              min={todayISO}
              onChange={(e) => setSeriesEndDate(e.target.value)}
            />
            {hasInvalidSeriesEnd && (
              <p className="text-xs text-destructive mt-1">
                A data final não pode ser anterior a hoje.
              </p>
            )}
            <p className="text-[11px] text-muted-foreground mt-1">
              Data final para tarefas recorrentes (semanal, mensal, etc). Use o vencimento do contrato do cliente.
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!templateId || apply.isPending || isBatchApplying || hasInvalidSeriesEnd}
            onClick={async () => {
              const targets = accountIds.length > 0 ? accountIds : [null];
              setIsBatchApplying(true);
              let successCount = 0;
              const failedNames: string[] = [];
              for (const id of targets) {
                try {
                  await apply.mutateAsync({
                    templateId,
                    accountId: id,
                    defaultAssignedStaffId: staffId || null,
                    seriesEndDate: seriesEndDate || null,
                    seriesEndSource: 'manual',
                  });
                  successCount++;
                } catch {
                  failedNames.push(allAccounts.find((a) => a.id === id)?.name || 'Sem cliente');
                }
              }
              setIsBatchApplying(false);

              if (targets.length === 1) {
                if (successCount === 1) toast.success('Modelo aplicado');
              } else {
                toast.success(`Modelo aplicado para ${successCount} de ${targets.length} clientes`);
              }
              if (failedNames.length > 0) {
                toast.error(`Falhou para: ${failedNames.join(', ')}`);
              }

              onOpenChange(false);
              setTemplateId('');
              setAccountIds([]);
              setStaffId('');
              setSeriesEndDate(defaultEnd);
            }}
          >
            {isBatchApplying
              ? 'Aplicando...'
              : accountIds.length > 1
              ? `Aplicar para ${accountIds.length} clientes`
              : 'Aplicar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ContentDeliveryBanner({ staffId }: { staffId: string }) {
  const { data: rows = [] } = useContentDeliveryBacklog();
  const tipoLabel = (t: string) => (t === 'videos' ? 'vídeo(s)' : 'criativo(s)');
  const mine = rows
    .filter((r) => r.responsibleStaffId === staffId)
    .map((r) => ({
      ...r,
      semZeroSemana: r.metaSemanal > 0 && r.entregueSemanaAtual === 0,
      semZeroMes: r.metaMensal > 0 && r.entregueMesAtual === 0,
    }))
    .filter((r) => r.atrasoAcumulado > 0 || r.semZeroSemana || r.semZeroMes);
  if (mine.length === 0) return null;
  return (
    <div className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm space-y-1">
      <div className="flex items-center gap-2 font-medium text-red-700 dark:text-red-300">
        <AlertTriangle className="h-4 w-4" /> Clientes com conteúdo pendente
      </div>
      {mine.map((r) => (
        <div key={`${r.accountId}-${r.tipo}`}>
          <span className="font-medium">{r.clientName}</span> ({tipoLabel(r.tipo)}):{' '}
          {[
            r.atrasoAcumulado > 0 ? `${r.atrasoAcumulado} atrasado(s)` : null,
            r.semZeroSemana ? 'nenhum nesta semana' : null,
            r.semZeroMes ? 'nenhum neste mês' : null,
          ].filter(Boolean).join(' · ')}
        </div>
      ))}
    </div>
  );
}

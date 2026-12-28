import { useState, useMemo } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectValue,
  SelectItem,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChevronLeft, ChevronRight, ChevronDown, Video, CalendarRange, CalendarDays, Plus, Film, Scissors } from 'lucide-react';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { useAllAccountsVideoShoots, VideoShootWithAccount } from '@/hooks/useAllAccountsVideoShoots';
import { useAllAccountsVideoEdits, VideoEditWithAccount } from '@/hooks/useAllAccountsVideoEdits';
import { useVideoEditPlans } from '@/hooks/useVideoEditPlans';
import { VideoShootFormDialog } from '@/components/video-shoot/VideoShootFormDialog';
import { VideoEditFormDialog } from '@/components/video-shoot/VideoEditFormDialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const WEEKDAYS_MONTH = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_WEEK = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

type ViewMode = 'week' | 'month';
type TabMode = 'capturas' | 'edicoes';

function getMondayOf(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1 - day);
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function fmtDateBR(date: Date): string {
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function totalVideos(schedule: VideoShootWithAccount): number {
  return schedule.items.reduce((sum, i) => sum + (Number(i.quantidade) || 0), 0);
}

function byHorario(a: VideoShootWithAccount, b: VideoShootWithAccount): number {
  return (a.horario_inicio || '99:99').localeCompare(b.horario_inicio || '99:99');
}

function fmtHorarioRange(schedule: VideoShootWithAccount): string | null {
  const inicio = schedule.horario_inicio ? schedule.horario_inicio.slice(0, 5) : null;
  const fim = schedule.horario_fim ? schedule.horario_fim.slice(0, 5) : null;
  if (inicio && fim) return `${inicio}–${fim}`;
  return inicio || fim || null;
}

const AdminAgendamentosVideoMaker = () => {
  const today = new Date();

  const [activeTab, setActiveTab] = useState<TabMode>('capturas');
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [showZeroMonthClients, setShowZeroMonthClients] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState('all');
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOf(today));

  const [shootDialogOpen, setShootDialogOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<VideoShootWithAccount | null>(null);

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingLog, setEditingLog] = useState<VideoEditWithAccount | null>(null);

  const [creatingDate, setCreatingDate] = useState<string | null>(null);
  const [creatingAccountId, setCreatingAccountId] = useState<string | undefined>(undefined);

  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const fetchFilters = useMemo(() => {
    if (viewMode === 'week') {
      return {
        year: weekStart.getFullYear(),
        month: weekStart.getMonth(),
        accountId: selectedAccountId,
        startDate: toIsoDate(weekStart),
        endDate: toIsoDate(weekEnd),
      };
    }
    return { year, month, accountId: selectedAccountId };
  }, [viewMode, weekStart, weekEnd, year, month, selectedAccountId]);

  const { schedules, accounts, loading: loadingShoots, refresh: refreshShoots } = useAllAccountsVideoShoots(fetchFilters);
  const { logs, loading: loadingEdits, refresh: refreshEdits } = useAllAccountsVideoEdits(fetchFilters);
  const { plans, setPlan } = useVideoEditPlans(toIsoDate(weekStart));

  // Total de edições do mês corrente (independe do modo semana/mês da tela) — usado no badge "Mês" de cada cliente
  const { logs: monthEditLogs } = useAllAccountsVideoEdits({
    year: weekStart.getFullYear(),
    month: weekStart.getMonth(),
    accountId: selectedAccountId,
  });

  const monthEditedByAccount = useMemo(() => {
    const map = new Map<string, number>();
    for (const log of monthEditLogs) {
      if (log.retrabalho) continue;
      map.set(log.account.id, (map.get(log.account.id) || 0) + (log.quantidade || 0));
    }
    return map;
  }, [monthEditLogs]);

  const currentMonthLabel = weekStart.toLocaleDateString('pt-BR', { month: 'long' });

  const loading = activeTab === 'capturas' ? loadingShoots : loadingEdits;

  // ===== Month view data =====
  const calendarDaysShoots = useMemo(() => {
    if (viewMode !== 'month' || activeTab !== 'capturas') return [];
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDayOfWeek = firstDay.getDay();
    const days: { date: Date | null; items: VideoShootWithAccount[] }[] = [];
    for (let i = 0; i < startDayOfWeek; i++) days.push({ date: null, items: [] });
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const date = new Date(year, month, d);
      const dateStr = toIsoDate(date);
      days.push({ date, items: schedules.filter((s) => s.data === dateStr).sort(byHorario) });
    }
    return days;
  }, [year, month, schedules, viewMode, activeTab]);

  const calendarDaysEdits = useMemo(() => {
    if (viewMode !== 'month' || activeTab !== 'edicoes') return [];
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDayOfWeek = firstDay.getDay();
    const days: { date: Date | null; items: VideoEditWithAccount[] }[] = [];
    for (let i = 0; i < startDayOfWeek; i++) days.push({ date: null, items: [] });
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const date = new Date(year, month, d);
      const dateStr = toIsoDate(date);
      days.push({ date, items: logs.filter((s) => s.data === dateStr) });
    }
    return days;
  }, [year, month, logs, viewMode, activeTab]);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const monthMatrixShoots = useMemo(() => {
    if (viewMode !== 'month' || activeTab !== 'capturas') return [];
    const accountList =
      selectedAccountId === 'all' ? accounts : accounts.filter((a) => a.id === selectedAccountId);

    const rows = accountList.map((account) => {
      const items = schedules.filter((s) => s.account.id === account.id);
      const total = items.length;
      const totalVids = items.reduce((s, sc) => s + totalVideos(sc), 0);
      return { account, total, totalVids };
    });

    rows.sort((a, b) => {
      if ((a.total > 0) !== (b.total > 0)) return a.total > 0 ? -1 : 1;
      if (a.total !== b.total) return b.total - a.total;
      return a.account.name.localeCompare(b.account.name, 'pt-BR');
    });

    return rows;
  }, [accounts, schedules, viewMode, selectedAccountId, activeTab]);

  const monthActiveClients = useMemo(() => monthMatrixShoots.filter((r) => r.total > 0), [monthMatrixShoots]);
  const monthZeroClients = useMemo(() => monthMatrixShoots.filter((r) => r.total === 0), [monthMatrixShoots]);
  const monthTotals = useMemo(
    () => ({
      total: monthMatrixShoots.reduce((s, r) => s + r.total, 0),
      totalVids: monthMatrixShoots.reduce((s, r) => s + r.totalVids, 0),
    }),
    [monthMatrixShoots]
  );

  const weekMatrixShoots = useMemo(() => {
    if (viewMode !== 'week' || activeTab !== 'capturas') return [];
    const accountList =
      selectedAccountId === 'all' ? accounts : accounts.filter((a) => a.id === selectedAccountId);

    const rows = accountList.map((account) => {
      const cells = weekDays.map((d) => {
        const dateStr = toIsoDate(d);
        return schedules.filter((s) => s.account.id === account.id && s.data === dateStr).sort(byHorario);
      });
      const total = cells.reduce((sum, c) => sum + c.length, 0);
      const totalVids = cells.reduce((sum, c) => sum + c.reduce((s, sc) => s + totalVideos(sc), 0), 0);
      return { account, cells, total, totalVids };
    });

    rows.sort((a, b) => {
      if ((a.total > 0) !== (b.total > 0)) return a.total > 0 ? -1 : 1;
      return a.account.name.localeCompare(b.account.name, 'pt-BR');
    });

    return rows;
  }, [accounts, schedules, weekDays, viewMode, selectedAccountId, activeTab]);

  const weekMatrixEdits = useMemo(() => {
    if (viewMode !== 'week' || activeTab !== 'edicoes') return [];
    const accountList =
      selectedAccountId === 'all' ? accounts : accounts.filter((a) => a.id === selectedAccountId);

    const rows = accountList.map((account) => {
      const cells = weekDays.map((d) => {
        const dateStr = toIsoDate(d);
        return logs.filter((l) => l.account.id === account.id && l.data === dateStr);
      });
      const flat = cells.flat();
      const editado = flat
        .filter((l) => !l.retrabalho)
        .reduce((s, l) => s + (l.quantidade || 0), 0);
      const retrabalho = flat
        .filter((l) => l.retrabalho)
        .reduce((s, l) => s + (l.quantidade || 0), 0);
      const captado = schedules
        .filter((s) => s.account.id === account.id)
        .reduce((s, sc) => s + totalVideos(sc), 0);
      const contratado = account.videos_per_month ?? null;
      const planejado = plans[account.id] ?? 0;
      const pendente = Math.max(0, planejado - editado);
      const editadoMes = monthEditedByAccount.get(account.id) ?? 0;
      return {
        account,
        cells,
        editado,
        retrabalho,
        captado,
        contratado,
        planejado,
        pendente,
        totalEdits: editado + retrabalho,
        editadoMes,
      };
    });

    rows.sort((a, b) => {
      const aActive = a.totalEdits > 0 || a.planejado > 0;
      const bActive = b.totalEdits > 0 || b.planejado > 0;
      if (aActive !== bActive) return aActive ? -1 : 1;
      if (a.pendente !== b.pendente) return b.pendente - a.pendente;
      return a.account.name.localeCompare(b.account.name, 'pt-BR');
    });

    return rows;
  }, [accounts, logs, schedules, weekDays, viewMode, selectedAccountId, activeTab, plans, monthEditedByAccount]);

  const weekEditsSummary = useMemo(() => {
    const planejado = weekMatrixEdits.reduce((s, r) => s + r.planejado, 0);
    const editado = weekMatrixEdits.reduce((s, r) => s + r.editado, 0);
    const retrabalho = weekMatrixEdits.reduce((s, r) => s + r.retrabalho, 0);
    const pendente = weekMatrixEdits.reduce((s, r) => s + r.pendente, 0);
    const atrasados = weekMatrixEdits.filter((r) => r.pendente > 0);
    return { planejado, editado, retrabalho, pendente, atrasados };
  }, [weekMatrixEdits]);


  const changeMonth = (direction: 'prev' | 'next') => {
    if (direction === 'prev') {
      if (month === 0) {
        setYear((y) => y - 1);
        setMonth(11);
      } else setMonth((m) => m - 1);
    } else {
      if (month === 11) {
        setYear((y) => y + 1);
        setMonth(0);
      } else setMonth((m) => m + 1);
    }
  };

  const changeWeek = (direction: 'prev' | 'next') => {
    setWeekStart((w) => addDays(w, direction === 'prev' ? -7 : 7));
  };

  const goToToday = () => {
    if (viewMode === 'week') {
      setWeekStart(getMondayOf(new Date()));
    } else {
      setYear(today.getFullYear());
      setMonth(today.getMonth());
    }
  };

  const monthName = new Date(year, month, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const weekLabel = `${fmtDateBR(weekStart)} – ${fmtDateBR(weekEnd)} ${weekEnd.getFullYear()}`;

  const isToday = (date: Date | null) => {
    if (!date) return false;
    return date.toDateString() === today.toDateString();
  };

  const openEditShoot = (schedule: VideoShootWithAccount) => {
    setEditingSchedule(schedule);
    setCreatingDate(null);
    setCreatingAccountId(undefined);
    setShootDialogOpen(true);
  };

  const openCreateShoot = (dateStr: string, accountId?: string) => {
    setEditingSchedule(null);
    setCreatingDate(dateStr);
    setCreatingAccountId(accountId);
    setShootDialogOpen(true);
  };

  const openEditLog = (log: VideoEditWithAccount) => {
    setEditingLog(log);
    setCreatingDate(null);
    setCreatingAccountId(undefined);
    setEditDialogOpen(true);
  };

  const openCreateLog = (dateStr: string, accountId?: string) => {
    setEditingLog(null);
    setCreatingDate(dateStr);
    setCreatingAccountId(accountId);
    setEditDialogOpen(true);
  };

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Video className="h-6 w-6 text-primary" />
              Agendamentos Vídeo Maker
            </h1>
            <p className="text-muted-foreground">
              Captações (temas, scripts e vídeos captados) e edições concluídas, por cliente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <ToggleGroup
              type="single"
              value={viewMode}
              onValueChange={(v) => v && setViewMode(v as ViewMode)}
              className="border rounded-md"
            >
              <ToggleGroupItem value="week" aria-label="Semana por cliente" className="gap-1.5 px-3">
                <CalendarRange className="h-4 w-4" />
                Semana
              </ToggleGroupItem>
              <ToggleGroupItem value="month" aria-label="Mês" className="gap-1.5 px-3">
                <CalendarDays className="h-4 w-4" />
                Mês
              </ToggleGroupItem>
            </ToggleGroup>

            <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Filtrar por cliente" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os clientes</SelectItem>
                {accounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>
                    {acc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => (viewMode === 'week' ? changeWeek('prev') : changeMonth('prev'))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[180px] text-center font-medium capitalize">
                {viewMode === 'week' ? weekLabel : monthName}
              </span>
              <Button
                variant="outline"
                size="icon"
                onClick={() => (viewMode === 'week' ? changeWeek('next') : changeMonth('next'))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={goToToday}>
                Hoje
              </Button>
            </div>

            {activeTab === 'capturas' ? (
              <Button
                size="sm"
                onClick={() => openCreateShoot(toIsoDate(today), selectedAccountId !== 'all' ? selectedAccountId : undefined)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Novo Agendamento
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => openCreateLog(toIsoDate(today), selectedAccountId !== 'all' ? selectedAccountId : undefined)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Novo Registro
              </Button>
            )}
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabMode)}>
          <TabsList>
            <TabsTrigger value="capturas" className="gap-1.5">
              <Film className="h-4 w-4" />
              Captações
            </TabsTrigger>
            <TabsTrigger value="edicoes" className="gap-1.5">
              <Scissors className="h-4 w-4" />
              Edições
            </TabsTrigger>
          </TabsList>

          <TabsContent value="capturas" className="space-y-4 mt-4">
            <Card>
              <CardContent className="py-3">
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium">🎬 Legenda:</span>{' '}
                  {viewMode === 'week'
                    ? 'Cada linha é um cliente, cada coluna é um dia. Clique num agendamento pra editar, ou num dia vazio pra criar um novo.'
                    : 'Cada card mostra cliente, temas e total de vídeos captados. Clique pra editar.'}
                </p>
              </CardContent>
            </Card>

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : viewMode === 'month' ? (
              <>
              <Card>
                <CardContent className="py-4">
                  <div className="flex items-center justify-between mb-3 flex-wrap gap-1">
                    <p className="text-sm font-medium">Resumo do mês por cliente — {monthName}</p>
                    <p className="text-xs text-muted-foreground">
                      {monthActiveClients.length} de {monthMatrixShoots.length} clientes com captação · {monthTotals.total} captações · {monthTotals.totalVids} vídeos no total
                    </p>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cliente</TableHead>
                        <TableHead className="text-right">Captações</TableHead>
                        <TableHead className="text-right">Vídeos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthActiveClients.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className="text-center text-muted-foreground text-sm py-6">
                            Nenhuma captação neste mês.
                          </TableCell>
                        </TableRow>
                      ) : (
                        monthActiveClients.map((row) => (
                          <TableRow key={row.account.id}>
                            <TableCell className="font-medium">{row.account.name}</TableCell>
                            <TableCell className="text-right">{row.total}</TableCell>
                            <TableCell className="text-right">{row.totalVids}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>

                  {monthZeroClients.length > 0 && (
                    <>
                      <button
                        onClick={() => setShowZeroMonthClients((v) => !v)}
                        className="mt-3 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <ChevronDown className={cn('h-3 w-3 transition-transform', showZeroMonthClients && 'rotate-180')} />
                        {showZeroMonthClients ? 'Ocultar' : 'Mostrar'} {monthZeroClients.length}{' '}
                        {monthZeroClients.length === 1 ? 'cliente sem captação' : 'clientes sem captação'} neste mês
                      </button>
                      {showZeroMonthClients && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {monthZeroClients.map((row) => (
                            <Badge key={row.account.id} variant="outline" className="font-normal text-muted-foreground">
                              {row.account.name}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
              <div className="border rounded-lg overflow-hidden">
                <div className="grid grid-cols-7 bg-muted">
                  {WEEKDAYS_MONTH.map((day) => (
                    <div key={day} className="p-2 text-center text-sm font-medium border-r last:border-r-0">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {calendarDaysShoots.map((day, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        'min-h-[120px] border-r border-b last:border-r-0 p-2 group',
                        day.date === null && 'bg-muted/30',
                        isToday(day.date) && 'bg-primary/5 ring-2 ring-primary ring-inset'
                      )}
                    >
                      {day.date && (
                        <>
                          <div className="flex items-center justify-between mb-2">
                            <span className={cn('text-sm font-medium', isToday(day.date) && 'text-primary')}>
                              {day.date.getDate()}
                            </span>
                            <button
                              onClick={() =>
                                openCreateShoot(
                                  toIsoDate(day.date as Date),
                                  selectedAccountId !== 'all' ? selectedAccountId : undefined
                                )
                              }
                              className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-primary"
                              title="Novo agendamento"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="space-y-1.5 max-h-[90px] overflow-y-auto">
                            {day.items.map((schedule) => (
                              <button
                                key={schedule.id}
                                onClick={() => openEditShoot(schedule)}
                                className="w-full text-left bg-card border rounded p-1.5 text-xs space-y-0.5 hover:shadow-sm transition-shadow"
                              >
                                <p className="text-[10px] font-semibold text-primary truncate flex items-center gap-1">
                                  {fmtHorarioRange(schedule) && <span>{fmtHorarioRange(schedule)}</span>}
                                  <span className="truncate">{schedule.account.name}</span>
                                </p>
                                <p className="text-[11px] truncate text-foreground">
                                  {schedule.items.map((i) => i.tema).filter(Boolean).join(', ') || 'Sem tema'}
                                </p>
                                <span className="inline-flex items-center gap-1 text-[9px] px-1 py-0.5 rounded bg-muted">
                                  <Film className="h-2.5 w-2.5" />
                                  {totalVideos(schedule)} vídeos
                                </span>
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              </>
            ) : (
              <div className="border rounded-lg overflow-x-auto bg-card">
                <div className="min-w-[900px]">
                  <div
                    className="grid bg-muted text-sm font-medium"
                    style={{ gridTemplateColumns: '220px repeat(7, minmax(0, 1fr))' }}
                  >
                    <div className="p-3 border-r sticky left-0 bg-muted z-10">Cliente</div>
                    {weekDays.map((d, i) => (
                      <div
                        key={i}
                        className={cn('p-3 text-center border-r last:border-r-0', isToday(d) && 'bg-primary/10 text-primary')}
                      >
                        <div>{WEEKDAYS_WEEK[i]}</div>
                        <div className="text-xs font-normal text-muted-foreground">
                          {d.getDate().toString().padStart(2, '0')}/{(d.getMonth() + 1).toString().padStart(2, '0')}
                        </div>
                      </div>
                    ))}
                  </div>

                  {weekMatrixShoots.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground text-sm">
                      Nenhum cliente para mostrar nesta semana.
                    </div>
                  ) : (
                    weekMatrixShoots.map((row, rowIdx) => (
                      <div
                        key={row.account.id}
                        className={cn('grid border-t', rowIdx % 2 === 1 && 'bg-muted/30')}
                        style={{ gridTemplateColumns: '220px repeat(7, minmax(0, 1fr))' }}
                      >
                        <div
                          className={cn(
                            'p-3 border-r sticky left-0 z-10 flex items-center gap-2',
                            rowIdx % 2 === 1 ? 'bg-muted/30' : 'bg-card'
                          )}
                        >
                          <span
                            className={cn('h-2 w-2 rounded-full shrink-0', row.total > 0 ? 'bg-emerald-500' : 'bg-muted-foreground/40')}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-sm truncate">{row.account.name}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {row.total} {row.total === 1 ? 'captação' : 'captações'} · {row.totalVids} vídeos
                            </div>
                          </div>
                        </div>

                        {row.cells.map((cellSchedules, dayIdx) => {
                          const d = weekDays[dayIdx];
                          const today_ = isToday(d);
                          return (
                            <div
                              key={dayIdx}
                              className={cn(
                                'min-h-[90px] border-r last:border-r-0 p-1.5 space-y-1 group',
                                today_ && 'bg-primary/5'
                              )}
                            >
                              {cellSchedules.length === 0 ? (
                                <button
                                  onClick={() => openCreateShoot(toIsoDate(d), row.account.id)}
                                  className="w-full h-full flex items-center justify-center text-[10px] text-muted-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity hover:text-primary"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                cellSchedules.map((schedule) => (
                                  <button
                                    key={schedule.id}
                                    onClick={() => openEditShoot(schedule)}
                                    className="w-full text-left bg-card border rounded p-1.5 text-xs space-y-1 hover:shadow-sm transition-shadow"
                                  >
                                    {fmtHorarioRange(schedule) && (
                                      <p className="text-[9px] font-semibold text-primary">{fmtHorarioRange(schedule)}</p>
                                    )}
                                    <p className="text-[11px] leading-tight font-medium truncate text-foreground">
                                      {schedule.items.map((i) => i.tema).filter(Boolean).join(', ') || 'Sem tema'}
                                    </p>
                                    <span className="inline-flex items-center gap-1 text-[9px] px-1 py-0.5 rounded bg-muted">
                                      <Film className="h-2.5 w-2.5" />
                                      {totalVideos(schedule)} vídeos
                                    </span>
                                  </button>
                                ))
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="edicoes" className="space-y-4 mt-4">
            <Card>
              <CardContent className="py-3">
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium">✂️ Legenda:</span>{' '}
                  {viewMode === 'week'
                    ? 'Cada linha é um cliente, cada coluna é um dia. Clique num registro pra editar, ou num dia vazio pra criar um novo.'
                    : 'Cada card mostra cliente e quantidade de vídeos editados naquele dia. Clique pra editar.'}
                </p>
              </CardContent>
            </Card>

            {viewMode === 'week' && (
              <Card>
                <CardContent className="py-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold">Resumo da semana ({weekLabel})</h2>
                    <span className="text-xs text-muted-foreground">
                      Planejado é digitado na coluna "Programado" da tabela.
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">Planejado</p>
                      <p className="text-xl font-bold">{weekEditsSummary.planejado}</p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">Entregue</p>
                      <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                        {weekEditsSummary.editado}
                      </p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">Falta entregar</p>
                      <p
                        className={cn(
                          'text-xl font-bold',
                          weekEditsSummary.pendente > 0 ? 'text-red-600 dark:text-red-400' : ''
                        )}
                      >
                        {weekEditsSummary.pendente}
                      </p>
                    </div>
                    <div className="rounded-md border p-3">
                      <p className="text-xs text-muted-foreground">Retrabalho</p>
                      <p className="text-xl font-bold text-orange-600 dark:text-orange-400">
                        {weekEditsSummary.retrabalho}
                      </p>
                    </div>
                  </div>
                  {weekEditsSummary.atrasados.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-muted-foreground">Clientes em atraso nesta semana:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {weekEditsSummary.atrasados.map((r) => (
                          <span
                            key={r.account.id}
                            className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-400"
                          >
                            {r.account.name}: falta {r.pendente}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}


            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : viewMode === 'month' ? (
              <div className="border rounded-lg overflow-hidden">
                <div className="grid grid-cols-7 bg-muted">
                  {WEEKDAYS_MONTH.map((day) => (
                    <div key={day} className="p-2 text-center text-sm font-medium border-r last:border-r-0">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7">
                  {calendarDaysEdits.map((day, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        'min-h-[120px] border-r border-b last:border-r-0 p-2 group',
                        day.date === null && 'bg-muted/30',
                        isToday(day.date) && 'bg-primary/5 ring-2 ring-primary ring-inset'
                      )}
                    >
                      {day.date && (
                        <>
                          <div className="flex items-center justify-between mb-2">
                            <span className={cn('text-sm font-medium', isToday(day.date) && 'text-primary')}>
                              {day.date.getDate()}
                            </span>
                            <button
                              onClick={() =>
                                openCreateLog(
                                  toIsoDate(day.date as Date),
                                  selectedAccountId !== 'all' ? selectedAccountId : undefined
                                )
                              }
                              className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-primary"
                              title="Novo registro"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="space-y-1.5 max-h-[90px] overflow-y-auto">
                            {day.items.map((log) => (
                              <button
                                key={log.id}
                                onClick={() => openEditLog(log)}
                                className={cn(
                                  'w-full text-left bg-card border rounded p-1.5 text-xs space-y-0.5 hover:shadow-sm transition-shadow',
                                  log.retrabalho && 'border-orange-500/60 bg-orange-500/5'
                                )}
                              >
                                <p className="text-[10px] font-semibold text-primary truncate">{log.account.name}</p>
                                <span className="inline-flex items-center gap-1 text-[9px] px-1 py-0.5 rounded bg-muted">
                                  <Scissors className="h-2.5 w-2.5" />
                                  {log.quantidade} edições
                                </span>
                                {log.retrabalho && (
                                  <span className="block text-[9px] font-medium text-orange-600 dark:text-orange-400">
                                    retrabalho
                                  </span>
                                )}
                                {(log as any).task_id && (
                                  <span className="block text-[9px] font-medium text-primary">
                                    automático
                                  </span>
                                )}
                              </button>

                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="border rounded-lg overflow-x-auto bg-card">
                <div className="min-w-[1050px]">
                  <div
                    className="grid bg-muted text-sm font-medium"
                    style={{ gridTemplateColumns: '220px 150px repeat(7, minmax(0, 1fr))' }}
                  >
                    <div className="p-3 border-r sticky left-0 bg-muted z-10">Cliente</div>
                    <div className="p-3 border-r">Programado</div>
                    {weekDays.map((d, i) => (
                      <div
                        key={i}
                        className={cn('p-3 text-center border-r last:border-r-0', isToday(d) && 'bg-primary/10 text-primary')}
                      >
                        <div>{WEEKDAYS_WEEK[i]}</div>
                        <div className="text-xs font-normal text-muted-foreground">
                          {d.getDate().toString().padStart(2, '0')}/{(d.getMonth() + 1).toString().padStart(2, '0')}
                        </div>
                      </div>
                    ))}
                  </div>

                  {weekMatrixEdits.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground text-sm">
                      Nenhum cliente para mostrar nesta semana.
                    </div>
                  ) : (
                    weekMatrixEdits.map((row, rowIdx) => (
                      <div
                        key={row.account.id}
                        className={cn('grid border-t', rowIdx % 2 === 1 && 'bg-muted/30')}
                        style={{ gridTemplateColumns: '220px 150px repeat(7, minmax(0, 1fr))' }}
                      >
                        <div
                          className={cn(
                            'p-3 border-r sticky left-0 z-10 flex items-center gap-2',
                            rowIdx % 2 === 1 ? 'bg-muted/30' : 'bg-card'
                          )}
                        >
                          <span
                            className={cn('h-2 w-2 rounded-full shrink-0', row.totalEdits > 0 ? 'bg-emerald-500' : 'bg-muted-foreground/40')}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-sm truncate">{row.account.name}</div>
                            <div className="flex flex-wrap gap-1 mt-1">
                              <span className="text-[10px] px-1 py-0.5 rounded bg-muted" title="Vídeos contratados no mês">
                                Contr. {row.contratado ?? '—'}
                              </span>
                              <span className="text-[10px] px-1 py-0.5 rounded bg-muted" title="Vídeos captados no período">
                                Capt. {row.captado}
                              </span>
                              <span
                                className="text-[10px] px-1 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                title="Vídeos editados nesta semana"
                              >
                                Edit. semana {row.editado}
                              </span>
                              <span
                                className="text-[10px] px-1 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-400"
                                title={`Vídeos editados em ${currentMonthLabel} (mês inteiro)`}
                              >
                                Edit. mês {row.editadoMes}
                              </span>
                              <span
                                className={cn(
                                  'text-[10px] px-1 py-0.5 rounded',
                                  row.retrabalho > 0
                                    ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400'
                                    : 'bg-muted text-muted-foreground'
                                )}
                                title="Edições marcadas como retrabalho"
                              >
                                Retrab. {row.retrabalho}
                              </span>
                            </div>
                          </div>


                        </div>

                        <div className="p-1.5 border-r">
                          <div className="rounded-md border bg-card p-2 space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <label
                                className="text-[10px] text-muted-foreground"
                                htmlFor={`plan-${row.account.id}`}
                              >
                                Planejado
                              </label>
                              {row.pendente > 0 ? (
                                <span className="text-[9px] px-1 py-0.5 rounded-full bg-red-500/10 text-red-700 dark:text-red-400 shrink-0">
                                  falta {row.pendente}
                                </span>
                              ) : row.planejado > 0 ? (
                                <span className="text-[9px] px-1 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                                  ok
                                </span>
                              ) : null}
                            </div>
                            <Input
                              id={`plan-${row.account.id}`}
                              type="number"
                              min="0"
                              className="h-7 w-full px-2 text-sm font-semibold"
                              value={row.planejado}
                              onChange={(e) =>
                                setPlan(row.account.id, Math.max(0, parseInt(e.target.value, 10) || 0))
                              }
                            />
                            <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                              <span>
                                Realizado{' '}
                                <strong className="text-emerald-600 dark:text-emerald-400 text-xs">
                                  {row.editado}
                                </strong>
                              </span>
                              <span>
                                Retrab.{' '}
                                <strong
                                  className={cn(
                                    'text-xs',
                                    row.retrabalho > 0
                                      ? 'text-orange-600 dark:text-orange-400'
                                      : 'text-muted-foreground'
                                  )}
                                >
                                  {row.retrabalho}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        {row.cells.map((cellLogs, dayIdx) => {
                          const d = weekDays[dayIdx];
                          const today_ = isToday(d);
                          return (
                            <div
                              key={dayIdx}
                              className={cn(
                                'min-h-[90px] border-r last:border-r-0 p-1.5 space-y-1 group',
                                today_ && 'bg-primary/5'
                              )}
                            >
                              {cellLogs.length === 0 ? (
                                <button
                                  onClick={() => openCreateLog(toIsoDate(d), row.account.id)}
                                  className="w-full h-full flex items-center justify-center text-[10px] text-muted-foreground/60 opacity-0 group-hover:opacity-100 transition-opacity hover:text-primary"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              ) : (
                                cellLogs.map((log) => (
                                  <button
                                    key={log.id}
                                    onClick={() => openEditLog(log)}
                                    className={cn(
                                      'w-full text-left bg-card border rounded p-1.5 text-xs space-y-1 hover:shadow-sm transition-shadow',
                                      log.retrabalho && 'border-orange-500/60 bg-orange-500/5'
                                    )}
                                  >
                                    <span className="inline-flex items-center gap-1 text-[10px] font-medium">
                                      <Scissors className="h-2.5 w-2.5" />
                                      {log.quantidade} edições
                                    </span>
                                    {log.retrabalho && (
                                      <span className="block text-[9px] font-medium text-orange-600 dark:text-orange-400">
                                        retrabalho
                                      </span>
                                    )}
                                    {log.observacoes && (
                                      <p className="text-[9px] text-muted-foreground truncate">{log.observacoes}</p>
                                    )}
                                  </button>
                                ))

                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <VideoShootFormDialog
        open={shootDialogOpen}
        onOpenChange={setShootDialogOpen}
        schedule={editingSchedule}
        accounts={accounts}
        defaultAccountId={creatingAccountId}
        defaultDate={creatingDate || undefined}
        onSaved={refreshShoots}
      />

      <VideoEditFormDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        log={editingLog}
        accounts={accounts}
        defaultAccountId={creatingAccountId}
        defaultDate={creatingDate || undefined}
        onSaved={refreshEdits}
      />
    </AdminLayout>
  );
};

export default AdminAgendamentosVideoMaker;

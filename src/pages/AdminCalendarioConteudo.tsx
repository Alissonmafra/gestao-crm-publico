import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { ChevronLeft, ChevronRight, Calendar, CalendarRange, CalendarDays } from 'lucide-react';
import { useAllAccountsPosts, PostWithAccount } from '@/hooks/useAllAccountsPosts';
import { StatusBadge } from '@/components/social/StatusBadge';
import { cn } from '@/lib/utils';

const WEEKDAYS_MONTH = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_WEEK = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

type ViewMode = 'week' | 'month';

// Returns the Monday of the week that contains the given date.
function getMondayOf(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay(); // 0=Sun ... 6=Sat
  const diff = (day === 0 ? -6 : 1 - day); // go back to Monday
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
  // Local date, not UTC, to avoid timezone shift
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const AdminCalendarioConteudo = () => {
  const navigate = useNavigate();
  const today = new Date();

  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [selectedAccountId, setSelectedAccountId] = useState('all');
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOf(today));
  const [hideEmptyClients, setHideEmptyClients] = useState(false);

  // Compute fetch range based on view mode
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

  const { posts, accounts, loading } = useAllAccountsPosts(fetchFilters);

  // ===== Month view =====
  const calendarDays = useMemo(() => {
    if (viewMode !== 'month') return [];
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDayOfWeek = firstDay.getDay();
    const days: { date: Date | null; posts: PostWithAccount[] }[] = [];
    for (let i = 0; i < startDayOfWeek; i++) days.push({ date: null, posts: [] });
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const date = new Date(year, month, d);
      const dateStr = toIsoDate(date);
      const dayPosts = posts.filter((p) => p.publish_date === dateStr);
      days.push({ date, posts: dayPosts });
    }
    return days;
  }, [year, month, posts, viewMode]);

  // ===== Week view: matrix client x day =====
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart]
  );

  const weekMatrix = useMemo(() => {
    if (viewMode !== 'week') return [];
    // Account list: respect filter
    const accountList =
      selectedAccountId === 'all'
        ? accounts
        : accounts.filter((a) => a.id === selectedAccountId);

    const rows = accountList.map((account) => {
      const cells = weekDays.map((d) => {
        const dateStr = toIsoDate(d);
        return posts.filter(
          (p) => p.account.id === account.id && p.publish_date === dateStr
        );
      });
      const total = cells.reduce((sum, c) => sum + c.length, 0);
      const hasPending = cells.some((c) =>
        c.some((p) => p.status === 'aguardando_aprovacao' || p.status === 'ajuste_necessario')
      );
      const allOk =
        total > 0 &&
        cells.every((c) =>
          c.every((p) => p.status === 'publicado' || p.status === 'aprovado_para_publicar')
        );
      const healthDot: 'green' | 'yellow' | 'gray' =
        total === 0 ? 'gray' : hasPending ? 'yellow' : allOk ? 'green' : 'yellow';
      return { account, cells, total, healthDot };
    });

    // Sort: clients with posts first (by name), then empty
    rows.sort((a, b) => {
      if ((a.total > 0) !== (b.total > 0)) return a.total > 0 ? -1 : 1;
      return a.account.name.localeCompare(b.account.name, 'pt-BR');
    });

    return hideEmptyClients ? rows.filter((r) => r.total > 0) : rows;
  }, [accounts, posts, weekDays, viewMode, selectedAccountId, hideEmptyClients]);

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

  const monthName = new Date(year, month, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  const weekLabel = `${fmtDateBR(weekStart)} – ${fmtDateBR(weekEnd)} ${weekEnd.getFullYear()}`;

  const handleClientClick = (accountId: string) => {
    navigate(`/selecionar-cliente?redirect=/social-calendar&account=${accountId}`);
  };

  const isToday = (date: Date | null) => {
    if (!date) return false;
    return date.toDateString() === today.toDateString();
  };

  const dotClasses: Record<'green' | 'yellow' | 'gray', string> = {
    green: 'bg-emerald-500',
    yellow: 'bg-amber-500',
    gray: 'bg-muted-foreground/40',
  };

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Calendar className="h-6 w-6 text-primary" />
              Calendário Geral de Conteúdo
            </h1>
            <p className="text-muted-foreground">
              Visão da agência: acompanhe se todos os clientes estão com as programações em dia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* View toggle */}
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
          </div>
        </div>

        {/* Legend / extra controls */}
        <Card>
          <CardContent className="py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              <span className="font-medium">ℹ️ Legenda:</span>{' '}
              {viewMode === 'week' ? (
                <>
                  Cada linha é um cliente, cada coluna é um dia. Pontos:{' '}
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 align-middle" /> ok ·{' '}
                  <span className="inline-block h-2 w-2 rounded-full bg-amber-500 align-middle" /> pendente ·{' '}
                  <span className="inline-block h-2 w-2 rounded-full bg-muted-foreground/40 align-middle" /> sem posts.
                </>
              ) : (
                <>Cada card mostra Cliente · Título · Status. Clique no nome do cliente para abrir o calendário dele.</>
              )}
            </p>
            {viewMode === 'week' && (
              <div className="flex items-center gap-2">
                <Switch
                  id="hide-empty"
                  checked={hideEmptyClients}
                  onCheckedChange={setHideEmptyClients}
                />
                <Label htmlFor="hide-empty" className="text-sm cursor-pointer">
                  Mostrar apenas clientes com posts
                </Label>
              </div>
            )}
          </CardContent>
        </Card>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : viewMode === 'month' ? (
          /* ===== MONTH VIEW ===== */
          <div className="border rounded-lg overflow-hidden">
            <div className="grid grid-cols-7 bg-muted">
              {WEEKDAYS_MONTH.map((day) => (
                <div key={day} className="p-2 text-center text-sm font-medium border-r last:border-r-0">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {calendarDays.map((day, idx) => (
                <div
                  key={idx}
                  className={cn(
                    'min-h-[120px] border-r border-b last:border-r-0 p-2',
                    day.date === null && 'bg-muted/30',
                    isToday(day.date) && 'bg-primary/5 ring-2 ring-primary ring-inset'
                  )}
                >
                  {day.date && (
                    <>
                      <div className="flex items-center justify-between mb-2">
                        <span
                          className={cn(
                            'text-sm font-medium',
                            isToday(day.date) && 'text-primary'
                          )}
                        >
                          {day.date.getDate()}
                        </span>
                        {day.posts.length === 0 && (
                          <span className="text-[10px] text-muted-foreground">Sem posts</span>
                        )}
                      </div>
                      <div className="space-y-1.5 max-h-[90px] overflow-y-auto">
                        {day.posts.map((post) => (
                          <div
                            key={post.id}
                            className="bg-card border rounded p-1.5 text-xs space-y-0.5"
                          >
                            <button
                              onClick={() => handleClientClick(post.account.id)}
                              className="text-[10px] font-semibold text-primary hover:underline truncate block w-full text-left"
                            >
                              {post.account.name}
                            </button>
                            <p className="text-[11px] truncate text-foreground">
                              {post.title || 'Post sem título'}
                            </p>
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="text-[9px] px-1 py-0.5 rounded bg-muted">
                                {post.channel}
                              </span>
                              <StatusBadge status={post.status} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* ===== WEEK VIEW (client x day) ===== */
          <div className="border rounded-lg overflow-x-auto bg-card">
            <div className="min-w-[900px]">
              {/* Header row */}
              <div
                className="grid bg-muted text-sm font-medium"
                style={{ gridTemplateColumns: '220px repeat(7, minmax(0, 1fr))' }}
              >
                <div className="p-3 border-r sticky left-0 bg-muted z-10">Cliente</div>
                {weekDays.map((d, i) => (
                  <div
                    key={i}
                    className={cn(
                      'p-3 text-center border-r last:border-r-0',
                      isToday(d) && 'bg-primary/10 text-primary'
                    )}
                  >
                    <div>{WEEKDAYS_WEEK[i]}</div>
                    <div className="text-xs font-normal text-muted-foreground">
                      {d.getDate().toString().padStart(2, '0')}/
                      {(d.getMonth() + 1).toString().padStart(2, '0')}
                    </div>
                  </div>
                ))}
              </div>

              {/* Body rows */}
              {weekMatrix.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground text-sm">
                  Nenhum cliente para mostrar nesta semana.
                </div>
              ) : (
                weekMatrix.map((row, rowIdx) => (
                  <div
                    key={row.account.id}
                    className={cn(
                      'grid border-t',
                      rowIdx % 2 === 1 && 'bg-muted/30'
                    )}
                    style={{ gridTemplateColumns: '220px repeat(7, minmax(0, 1fr))' }}
                  >
                    {/* Sticky client name */}
                    <button
                      onClick={() => handleClientClick(row.account.id)}
                      className={cn(
                        'p-3 border-r sticky left-0 z-10 text-left flex items-center gap-2 hover:bg-accent transition-colors',
                        rowIdx % 2 === 1 ? 'bg-muted/30' : 'bg-card'
                      )}
                    >
                      <span
                        className={cn('h-2 w-2 rounded-full shrink-0', dotClasses[row.healthDot])}
                        title={
                          row.healthDot === 'green'
                            ? 'Tudo certo na semana'
                            : row.healthDot === 'yellow'
                            ? 'Posts pendentes'
                            : 'Sem posts nesta semana'
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-sm truncate text-primary hover:underline">
                          {row.account.name}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {row.total} {row.total === 1 ? 'post' : 'posts'}
                        </div>
                      </div>
                    </button>

                    {/* Day cells */}
                    {row.cells.map((cellPosts, dayIdx) => {
                      const d = weekDays[dayIdx];
                      const today_ = isToday(d);
                      return (
                        <div
                          key={dayIdx}
                          className={cn(
                            'min-h-[90px] border-r last:border-r-0 p-1.5 space-y-1',
                            today_ && 'bg-primary/5'
                          )}
                        >
                          {cellPosts.length === 0 ? (
                            <span className="text-[10px] text-muted-foreground/60">—</span>
                          ) : (
                            cellPosts.map((post) => (
                              <div
                                key={post.id}
                                className="bg-card border rounded p-1.5 text-xs space-y-1 hover:shadow-sm transition-shadow"
                              >
                                <p className="text-[11px] leading-tight font-medium truncate text-foreground">
                                  {post.title || 'Sem título'}
                                </p>
                                <div className="flex items-center gap-1 flex-wrap">
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-muted">
                                    {post.channel}
                                  </span>
                                  <StatusBadge status={post.status} />
                                </div>
                              </div>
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
      </div>
    </AdminLayout>
  );
};

export default AdminCalendarioConteudo;

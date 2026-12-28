import { useMemo, useState } from 'react';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  format,
  isSameMonth,
  isSameDay,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ChevronLeft, ChevronRight, User } from 'lucide-react';
import {
  AgencyTaskWithRelations,
  TASK_PRIORITY_COLORS,
  TASK_STATUS_COLORS,
  TASK_STATUS_LABELS,
} from '@/types/agency-task';
import { useUpdateAgencyTask } from '@/hooks/useAgencyTasks';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { cn } from '@/lib/utils';
import { isTaskDatePast, isTaskDateSameMonth, parseTaskDate } from '@/lib/taskDate';

interface Props {
  tasks: AgencyTaskWithRelations[];
  onSelect: (id: string) => void;
}

const PRIORITY_DOT: Record<string, string> = {
  baixa: 'bg-slate-400',
  media: 'bg-blue-500',
  alta: 'bg-orange-500',
  urgente: 'bg-red-500',
};

export function TaskCalendar({ tasks, onSelect }: Props) {
  const [cursor, setCursor] = useState(new Date());
  const update = useUpdateAgencyTask();
  const { canEditTasks } = useAccessProfile();

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, AgencyTaskWithRelations[]>();
    tasks.forEach((t) => {
      const dateStr = t.due_date || t.start_date;
      if (!dateStr || !parseTaskDate(dateStr)) return;
      const key = dateStr.slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    });
    return map;
  }, [tasks]);

  const onDrop = (e: React.DragEvent, day: Date) => {
    e.preventDefault();
    if (!canEditTasks) return;
    const id = e.dataTransfer.getData('text/plain');
    if (!id) return;
    const newDate = format(day, 'yyyy-MM-dd');
    update.mutate({ id, due_date: newDate });
  };

  const today = new Date();

  const renderTaskPill = (t: AgencyTaskWithRelations) => {
    const overdue = t.status !== 'concluido' && isTaskDatePast(t.due_date);
    const done = t.status === 'concluido';
    return (
      <div
        key={t.id}
        draggable={canEditTasks}
        onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(t.id);
        }}
        className={cn(
          'group flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] cursor-pointer truncate border',
          TASK_STATUS_COLORS[t.status],
          overdue && 'border-red-500/60',
          done && 'opacity-70',
          !overdue && !done && 'border-transparent hover:border-border'
        )}
        title={`${t.title}${t.client_responsible ? ' — Cliente' : t.assignee?.name ? ' — ' + t.assignee.name : ''}`}
      >
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full shrink-0',
            PRIORITY_DOT[t.priority]
          )}
        />
        <span className={cn('truncate', done && 'line-through')}>{t.title}</span>
      </div>
    );
  };

  return (
    <Card className="p-3 md:p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCursor(subMonths(cursor, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>
            Hoje
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCursor(addMonths(cursor, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <h2 className="text-lg font-semibold capitalize">
          {format(cursor, "MMMM 'de' yyyy", { locale: ptBR })}
        </h2>
        <div className="hidden md:flex items-center gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-red-500" /> Urgente
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-orange-500" /> Alta
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-blue-500" /> Média
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-slate-400" /> Baixa
          </span>
        </div>
      </div>

      {/* Desktop grid */}
      <div className="hidden md:block">
        <div className="grid grid-cols-7 gap-px text-xs font-medium text-muted-foreground mb-1">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d) => (
            <div key={d} className="px-2 py-1 text-center">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden">
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd');
            const dayTasks = tasksByDay.get(key) || [];
            const inMonth = isSameMonth(day, cursor);
            const isToday = isSameDay(day, today);
            const visible = dayTasks.slice(0, 3);
            const overflow = dayTasks.length - visible.length;
            return (
              <div
                key={key}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => onDrop(e, day)}
                className={cn(
                  'bg-card min-h-[110px] p-1.5 flex flex-col gap-1 transition-colors',
                  !inMonth && 'bg-muted/30 text-muted-foreground'
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'text-xs font-medium h-5 w-5 flex items-center justify-center rounded-full',
                      isToday && 'bg-primary text-primary-foreground'
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                  {dayTasks.length > 0 && (
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {dayTasks.length}
                    </Badge>
                  )}
                </div>
                <div className="space-y-1 flex-1">
                  {visible.map(renderTaskPill)}
                  {overflow > 0 && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button className="text-[10px] text-muted-foreground hover:text-foreground px-1">
                          +{overflow} mais
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-72 p-2 space-y-1">
                        <p className="text-xs font-semibold mb-2 capitalize">
                          {format(day, "EEEE, d 'de' MMMM", { locale: ptBR })}
                        </p>
                        {dayTasks.map(renderTaskPill)}
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile agenda */}
      <div className="md:hidden space-y-3">
        {days
          .filter((d) => isSameMonth(d, cursor))
          .map((day) => {
            const key = format(day, 'yyyy-MM-dd');
            const dayTasks = tasksByDay.get(key) || [];
            if (dayTasks.length === 0) return null;
            const isToday = isSameDay(day, today);
            return (
              <div key={key}>
                <div
                  className={cn(
                    'text-xs font-semibold mb-1 capitalize',
                    isToday && 'text-primary'
                  )}
                >
                  {format(day, "EEEE, d 'de' MMMM", { locale: ptBR })}
                </div>
                <div className="space-y-1.5">
                  {dayTasks.map((t) => {
                    const overdue = t.status !== 'concluido' && isTaskDatePast(t.due_date);
                    const done = t.status === 'concluido';
                    return (
                      <div
                        key={t.id}
                        onClick={() => onSelect(t.id)}
                        className={cn(
                          'p-2 rounded-md border cursor-pointer flex items-center gap-2',
                          overdue && 'border-red-500/60',
                          done && 'opacity-70'
                        )}
                      >
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full shrink-0',
                            PRIORITY_DOT[t.priority]
                          )}
                        />
                        <div className="flex-1 min-w-0">
                          <div
                            className={cn(
                              'text-sm font-medium truncate',
                              done && 'line-through'
                            )}
                          >
                            {t.title}
                          </div>
                          {(t.client_responsible || t.assignee?.name) && (
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <User className="h-3 w-3" />
                              {t.client_responsible ? 'Cliente' : t.assignee!.name}
                            </div>
                          )}
                        </div>
                        <Badge className={cn('text-[10px]', TASK_STATUS_COLORS[t.status])}>
                          {TASK_STATUS_LABELS[t.status]}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        {Array.from(tasksByDay.keys()).filter((k) => isTaskDateSameMonth(k, cursor)).length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">
            Nenhuma tarefa neste mês.
          </p>
        )}
      </div>
    </Card>
  );
}

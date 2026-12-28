import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  TASK_STATUS_LABELS,
  TASK_PRIORITY_COLORS,
  TASK_PRIORITY_LABELS,
  TaskStatus,
  AgencyTaskWithRelations,
} from '@/types/agency-task';
import { ptBR } from 'date-fns/locale';
import { Calendar, User } from 'lucide-react';
import { useUpdateAgencyTask } from '@/hooks/useAgencyTasks';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { cn } from '@/lib/utils';
import { inferClientFromTitle } from '@/lib/inferClientFromTitle';
import { formatTaskDate, isTaskDatePast } from '@/lib/taskDate';

const COLUMNS: TaskStatus[] = [
  'a_fazer',
  'em_andamento',
  'em_revisao',
  'aguardando_cliente',
  'atrasado',
  'concluido',
];

interface Props {
  tasks: AgencyTaskWithRelations[];
  onSelect: (id: string) => void;
}

function getVisualStatus(t: AgencyTaskWithRelations, todayBR: string): TaskStatus {
  if (t.status === 'concluido') return 'concluido';
  if (t.due_date && t.due_date.slice(0, 10) < todayBR) return 'atrasado';
  return t.status;
}

export function TaskKanban({ tasks, onSelect }: Props) {
  const update = useUpdateAgencyTask();
  const { canEditTasks } = useAccessProfile();
  const todayBR = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());

  const onDrop = (e: React.DragEvent, status: TaskStatus) => {
    e.preventDefault();
    if (!canEditTasks) return;
    const id = e.dataTransfer.getData('text/plain');
    if (id) update.mutate({ id, status });
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
      {COLUMNS.map((col) => {
        const colTasks = tasks
          .filter((t) => getVisualStatus(t, todayBR) === col)
          .sort((a, b) => {
            const da = a.due_date ?? '9999-12-31';
            const db = b.due_date ?? '9999-12-31';
            if (da !== db) return da < db ? -1 : 1;
            const na = a.account?.name ?? '';
            const nb = b.account?.name ?? '';
            return na.localeCompare(nb, 'pt-BR', { sensitivity: 'base' });
          });
        return (
          <div
            key={col}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => onDrop(e, col)}
            className="bg-muted/30 rounded-lg p-2 min-h-[300px] flex flex-col"
          >
            <div className="flex items-center justify-between px-2 py-1 mb-2">
              <h3 className="font-semibold text-sm">{TASK_STATUS_LABELS[col]}</h3>
              <Badge variant="secondary" className="h-5 text-xs">
                {colTasks.length}
              </Badge>
            </div>
            <div className="space-y-2 flex-1">
              {colTasks.map((t) => {
                const overdue = t.status !== 'concluido' && isTaskDatePast(t.due_date);
                const dueLabel = formatTaskDate(t.due_date, 'dd/MM', ptBR);
                return (
                  <Card
                    key={t.id}
                    draggable={canEditTasks}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                    onClick={() => onSelect(t.id)}
                    className={cn(
                      'p-3 cursor-pointer hover:shadow-md transition-shadow space-y-2',
                      overdue && 'border-red-500/50'
                    )}
                  >
                    <div className="font-medium text-sm line-clamp-2">{t.title}</div>
                    {(() => {
                      const clientName = t.account?.name || inferClientFromTitle(t.title);
                      if (!clientName || clientName === t.title) return null;
                      return (
                        <div
                          className={cn(
                            'text-xs truncate',
                            t.account?.name
                              ? 'text-muted-foreground'
                              : 'text-muted-foreground/70 italic'
                          )}
                        >
                          {clientName}
                        </div>
                      );
                    })()}
                    <div className="flex flex-wrap gap-1">
                      <Badge className={cn('text-[10px] px-1.5 py-0', TASK_PRIORITY_COLORS[t.priority])}>
                        {TASK_PRIORITY_LABELS[t.priority]}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      {dueLabel && (
                        <div className={cn('flex items-center gap-1', overdue && 'text-red-600')}>
                          <Calendar className="h-3 w-3" />
                          {dueLabel}
                        </div>
                      )}
                      {(t.client_responsible || t.assignee?.name) && (
                        <div className="flex items-center gap-1 truncate max-w-[100px]">
                          <User className="h-3 w-3" />
                          {t.client_responsible ? 'Cliente' : t.assignee!.name.split(' ')[0]}
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

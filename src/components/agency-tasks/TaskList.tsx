import { Card } from '@/components/ui/card';
import {
  TASK_AREA_LABELS,
  TASK_PRIORITY_COLORS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_COLORS,
  TASK_STATUS_LABELS,
  AgencyTaskWithRelations,
} from '@/types/agency-task';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { Repeat } from 'lucide-react';
import { useCompleteAgencyTask } from '@/hooks/useAgencyTasks';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import { inferClientFromTitle } from '@/lib/inferClientFromTitle';
import { formatTaskDate, isTaskDatePast } from '@/lib/taskDate';

interface Props {
  tasks: AgencyTaskWithRelations[];
  onSelect: (id: string) => void;
}

export function TaskList({ tasks, onSelect }: Props) {
  const complete = useCompleteAgencyTask();
  const { canEditTasks } = useAccessProfile();

  if (tasks.length === 0)
    return (
      <Card className="p-8 text-center text-muted-foreground">
        Nenhuma tarefa encontrada com os filtros atuais.
      </Card>
    );
  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/30">
          <tr className="text-left">
            <th className="p-3 w-10"></th>
            <th className="p-3">Tarefa</th>
            <th className="p-3 hidden md:table-cell">Cliente</th>
            <th className="p-3 hidden lg:table-cell">Área</th>
            <th className="p-3">Status</th>
            <th className="p-3 hidden md:table-cell">Prioridade</th>
            <th className="p-3 hidden lg:table-cell">Responsável</th>
            <th className="p-3">Prazo</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((t) => {
            const overdue = t.status !== 'concluido' && isTaskDatePast(t.due_date);
            const dueLabel = formatTaskDate(t.due_date, 'dd/MM/yyyy', ptBR);
            const done = t.status === 'concluido';
            return (
              <tr
                key={t.id}
                className="border-b hover:bg-muted/50 cursor-pointer"
              >
                <td
                  className="p-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Checkbox
                    checked={done}
                    disabled={done || complete.isPending || !canEditTasks}
                    title={t.social_post_id ? 'Concluir aqui também marca o post como Publicado no Calendário' : undefined}
                    onCheckedChange={(v) => {
                      if (v && !done) complete.mutate(t.id);
                    }}
                    aria-label="Concluir"
                  />
                </td>
                <td className="p-3 font-medium" onClick={() => onSelect(t.id)}>
                  <div className="flex items-center gap-2">
                    <span className={cn(done && 'line-through text-muted-foreground')}>
                      {t.title}
                    </span>
                    {t.series_id && (
                      <Repeat className="h-3.5 w-3.5 text-violet-500" aria-label="Recorrente" />
                    )}
                  </div>
                </td>
                <td
                  className="p-3 hidden md:table-cell"
                  onClick={() => onSelect(t.id)}
                >
                  {t.account?.name ? (
                    <span className="text-muted-foreground">{t.account.name}</span>
                  ) : (
                    <span className="text-muted-foreground/70 italic">
                      {inferClientFromTitle(t.title) || '—'}
                    </span>
                  )}
                </td>
                <td className="p-3 hidden lg:table-cell" onClick={() => onSelect(t.id)}>
                  <Badge variant="outline">{TASK_AREA_LABELS[t.area]}</Badge>
                </td>
                <td className="p-3" onClick={() => onSelect(t.id)}>
                  <Badge className={TASK_STATUS_COLORS[t.status]}>
                    {TASK_STATUS_LABELS[t.status]}
                  </Badge>
                </td>
                <td className="p-3 hidden md:table-cell" onClick={() => onSelect(t.id)}>
                  <Badge className={TASK_PRIORITY_COLORS[t.priority]}>
                    {TASK_PRIORITY_LABELS[t.priority]}
                  </Badge>
                </td>
                <td
                  className="p-3 hidden lg:table-cell text-muted-foreground"
                  onClick={() => onSelect(t.id)}
                >
                  {t.client_responsible ? 'Cliente' : t.assignee?.name || '—'}
                </td>
                <td
                  className={cn('p-3', overdue && 'text-red-600 font-medium')}
                  onClick={() => onSelect(t.id)}
                >
                  {dueLabel || '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

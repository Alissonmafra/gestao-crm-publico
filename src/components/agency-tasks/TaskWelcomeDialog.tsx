import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, ListChecks } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ptBR } from 'date-fns/locale';
import type { AlertTask } from '@/hooks/useMyAgencyTasksAlert';
import { formatTaskDate } from '@/lib/taskDate';

interface Props {
  userId: string | undefined;
  tasks: AlertTask[];
  overdueCount: number;
  dueTodayCount: number;
  enabled: boolean;
}

const SHOWN_KEY_PREFIX = 'task-welcome-shown:';

export function TaskWelcomeDialog({
  userId,
  tasks,
  overdueCount,
  dueTodayCount,
  enabled,
}: Props) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!enabled || !userId || tasks.length === 0) return;
    const key = `${SHOWN_KEY_PREFIX}${userId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    setOpen(true);
  }, [enabled, userId, tasks.length]);

  const top = [...tasks]
    .sort((a, b) => b.daysOverdue - a.daysOverdue)
    .slice(0, 5);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            Você tem pendências
          </DialogTitle>
          <DialogDescription>
            {overdueCount > 0 && (
              <span className="font-medium text-destructive">
                {overdueCount} {overdueCount === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}
              </span>
            )}
            {overdueCount > 0 && dueTodayCount > 0 && ' · '}
            {dueTodayCount > 0 && (
              <span className="font-medium text-amber-600">
                {dueTodayCount} {dueTodayCount === 1 ? 'vence hoje' : 'vencem hoje'}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-72 pr-3">
          <ul className="space-y-2">
            {top.map((t) => (
              <li
                key={t.id}
                className="flex items-start gap-2 p-2 rounded-md border bg-muted/30"
              >
                {t.daysOverdue > 0 ? (
                  <AlertTriangle className="h-4 w-4 mt-0.5 text-destructive shrink-0" />
                ) : (
                  <Clock className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{t.title}</p>
                  {t.account_name && (
                    <p className="text-xs text-muted-foreground truncate">
                      {t.account_name}
                    </p>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    {formatTaskDate(t.due_date, 'dd/MM/yyyy', ptBR) && (
                      <span className="text-xs text-muted-foreground">
                        {formatTaskDate(t.due_date, 'dd/MM/yyyy', ptBR)}
                      </span>
                    )}
                    {t.daysOverdue > 0 ? (
                      <Badge variant="destructive" className="h-4 text-[10px] px-1.5">
                        {t.daysOverdue}d atraso
                      </Badge>
                    ) : (
                      <Badge className="h-4 text-[10px] px-1.5 bg-amber-500 hover:bg-amber-500">
                        Vence hoje
                      </Badge>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {tasks.length > top.length && (
            <p className="text-xs text-muted-foreground mt-2 text-center">
              + {tasks.length - top.length} outras pendências
            </p>
          )}
        </ScrollArea>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>
            Fechar
          </Button>
          <Button
            onClick={() => {
              setOpen(false);
              navigate('/admin/tarefas');
            }}
          >
            <ListChecks className="h-4 w-4 mr-1.5" />
            Ver todas as tarefas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

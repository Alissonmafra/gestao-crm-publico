import { useState } from 'react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { AlertTask } from '@/hooks/useMyAgencyTasksAlert';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  tasks: AlertTask[];
  onMarkDone: (id: string) => Promise<void>;
}

function formatDue(t: AlertTask) {
  if (t.daysOverdue === 0) return { label: 'Vence hoje', tone: 'warning' as const };
  if (t.daysOverdue === 1) return { label: 'Atrasada há 1 dia', tone: 'destructive' as const };
  return { label: `Atrasada há ${t.daysOverdue} dias`, tone: 'destructive' as const };
}

export function TaskAlertSheet({ open, onOpenChange, tasks, onMarkDone }: Props) {
  const navigate = useNavigate();
  const [doingId, setDoingId] = useState<string | null>(null);

  const handleDone = async (id: string) => {
    setDoingId(id);
    try {
      await onMarkDone(id);
    } finally {
      setDoingId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md flex flex-col">
        <SheetHeader>
          <SheetTitle>Suas tarefas urgentes</SheetTitle>
          <SheetDescription>
            Tarefas atribuídas a você que vencem hoje ou estão atrasadas.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto space-y-3 mt-4">
          {tasks.length === 0 && (
            <div className="text-center text-sm text-muted-foreground py-10">
              Nenhuma tarefa pendente. 🎉
            </div>
          )}
          {tasks.map((t) => {
            const meta = formatDue(t);
            return (
              <div
                key={t.id}
                className={`border rounded-lg p-3 space-y-2 ${
                  meta.tone === 'destructive'
                    ? 'border-destructive/40 bg-destructive/5'
                    : 'border-amber-500/40 bg-amber-500/5'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{t.title}</div>
                    {t.account_name && (
                      <div className="text-xs text-muted-foreground truncate">
                        {t.account_name}
                      </div>
                    )}
                  </div>
                  <Badge
                    variant={meta.tone === 'destructive' ? 'destructive' : 'secondary'}
                    className={
                      meta.tone === 'warning'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/30'
                        : ''
                    }
                  >
                    {meta.label}
                  </Badge>
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={doingId === t.id}
                    onClick={() => handleDone(t.id)}
                  >
                    <Check className="h-3.5 w-3.5 mr-1" />
                    Marcar como concluída
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="border-t pt-3">
          <Button
            className="w-full"
            onClick={() => {
              onOpenChange(false);
              navigate('/admin/tarefas');
            }}
          >
            <ExternalLink className="h-4 w-4 mr-2" />
            Ver todas as tarefas
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

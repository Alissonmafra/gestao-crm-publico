import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertTriangle, ChevronDown, ChevronRight, UserPlus } from 'lucide-react';
import {
  useOrphanTaskSeries,
  useSetSeriesAccount,
  useCreateAccountAndAssignSeries,
  useOrphanImpactByStaff,
} from '@/hooks/useOrphanTaskSeries';
import { inferClientFromTitle } from '@/lib/inferClientFromTitle';

interface Props {
  accounts: { id: string; name: string }[];
}

export function OrphanSeriesPanel({ accounts }: Props) {
  const { data: series = [], isLoading } = useOrphanTaskSeries();
  const { data: impact = [] } = useOrphanImpactByStaff();
  const setAccount = useSetSeriesAccount();
  const createAccount = useCreateAccountAndAssignSeries();
  const [expanded, setExpanded] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [names, setNames] = useState<Record<string, string>>({});

  const suggestions = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of series) {
      const guess = inferClientFromTitle(s.title);
      if (guess && guess !== s.title) {
        const found = accounts.find(
          (a) => a.name.toLowerCase().trim() === guess.toLowerCase().trim()
        );
        if (found) map[s.id] = found.id;
      }
    }
    return map;
  }, [series, accounts]);

  if (isLoading || series.length === 0) return null;

  const totalPending = series.reduce((sum, s) => sum + s.pending_tasks, 0);

  return (
    <Card className="border-amber-500/40 bg-amber-500/5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-start md:items-center justify-between p-3 text-left gap-3"
      >
        <div className="flex-1 flex flex-col md:flex-row md:items-center gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <span className="font-medium text-sm">
              {series.length} séri{series.length === 1 ? 'e' : 'es'} sem cliente cadastrado
            </span>
            <Badge variant="outline" className="text-xs">
              {totalPending} tarefa{totalPending === 1 ? '' : 's'} pendente
              {totalPending === 1 ? '' : 's'}
            </Badge>
          </div>
          {impact.length > 0 && (
            <span className="text-xs text-muted-foreground md:ml-2">
              Afeta:{' '}
              {impact
                .map((i) => `${i.name.split(' ')[0]} (${i.count})`)
                .join(', ')}
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="border-t divide-y">
          <div className="p-3 text-xs text-muted-foreground bg-muted/30">
            Escolha o cliente correspondente para cada série — todas as tarefas pendentes
            dela recebem o cliente automaticamente. Se o cliente ainda não existir, use
            "Criar cliente" para cadastrá-lo com o nome sugerido.
          </div>
          {series.map((s) => {
            const inferred = inferClientFromTitle(s.title);
            const suggestedName =
              inferred && inferred !== s.title ? inferred : '';
            const selected = choices[s.id] ?? suggestions[s.id] ?? '';
            const nameValue = names[s.id] ?? suggestedName;
            return (
              <div key={s.id} className="p-3 flex flex-col gap-2">
                <div className="flex flex-col md:flex-row md:items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{s.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {s.assignee_name || 'Sem responsável'} · {s.pending_tasks} pendente
                      {s.pending_tasks === 1 ? '' : 's'} ·{' '}
                      {s.active ? 'ativa' : 'inativa'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 md:w-[420px]">
                    <Select
                      value={selected || undefined}
                      onValueChange={(v) => setChoices((c) => ({ ...c, [s.id]: v }))}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Selecionar cliente existente..." />
                      </SelectTrigger>
                      <SelectContent>
                        {accounts.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.name}
                            {suggestions[s.id] === a.id ? ' (sugerido)' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      disabled={!selected || setAccount.isPending}
                      onClick={() =>
                        setAccount.mutate({ seriesId: s.id, accountId: selected })
                      }
                    >
                      Vincular
                    </Button>
                  </div>
                </div>
                {suggestedName && (
                  <div className="flex flex-col md:flex-row md:items-center gap-2 md:pl-4">
                    <span className="text-xs text-muted-foreground md:w-32">
                      Ou criar novo:
                    </span>
                    <Input
                      value={nameValue}
                      onChange={(e) => setNames((n) => ({ ...n, [s.id]: e.target.value }))}
                      placeholder="Nome do cliente"
                      className="h-8 text-sm max-w-xs"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!nameValue.trim() || createAccount.isPending}
                      onClick={() =>
                        createAccount.mutate({
                          seriesId: s.id,
                          newName: nameValue.trim(),
                        })
                      }
                    >
                      <UserPlus className="h-3.5 w-3.5 mr-1" />
                      Criar cliente
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

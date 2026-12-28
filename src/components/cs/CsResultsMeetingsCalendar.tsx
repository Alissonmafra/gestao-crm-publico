import { useMemo, useState, type ReactNode } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { ChevronLeft, ChevronRight, Video, AlertTriangle, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AgencyClient } from '@/types/agency-client';
import type { CsResultsMeeting } from '@/hooks/useCsResultsMeetings';

/** Escolhe o cliente antes de abrir o diálogo de agendar; o gatilho (botão "+" ou o dia inteiro) vem de `children`. */
function NovaReuniaoDoDia({ clients, onEscolher, className, title, children }: {
  clients: AgencyClient[]; onEscolher: (client: AgencyClient) => void; className?: string; title?: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className={className} title={title}>
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar cliente…" />
          <CommandList>
            <CommandEmpty className="p-2 text-sm text-muted-foreground">Nenhum cliente encontrado.</CommandEmpty>
            <CommandGroup>
              {clients.map((c) => (
                <CommandItem key={c.id} value={c.name} onSelect={() => { onEscolher(c); setOpen(false); }}>
                  {c.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const toIsoDate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export function CsResultsMeetingsCalendar({ clients, meetings, onNovaReuniao, onEditarReuniao }: {
  clients: AgencyClient[];
  meetings: CsResultsMeeting[];
  onNovaReuniao: (client: AgencyClient, data: string) => void;
  onEditarReuniao: (client: AgencyClient, meeting: CsResultsMeeting) => void;
}) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const isToday = (date: Date) => toIsoDate(date) === toIsoDate(today);

  const meetingsByDay = useMemo(() => {
    const m = new Map<string, CsResultsMeeting[]>();
    for (const meeting of meetings) {
      const arr = m.get(meeting.scheduled_date) || [];
      arr.push(meeting);
      m.set(meeting.scheduled_date, arr);
    }
    for (const arr of m.values()) arr.sort((a, b) => (a.scheduled_time || '').localeCompare(b.scheduled_time || ''));
    return m;
  }, [meetings]);

  const days = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDayOfWeek = firstDay.getDay();
    const out: { date: Date | null }[] = [];
    for (let i = 0; i < startDayOfWeek; i++) out.push({ date: null });
    for (let d = 1; d <= lastDay.getDate(); d++) out.push({ date: new Date(year, month, d) });
    return out;
  }, [year, month]);

  const monthLabel = new Date(year, month, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  return (
    <Card>
      <CardHeader className="pb-2 flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="text-sm font-medium capitalize w-40 text-center">{monthLabel}</span>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <p className="text-xs text-muted-foreground">Clique num dia vazio pra agendar, ou num card pra editar.</p>
      </CardHeader>
      <CardContent>
        <div className="border rounded-lg overflow-hidden">
          <div className="grid grid-cols-7 bg-muted">
            {WEEKDAYS.map((day) => (
              <div key={day} className="p-2 text-center text-sm font-medium border-r last:border-r-0">{day}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day, idx) => {
              const iso = day.date ? toIsoDate(day.date) : null;
              const dayMeetings = iso ? meetingsByDay.get(iso) || [] : [];
              return (
                <div
                  key={idx}
                  className={cn(
                    'min-h-[110px] border-r border-b last:border-r-0 p-2 group',
                    day.date === null && 'bg-muted/30',
                    day.date && isToday(day.date) && 'bg-primary/5 ring-2 ring-primary ring-inset',
                  )}
                >
                  {day.date && (
                    <div className="h-full flex flex-col">
                      <div className="flex items-center justify-between mb-1">
                        <span className={cn('text-sm font-medium', isToday(day.date) && 'text-primary')}>{day.date.getDate()}</span>
                        {dayMeetings.length > 0 && (
                          <NovaReuniaoDoDia
                            clients={clients}
                            onEscolher={(c) => onNovaReuniao(c, iso!)}
                            title="Agendar outra reunião neste dia"
                            className="text-muted-foreground/50 hover:text-primary transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </NovaReuniaoDoDia>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayMeetings.map((m) => {
                          const client = clientById.get(m.client_id);
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => client && onEditarReuniao(client, m)}
                              className="w-full text-left text-xs rounded px-1.5 py-1 bg-primary/10 hover:bg-primary/20 truncate flex items-center gap-1"
                            >
                              {m.scheduled_time && <span className="font-medium shrink-0">{m.scheduled_time.slice(0, 5)}</span>}
                              <span className="truncate">{client?.name || '—'}</span>
                              {m.meet_link && <Video className="h-3 w-3 shrink-0 text-primary" />}
                              {m.sync_error && <AlertTriangle className="h-3 w-3 shrink-0 text-destructive" />}
                            </button>
                          );
                        })}
                      </div>
                      {dayMeetings.length === 0 && (
                        <NovaReuniaoDoDia
                          clients={clients}
                          onEscolher={(c) => onNovaReuniao(c, iso!)}
                          title="Agendar reunião neste dia"
                          className="flex-1 w-full flex items-start justify-center text-muted-foreground/30 hover:text-primary transition-colors"
                        >
                          <Plus className="h-4 w-4 mt-2" />
                        </NovaReuniaoDoDia>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <p className="text-xs text-muted-foreground mt-2 flex items-center gap-3">
          <span className="inline-flex items-center gap-1"><Video className="h-3 w-3 text-primary" />com link do Meet</span>
          <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3 text-destructive" />não sincronizou com o Google</span>
        </p>
      </CardContent>
    </Card>
  );
}

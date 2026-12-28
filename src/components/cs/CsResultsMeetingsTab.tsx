import { Fragment, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ChevronDown, ChevronLeft, ChevronRight, Users as UsersIcon, Plus, Trash2, Video, AlertTriangle, List, CalendarDays } from 'lucide-react';
import type { AgencyClient } from '@/types/agency-client';
import type { AgencyStaff } from '@/hooks/useAgencyStaff';
import { useCsResultsMeetings, type CsResultsMeeting } from '@/hooks/useCsResultsMeetings';
import { CsResultsMeetingsCalendar } from './CsResultsMeetingsCalendar';

const todayStr = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');

const HeldBadge = ({ held }: { held: boolean | null }) =>
  held == null ? (
    <Badge variant="outline">Agendada</Badge>
  ) : held ? (
    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">Realizada</Badge>
  ) : (
    <Badge className="bg-destructive/15 text-destructive border-destructive/30">Não realizada</Badge>
  );

type FormState = {
  scheduled_date: string; scheduled_time: string; duration_minutes: string;
  held: string; participant_staff_ids: string[]; client_emails: string; organizer_staff_id: string; notes: string;
};

export function CsResultsMeetingsTab({ clients, staff }: { clients: AgencyClient[]; staff: AgencyStaff[] }) {
  const { meetings, createMeeting, updateMeeting, deleteMeeting, retrySync } = useCsResultsMeetings();
  const [view, setView] = useState<'lista' | 'calendario'>('lista');
  const [search, setSearch] = useState('');
  const [statsMonth, setStatsMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dialogClient, setDialogClient] = useState<AgencyClient | null>(null);
  const [editingMeeting, setEditingMeeting] = useState<CsResultsMeeting | null>(null);
  const [form, setForm] = useState<FormState>({
    scheduled_date: todayStr(), scheduled_time: '', duration_minutes: '60',
    held: 'pending', participant_staff_ids: [], client_emails: '', organizer_staff_id: '', notes: '',
  });

  const active = useMemo(() => clients.filter((c) => c.status === 'ativo'), [clients]);
  const activeStaff = useMemo(() => staff.filter((s) => s.is_active), [staff]);
  // Só quem tem e-mail @example.com pode organizar o convite (a conta de
  // serviço só age como contas do Workspace, por isso nem todo staff serve).
  const staffComDominio = useMemo(() => activeStaff.filter((s) => s.email.toLowerCase().endsWith('@example.com')), [activeStaff]);
  const staffName = (id: string) => activeStaff.find((s) => s.id === id)?.name || staff.find((s) => s.id === id)?.name || '—';

  const meetingsByClient = useMemo(() => {
    const m = new Map<string, CsResultsMeeting[]>();
    meetings.forEach((mt) => {
      const arr = m.get(mt.client_id) || [];
      arr.push(mt);
      m.set(mt.client_id, arr);
    });
    return m;
  }, [meetings]);

  const filtered = active
    .filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const monthLabel = new Date(statsMonth + '-01T00:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const shiftMonth = (delta: number) => {
    const [y, m] = statsMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setStatsMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const monthStats = useMemo(() => {
    const inMonth = meetings.filter((m) => m.scheduled_date.slice(0, 7) === statsMonth);
    return {
      total: inMonth.length,
      held: inMonth.filter((m) => m.held === true).length,
      notHeld: inMonth.filter((m) => m.held === false).length,
      pending: inMonth.filter((m) => m.held == null).length,
    };
  }, [meetings, statsMonth]);

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const openNew = (client: AgencyClient, dataSugerida?: string) => {
    setDialogClient(client);
    setEditingMeeting(null);
    const suggested = [client.sm_responsible_id, client.tp_responsible_id].filter(Boolean) as string[];
    setForm({
      scheduled_date: dataSugerida || todayStr(), scheduled_time: '', duration_minutes: '60',
      held: 'pending', participant_staff_ids: suggested, client_emails: '',
      organizer_staff_id: client.cs_responsible_id || '', notes: '',
    });
  };

  const openEdit = (client: AgencyClient, meeting: CsResultsMeeting) => {
    setDialogClient(client);
    setEditingMeeting(meeting);
    setForm({
      scheduled_date: meeting.scheduled_date,
      scheduled_time: meeting.scheduled_time ? meeting.scheduled_time.slice(0, 5) : '',
      duration_minutes: String(meeting.duration_minutes || 60),
      held: meeting.held == null ? 'pending' : meeting.held ? 'sim' : 'nao',
      participant_staff_ids: meeting.participant_staff_ids,
      client_emails: (meeting.client_emails || []).join(', '),
      organizer_staff_id: meeting.organizer_staff_id || client.cs_responsible_id || '',
      notes: meeting.notes || '',
    });
  };

  const toggleParticipant = (id: string) =>
    setForm((f) => ({
      ...f,
      participant_staff_ids: f.participant_staff_ids.includes(id)
        ? f.participant_staff_ids.filter((x) => x !== id)
        : [...f.participant_staff_ids, id],
    }));

  const submit = () => {
    if (!dialogClient) return;
    const held = form.held === 'pending' ? null : form.held === 'sim';
    const clientEmails = form.client_emails.split(',').map((e) => e.trim()).filter(Boolean);
    const payload = {
      client_id: dialogClient.id,
      account_id: dialogClient.account_id,
      scheduled_date: form.scheduled_date,
      scheduled_time: form.scheduled_time || null,
      duration_minutes: Number(form.duration_minutes) || 60,
      held,
      participant_staff_ids: form.participant_staff_ids,
      client_emails: clientEmails,
      organizer_staff_id: form.organizer_staff_id || null,
      notes: form.notes.trim() || null,
    };
    if (editingMeeting) {
      updateMeeting.mutate({ id: editingMeeting.id, ...payload }, { onSuccess: () => setDialogClient(null) });
    } else {
      createMeeting.mutate(payload, { onSuccess: () => setDialogClient(null) });
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Reuniões no mês</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 mb-3">
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="text-sm font-medium capitalize w-40 text-center">{monthLabel}</span>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => shiftMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <div className="text-2xl font-bold">{monthStats.total}</div>
              <p className="text-xs text-muted-foreground">Reuniões registradas</p>
            </div>
            <div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{monthStats.held}</div>
              <p className="text-xs text-muted-foreground">Realizadas</p>
            </div>
            <div>
              <div className="text-2xl font-bold text-destructive">{monthStats.notHeld}</div>
              <p className="text-xs text-muted-foreground">Não realizadas</p>
            </div>
            <div>
              <div className="text-2xl font-bold text-muted-foreground">{monthStats.pending}</div>
              <p className="text-xs text-muted-foreground">Agendadas</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as 'lista' | 'calendario')} className="gap-0 border rounded-md overflow-hidden">
          <ToggleGroupItem value="lista" aria-label="Lista" className="gap-1.5 px-3 rounded-none"><List className="h-4 w-4" />Lista</ToggleGroupItem>
          <ToggleGroupItem value="calendario" aria-label="Calendário" className="gap-1.5 px-3 rounded-none"><CalendarDays className="h-4 w-4" />Calendário</ToggleGroupItem>
        </ToggleGroup>
      </div>

      {view === 'calendario' ? (
        <CsResultsMeetingsCalendar
          clients={active}
          meetings={meetings}
          onNovaReuniao={(client, data) => openNew(client, data)}
          onEditarReuniao={(client, meeting) => openEdit(client, meeting)}
        />
      ) : (
      <Card>
        <CardHeader className="pb-2 flex-row items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2"><UsersIcon className="h-4 w-4" />Reuniões de apresentação de resultados</CardTitle>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente..." className="w-56" />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Cliente</TableHead>
                <TableHead>Última reunião</TableHead>
                <TableHead>Participantes</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => {
                const history = (meetingsByClient.get(c.id) || []).sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date));
                const last = history[0];
                const isOpen = expanded.has(c.id);
                return (
                  <Fragment key={c.id}>
                    <TableRow>
                      <TableCell>
                        {history.length > 0 && (
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => toggleExpand(c.id)}>
                            {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell>
                        {last ? (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{fmt(last.scheduled_date)}{last.scheduled_time ? ` ${last.scheduled_time.slice(0, 5)}` : ''}</span>
                            <HeldBadge held={last.held} />
                            {last.meet_link && (
                              <a href={last.meet_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1 text-xs">
                                <Video className="h-3 w-3" />Meet
                              </a>
                            )}
                            {last.sync_error && <AlertTriangle className="h-3.5 w-3.5 text-destructive" />}
                          </div>
                        ) : '—'}
                      </TableCell>
                      <TableCell>
                        {last && last.participant_staff_ids.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {last.participant_staff_ids.map((id) => <Badge key={id} variant="secondary">{staffName(id)}</Badge>)}
                          </div>
                        ) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => openNew(c)}>
                          <Plus className="h-3.5 w-3.5 mr-1" />Registrar reunião
                        </Button>
                      </TableCell>
                    </TableRow>
                    {isOpen && history.length > 0 && (
                      <TableRow>
                        <TableCell />
                        <TableCell colSpan={4} className="bg-muted/30">
                          <div className="space-y-1 py-1">
                            {history.map((h) => (
                              <div key={h.id} className="flex items-center justify-between gap-2 text-sm py-1 border-b last:border-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-muted-foreground">{fmt(h.scheduled_date)}{h.scheduled_time ? ` ${h.scheduled_time.slice(0, 5)}` : ''}</span>
                                  <HeldBadge held={h.held} />
                                  {h.participant_staff_ids.map((id) => <Badge key={id} variant="secondary">{staffName(id)}</Badge>)}
                                  {h.meet_link && (
                                    <a href={h.meet_link} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1 text-xs">
                                      <Video className="h-3 w-3" />Meet
                                    </a>
                                  )}
                                  {h.sync_error && (
                                    <span className="inline-flex items-center gap-1 text-xs text-destructive" title={h.sync_error}>
                                      <AlertTriangle className="h-3.5 w-3.5" />Google não sincronizou
                                      <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => retrySync.mutate(h)} disabled={retrySync.isPending}>Tentar de novo</Button>
                                    </span>
                                  )}
                                  {h.notes && <span className="text-muted-foreground">— {h.notes}</span>}
                                </div>
                                <div className="flex gap-1 shrink-0">
                                  <Button variant="ghost" size="sm" onClick={() => openEdit(c, h)}>Editar</Button>
                                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteMeeting.mutate(h.id)}>
                                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      )}

      <Dialog open={!!dialogClient} onOpenChange={(o) => !o && setDialogClient(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingMeeting ? 'Editar reunião' : 'Registrar reunião'} — {dialogClient?.name}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data da reunião</Label>
                <Input type="date" value={form.scheduled_date} onChange={(e) => setForm((f) => ({ ...f, scheduled_date: e.target.value }))} />
              </div>
              <div>
                <Label>Horário (opcional)</Label>
                <Input type="time" value={form.scheduled_time} onChange={(e) => setForm((f) => ({ ...f, scheduled_time: e.target.value }))} />
              </div>
            </div>
            {form.scheduled_time && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Duração (min)</Label>
                    <Input type="number" min={15} step={15} value={form.duration_minutes} onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))} />
                  </div>
                  <div>
                    <Label>Organizador do convite</Label>
                    <Select value={form.organizer_staff_id} onValueChange={(v) => setForm((f) => ({ ...f, organizer_staff_id: v }))}>
                      <SelectTrigger><SelectValue placeholder="Quem organiza" /></SelectTrigger>
                      <SelectContent>
                        {staffComDominio.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {staffComDominio.length === 0 && (
                      <p className="text-xs text-destructive mt-1">Nenhum funcionário ativo tem e-mail @example.com cadastrado.</p>
                    )}
                    {staffComDominio.length > 0 && form.organizer_staff_id && !staffComDominio.some((s) => s.id === form.organizer_staff_id) && (
                      <p className="text-xs text-destructive mt-1">O organizador salvo não tem e-mail @example.com — escolha outro aqui pra gerar o convite.</p>
                    )}
                  </div>
                </div>
                <div>
                  <Label>E-mails do cliente (separados por vírgula)</Label>
                  <Input value={form.client_emails} onChange={(e) => setForm((f) => ({ ...f, client_emails: e.target.value }))} placeholder="contato@cliente.com, socio@cliente.com" />
                  <p className="text-xs text-muted-foreground mt-1">Um evento com link do Meet é criado no Google Calendar e o convite é enviado por e-mail pra equipe e pra esses e-mails.</p>
                </div>
              </>
            )}
            <div>
              <Label>Foi realizada?</Label>
              <Select value={form.held} onValueChange={(v) => setForm((f) => ({ ...f, held: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Agendada (ainda não realizada)</SelectItem>
                  <SelectItem value="sim">Sim, foi realizada</SelectItem>
                  <SelectItem value="nao">Não foi realizada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Participantes (ideal: social media, CS e gestor de tráfego)</Label>
              <div className="grid grid-cols-2 gap-2 mt-1 max-h-40 overflow-y-auto border rounded-md p-2">
                {activeStaff.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.participant_staff_ids.includes(s.id)} onCheckedChange={() => toggleParticipant(s.id)} />
                    {s.name}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter className={editingMeeting ? 'sm:justify-between' : undefined}>
            {editingMeeting && (
              <Button
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  deleteMeeting.mutate(editingMeeting.id, { onSuccess: () => setDialogClient(null) });
                }}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />Excluir reunião
              </Button>
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setDialogClient(null)}>Cancelar</Button>
              <Button onClick={submit}>Salvar</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

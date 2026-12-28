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
import { ChevronDown, ChevronLeft, ChevronRight, Phone, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AgencyClient } from '@/types/agency-client';
import { useCsFollowupCalls, type CsFollowupCall } from '@/hooks/useCsFollowupCalls';

const todayStr = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, days: number) => {
  const dt = new Date(d + 'T00:00:00');
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
};
const fmt = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');

const CADENCE_OPTIONS = [
  { value: 'none', label: 'Não definida' },
  { value: '15', label: 'A cada 15 dias' },
  { value: '30', label: 'A cada 30 dias' },
];

const ContactBadge = ({ contactMade }: { contactMade: boolean | null }) =>
  contactMade == null ? (
    <Badge variant="outline">Agendada</Badge>
  ) : contactMade ? (
    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30">Contato feito</Badge>
  ) : (
    <Badge className="bg-destructive/15 text-destructive border-destructive/30">Sem contato</Badge>
  );

export function CsFollowupCallsTab({ clients }: { clients: AgencyClient[] }) {
  const { calls, createCall, updateCall, deleteCall, updateCadence } = useCsFollowupCalls();
  const [search, setSearch] = useState('');
  const [statsMonth, setStatsMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dialogClient, setDialogClient] = useState<AgencyClient | null>(null);
  const [editingCall, setEditingCall] = useState<CsFollowupCall | null>(null);
  const [form, setForm] = useState<{ scheduled_date: string; contact_made: string; notes: string }>({
    scheduled_date: todayStr(),
    contact_made: 'pending',
    notes: '',
  });

  const active = useMemo(() => clients.filter((c) => c.status === 'ativo'), [clients]);

  const callsByClient = useMemo(() => {
    const m = new Map<string, CsFollowupCall[]>();
    calls.forEach((c) => {
      const arr = m.get(c.client_id) || [];
      arr.push(c);
      m.set(c.client_id, arr);
    });
    return m;
  }, [calls]);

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
    const inMonth = calls.filter((c) => c.scheduled_date.slice(0, 7) === statsMonth);
    return {
      total: inMonth.length,
      contactMade: inMonth.filter((c) => c.contact_made === true).length,
      noContact: inMonth.filter((c) => c.contact_made === false).length,
      pending: inMonth.filter((c) => c.contact_made == null).length,
    };
  }, [calls, statsMonth]);

  const toggleExpand = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const openNew = (client: AgencyClient) => {
    setDialogClient(client);
    setEditingCall(null);
    setForm({ scheduled_date: todayStr(), contact_made: 'pending', notes: '' });
  };

  const openEdit = (client: AgencyClient, call: CsFollowupCall) => {
    setDialogClient(client);
    setEditingCall(call);
    setForm({
      scheduled_date: call.scheduled_date,
      contact_made: call.contact_made == null ? 'pending' : call.contact_made ? 'sim' : 'nao',
      notes: call.notes || '',
    });
  };

  const submit = () => {
    if (!dialogClient) return;
    const contact_made = form.contact_made === 'pending' ? null : form.contact_made === 'sim';
    const payload = {
      client_id: dialogClient.id,
      account_id: dialogClient.account_id,
      scheduled_date: form.scheduled_date,
      contact_made,
      notes: form.notes.trim() || null,
    };
    if (editingCall) {
      updateCall.mutate({ id: editingCall.id, ...payload }, { onSuccess: () => setDialogClient(null) });
    } else {
      createCall.mutate(payload, { onSuccess: () => setDialogClient(null) });
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Ligações no mês</CardTitle>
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
              <p className="text-xs text-muted-foreground">Ligações registradas</p>
            </div>
            <div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{monthStats.contactMade}</div>
              <p className="text-xs text-muted-foreground">Contato feito</p>
            </div>
            <div>
              <div className="text-2xl font-bold text-destructive">{monthStats.noContact}</div>
              <p className="text-xs text-muted-foreground">Sem contato</p>
            </div>
            <div>
              <div className="text-2xl font-bold text-muted-foreground">{monthStats.pending}</div>
              <p className="text-xs text-muted-foreground">Agendadas</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2 flex-row items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2"><Phone className="h-4 w-4" />Ligações de acompanhamento</CardTitle>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente..." className="w-56" />
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Cliente</TableHead>
                <TableHead>Cadência</TableHead>
                <TableHead>Última ligação</TableHead>
                <TableHead>Próxima ligação</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => {
                const history = (callsByClient.get(c.id) || []).sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date));
                const last = history[0];
                const cadence = c.cs_call_cadence_days ?? null;
                const next = last && cadence ? addDays(last.scheduled_date, cadence) : null;
                const overdue = !!next && next <= todayStr();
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
                        <Select
                          value={cadence ? String(cadence) : 'none'}
                          onValueChange={(v) => updateCadence.mutate({ clientId: c.id, days: v === 'none' ? null : Number(v) })}
                        >
                          <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {CADENCE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        {last ? (
                          <div className="flex items-center gap-2">
                            <span>{fmt(last.scheduled_date)}</span>
                            <ContactBadge contactMade={last.contact_made} />
                          </div>
                        ) : '—'}
                      </TableCell>
                      <TableCell>
                        {next ? (
                          <span className={cn(overdue && 'text-destructive font-medium')}>{fmt(next)}{overdue && ' (atrasada)'}</span>
                        ) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => openNew(c)}>
                          <Plus className="h-3.5 w-3.5 mr-1" />Registrar ligação
                        </Button>
                      </TableCell>
                    </TableRow>
                    {isOpen && history.length > 0 && (
                      <TableRow>
                        <TableCell />
                        <TableCell colSpan={5} className="bg-muted/30">
                          <div className="space-y-1 py-1">
                            {history.map((h) => (
                              <div key={h.id} className="flex items-center justify-between gap-2 text-sm py-1 border-b last:border-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-muted-foreground">{fmt(h.scheduled_date)}</span>
                                  <ContactBadge contactMade={h.contact_made} />
                                  {h.notes && <span className="text-muted-foreground">— {h.notes}</span>}
                                </div>
                                <div className="flex gap-1">
                                  <Button variant="ghost" size="sm" onClick={() => openEdit(c, h)}>Editar</Button>
                                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => deleteCall.mutate(h.id)}>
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

      <Dialog open={!!dialogClient} onOpenChange={(o) => !o && setDialogClient(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingCall ? 'Editar ligação' : 'Registrar ligação'} — {dialogClient?.name}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Data da ligação</Label>
              <Input type="date" value={form.scheduled_date} onChange={(e) => setForm((f) => ({ ...f, scheduled_date: e.target.value }))} />
            </div>
            <div>
              <Label>Conseguiu contato?</Label>
              <Select value={form.contact_made} onValueChange={(v) => setForm((f) => ({ ...f, contact_made: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Agendada (ainda não realizada)</SelectItem>
                  <SelectItem value="sim">Sim, conseguiu contato</SelectItem>
                  <SelectItem value="nao">Não conseguiu contato</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Observações</Label>
              <Textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogClient(null)}>Cancelar</Button>
            <Button onClick={submit}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

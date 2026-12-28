import { useMemo, useState } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, TrendingUp, TrendingDown, ArrowRightCircle } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import {
  ACTIVITY_KINDS, ACTIVITY_LABELS, ACTIVITY_COLORS, ActivityKind,
  CommercialActivity, useCommercialActivities, useDeleteActivity,
} from '@/hooks/useCommercialActivities';
import { useAgencyStaff } from '@/hooks/useAgencyStaff';
import { ActivityFormDialog, ActivityPrefill } from '@/components/atividade/ActivityFormDialog';
import { AgentInstructionsPanel } from '@/components/atividade/AgentInstructionsPanel';

function startOfWeek(d: Date) {
  const x = new Date(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const NEXT_KIND: Partial<Record<ActivityKind, ActivityKind>> = {
  indicacao_recebida: 'reuniao_agendada',
  reuniao_agendada: 'reuniao_realizada',
  reuniao_realizada: 'contrato_fechado_indicacao',
  reuniao_lead_anuncio: 'reuniao_realizada',
  reuniao_lead_organico: 'reuniao_realizada',
  reuniao_lead_indicacao: 'reuniao_realizada',
  reuniao_lead_social_selling: 'reuniao_realizada',
  social_selling: 'reuniao_agendada',
  follow_up: 'reuniao_agendada',
};

const ptDay = (d: Date) => d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });

export default function AdminAtividadeComercial() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CommercialActivity | null>(null);
  const [prefill, setPrefill] = useState<ActivityPrefill | null>(null);

  const advanceActivity = (a: CommercialActivity) => {
    setEditing(null);
    setPrefill({
      kind: NEXT_KIND[a.kind] || a.kind,
      client_name: a.client_name || a.referred_name || null,
      referrer_name: a.referrer_name || null,
      referred_name: a.referred_name || null,
      staff_id: a.staff_id,
    });
    setFormOpen(true);
  };

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart); d.setDate(d.getDate() + 6); return d;
  }, [weekStart]);
  const prevStart = useMemo(() => { const d = new Date(weekStart); d.setDate(d.getDate() - 7); return d; }, [weekStart]);
  const prevEnd = useMemo(() => { const d = new Date(weekStart); d.setDate(d.getDate() - 1); return d; }, [weekStart]);

  const { staff } = useAgencyStaff();
  const { data: activities = [], isLoading } = useCommercialActivities(fmt(weekStart), fmt(weekEnd), staffFilter === 'all' ? undefined : staffFilter);
  const { data: prevActivities = [] } = useCommercialActivities(fmt(prevStart), fmt(prevEnd), staffFilter === 'all' ? undefined : staffFilter);
  const del = useDeleteActivity();

  const totals = useMemo(() => {
    const acc: Record<ActivityKind, number> = Object.fromEntries(ACTIVITY_KINDS.map((k) => [k, 0])) as never;
    activities.forEach((a) => { acc[a.kind] += a.quantity; });
    return acc;
  }, [activities]);

  const prevTotals = useMemo(() => {
    const acc: Record<ActivityKind, number> = Object.fromEntries(ACTIVITY_KINDS.map((k) => [k, 0])) as never;
    prevActivities.forEach((a) => { acc[a.kind] += a.quantity; });
    return acc;
  }, [prevActivities]);

  const chartData = useMemo(() => {
    const days: any[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart); d.setDate(d.getDate() + i);
      const dateStr = fmt(d);
      const row: any = { day: d.toLocaleDateString('pt-BR', { weekday: 'short' }) };
      ACTIVITY_KINDS.forEach((k) => row[k] = 0);
      activities.filter((a) => a.activity_date === dateStr).forEach((a) => { row[a.kind] += a.quantity; });
      days.push(row);
    }
    return days;
  }, [activities, weekStart]);

  const dailyTable = useMemo(() => {
    const rows: { date: string; label: string; counts: Record<ActivityKind, number>; total: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart); d.setDate(d.getDate() + i);
      const dateStr = fmt(d);
      const counts = Object.fromEntries(ACTIVITY_KINDS.map((k) => [k, 0])) as Record<ActivityKind, number>;
      let total = 0;
      activities.filter((a) => a.activity_date === dateStr).forEach((a) => { counts[a.kind] += a.quantity; total += a.quantity; });
      rows.push({ date: dateStr, label: ptDay(d), counts, total });
    }
    return rows;
  }, [activities, weekStart]);

  const topReferrers = useMemo(() => {
    const map = new Map<string, number>();
    activities.filter((a) => a.kind === 'indicacao_recebida' && a.referrer_name).forEach((a) => {
      map.set(a.referrer_name!, (map.get(a.referrer_name!) || 0) + a.quantity);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [activities]);

  const closedContracts = useMemo(() =>
    activities.filter((a) => a.kind === 'contrato_fechado_indicacao'), [activities]);

  const totalContractValue = closedContracts.reduce((s, a) => s + (Number(a.contract_value) || 0), 0);

  const shiftWeek = (delta: number) => {
    const d = new Date(weekStart); d.setDate(d.getDate() + delta * 7); setWeekStart(d);
  };

  return (
    <AdminLayout>
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Atividade Comercial</h1>
            <p className="text-sm text-muted-foreground">Indicações, reuniões, follow-ups, social selling e contratos por semana.</p>
          </div>
          <Button onClick={() => { setEditing(null); setPrefill(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4 mr-1" /> Novo lançamento
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="icon" onClick={() => shiftWeek(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="text-sm font-medium">
            Semana de {weekStart.toLocaleDateString('pt-BR')} até {weekEnd.toLocaleDateString('pt-BR')}
          </div>
          <Button variant="outline" size="icon" onClick={() => shiftWeek(1)}><ChevronRight className="h-4 w-4" /></Button>
          <Button variant="ghost" size="sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>Hoje</Button>
          <div className="ml-auto flex items-center gap-2">
            <Select value={staffFilter} onValueChange={setStaffFilter}>
              <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os responsáveis</SelectItem>
                {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          {ACTIVITY_KINDS.map((k) => {
            const cur = totals[k]; const prev = prevTotals[k];
            const delta = cur - prev;
            return (
              <Card key={k}>
                <CardContent className="p-4">
                  <div className="text-xs text-muted-foreground line-clamp-2 h-8">{ACTIVITY_LABELS[k]}</div>
                  <div className="text-2xl font-bold mt-1" style={{ color: ACTIVITY_COLORS[k] }}>{cur}</div>
                  <div className={`text-xs flex items-center gap-1 mt-1 ${delta > 0 ? 'text-green-600' : delta < 0 ? 'text-red-600' : 'text-muted-foreground'}`}>
                    {delta > 0 ? <TrendingUp className="h-3 w-3" /> : delta < 0 ? <TrendingDown className="h-3 w-3" /> : null}
                    {delta > 0 ? '+' : ''}{delta} vs. semana anterior
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Chart + Top referrers */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="text-base">Atividade por dia</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData}>
                  <XAxis dataKey="day" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  {ACTIVITY_KINDS.map((k) => (
                    <Bar key={k} dataKey={k} stackId="a" fill={ACTIVITY_COLORS[k]} name={ACTIVITY_LABELS[k]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Top indicadores</CardTitle></CardHeader>
            <CardContent>
              {topReferrers.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sem indicações nessa semana.</p>
              ) : (
                <ul className="space-y-2">
                  {topReferrers.map(([name, qty], i) => (
                    <li key={name} className="flex items-center justify-between text-sm">
                      <span><Badge variant="outline" className="mr-2">{i + 1}</Badge>{name}</span>
                      <span className="font-semibold">{qty}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Contratos fechados */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span>Contratos fechados via indicação</span>
              <span className="text-sm font-normal text-muted-foreground">
                Total: <span className="font-bold text-green-600">R$ {totalContractValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {closedContracts.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum contrato fechado por indicação nessa semana.</p>
            ) : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Data</TableHead><TableHead>Cliente</TableHead><TableHead>Indicado por</TableHead><TableHead>Responsável</TableHead><TableHead className="text-right">Valor</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {closedContracts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>{new Date(c.activity_date + 'T00:00:00').toLocaleDateString('pt-BR')}</TableCell>
                      <TableCell>{c.client_name || '—'}</TableCell>
                      <TableCell>{c.referrer_name || '—'}</TableCell>
                      <TableCell>{c.staff?.name || '—'}</TableCell>
                      <TableCell className="text-right font-medium">R$ {(Number(c.contract_value) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Tabela diária */}
        <Card>
          <CardHeader><CardTitle className="text-base">Tabela diária</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dia</TableHead>
                  {ACTIVITY_KINDS.map((k) => <TableHead key={k} className="text-center text-xs">{ACTIVITY_LABELS[k]}</TableHead>)}
                  <TableHead className="text-center">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyTable.map((r) => (
                  <TableRow key={r.date}>
                    <TableCell className="font-medium">{r.label}</TableCell>
                    {ACTIVITY_KINDS.map((k) => <TableCell key={k} className="text-center">{r.counts[k] || '—'}</TableCell>)}
                    <TableCell className="text-center font-bold">{r.total || '—'}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/30">
                  <TableCell className="font-bold">Total semana</TableCell>
                  {ACTIVITY_KINDS.map((k) => <TableCell key={k} className="text-center font-bold" style={{ color: ACTIVITY_COLORS[k] }}>{totals[k]}</TableCell>)}
                  <TableCell className="text-center font-bold">
                    {Object.values(totals).reduce((s, v) => s + v, 0)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Lista detalhada */}
        <Card>
          <CardHeader><CardTitle className="text-base">Lançamentos da semana</CardTitle></CardHeader>
          <CardContent className="overflow-x-auto">
            {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p> : activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum lançamento.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead><TableHead>Tipo</TableHead><TableHead>Qtd</TableHead>
                    <TableHead>Responsável</TableHead><TableHead>Detalhes</TableHead>
                    <TableHead>Fonte</TableHead><TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activities.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{new Date(a.activity_date + 'T00:00:00').toLocaleDateString('pt-BR')}</TableCell>
                      <TableCell>
                        <Badge variant="outline" style={{ borderColor: ACTIVITY_COLORS[a.kind], color: ACTIVITY_COLORS[a.kind] }}>
                          {ACTIVITY_LABELS[a.kind]}
                        </Badge>
                      </TableCell>
                      <TableCell>{a.quantity}</TableCell>
                      <TableCell>{a.staff?.name || '—'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs">
                        {[
                          a.referrer_name && `Indicador: ${a.referrer_name}`,
                          a.referred_name && `Indicado: ${a.referred_name}`,
                          a.client_name && `Cliente: ${a.client_name}`,
                          a.contract_value && `Valor: R$ ${Number(a.contract_value).toLocaleString('pt-BR')}`,
                          a.notes,
                        ].filter(Boolean).join(' • ') || '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={a.source === 'whatsapp_agent' ? 'default' : 'secondary'} className="text-xs">
                          {a.source === 'whatsapp_agent' ? '🤖 Agente' : 'App'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" title="Avançar etapa (novo lançamento)" onClick={() => advanceActivity(a)}>
                          <ArrowRightCircle className="h-4 w-4 text-primary" />
                        </Button>
                        <Button variant="ghost" size="icon" title="Editar" onClick={() => { setEditing(a); setPrefill(null); setFormOpen(true); }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
                              <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => del.mutate(a.id)}>Excluir</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <AgentInstructionsPanel />

        <ActivityFormDialog open={formOpen} onOpenChange={setFormOpen} staff={staff} initial={editing} prefill={prefill} />
      </div>
    </AdminLayout>
  );
}

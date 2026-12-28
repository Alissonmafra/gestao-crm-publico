import { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingDown, Users, DollarSign, Clock, Download, Pencil, Trash2, Plus } from 'lucide-react';
import { useAgencyAdminAccess } from '@/hooks/useAgencyAdminAccess';
import {
  useCsChurn,
  useChurnAnalytics,
  CHURN_REASONS,
  reasonLabel,
  monthStart,
  monthsBetween,
  type CsChurnRecord,
  type ChurnReason,
} from '@/hooks/useCsChurn';
import { useAgencyClients } from '@/hooks/useAgencyClients';
import { useAgencyStaff } from '@/hooks/useAgencyStaff';
import { useCsFollowupCalls } from '@/hooks/useCsFollowupCalls';
import { PriorizacaoTab } from '@/components/cs/PriorizacaoTab';
import { CsFollowupCallsTab } from '@/components/cs/CsFollowupCallsTab';
import { CsResultsMeetingsTab } from '@/components/cs/CsResultsMeetingsTab';
import { clientEntryDate } from '@/lib/clientEntryDate';
import { useClientMovement } from '@/hooks/useClientMovement';
import { useCsMetrics, METRIC_FIELDS, type CsMonthlyMetric } from '@/hooks/useCsMetrics';

const fmtMoney = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

const fmtMonth = (m: string | null) => {
  if (!m) return '—';
  const d = new Date(m + 'T00:00:00');
  return d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' });
};

const fmtDate = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '—');

const csvEscape = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default function AdminCsSucessoCliente() {
  const { canSeeFinance, canManage } = useAgencyAdminAccess();
  const { records, isLoading, updateRecord, deleteRecord, createRecord } = useCsChurn();
  const { metrics, upsertMetric } = useCsMetrics();
  const { calls } = useCsFollowupCalls();

  const [windowMonths, setWindowMonths] = useState(12);
  const analytics = useChurnAnalytics(records, windowMonths);

  const [search, setSearch] = useState('');
  const [reasonFilter, setReasonFilter] = useState('all');
  const [editing, setEditing] = useState<CsChurnRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [metricsEdit, setMetricsEdit] = useState<CsMonthlyMetric | null>(null);
  const [metricsForm, setMetricsForm] = useState<Record<string, string>>({});
  const { months: movementMonths } = useClientMovement();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      const okReason = reasonFilter === 'all' || r.reason === reasonFilter;
      const okSearch = !q || r.client_name.toLowerCase().includes(q);
      return okReason && okSearch;
    });
  }, [records, search, reasonFilter]);

  const churnByMonthMap = useMemo(() => {
    const m = new Map<string, { count: number; value: number }>();
    records.forEach((r) => {
      const cur = m.get(r.churn_month) || { count: 0, value: 0 };
      cur.count += 1;
      cur.value += r.monthly_value || 0;
      m.set(r.churn_month, cur);
    });
    return m;
  }, [records]);

  const movementByKey = useMemo(
    () => new Map(movementMonths.map((mv) => [mv.key, mv])),
    [movementMonths]
  );

  // Ligações agendadas/realizadas por mês (aba "Ligações") — alimenta as colunas
  // Calls / % calls da tela de Métricas mensais automaticamente.
  const callsByMonth = useMemo(() => {
    const map = new Map<string, { total: number; delivered: number; pct: number }>();
    calls.forEach((c) => {
      const k = c.scheduled_date.slice(0, 7);
      const cur = map.get(k) || { total: 0, delivered: 0, pct: 0 };
      cur.total += 1;
      if (c.contact_made === true) cur.delivered += 1;
      map.set(k, cur);
    });
    map.forEach((v) => {
      v.pct = v.total ? Math.round((v.delivered / v.total) * 1000) / 10 : 0;
    });
    return map;
  }, [calls]);

  const movementKpis = useMemo(() => {
    const now = new Date();
    const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const sorted = [...movementMonths].filter((m) => m.key <= curKey).sort((a, b) => a.key.localeCompare(b.key));
    const win = sorted.slice(-windowMonths);
    const cur = sorted.find((m) => m.key === curKey);
    const prev = sorted[sorted.length - 2];
    const exits = win.reduce((s, m) => s + m.exitsCount, 0);
    const value = win.reduce((s, m) => s + m.exitsValue, 0);
    const wSum = win.reduce((s, m) => s + m.avgLifetime * m.exitsCount, 0);
    const base = prev?.activeAtEnd || cur?.activeAtEnd || 0;
    return {
      exitsCurrent: cur?.exitsCount ?? 0,
      valueCurrent: cur?.exitsValue ?? 0,
      exits,
      value,
      avgLifetime: exits ? wSum / exits : 0,
      rate: base ? ((cur?.exitsCount ?? 0) / base) * 100 : null,
      truncated: windowMonths > win.length,
      monthsAvailable: win.length,
    };
  }, [movementMonths, windowMonths]);
  const churnRate = movementKpis.rate;

  const entriesSeries = useMemo(
    () =>
      analytics.monthly.map((m) => {
        const mv = movementByKey.get(m.key);
        const manual = metrics.find((x) => x.month === m.key)?.entries;
        return { ...m, entradas: mv?.entriesCount ?? manual ?? 0 };
      }),
    [analytics.monthly, metrics, movementByKey],
  );

  const exportCsv = () => {
    const headers = ['Cliente', 'Mês entrada', 'Mês saída', 'Motivo', 'Detalhe', 'Meses vigentes', 'Valor mensal', 'Retenção tentada', 'Observações'];
    const rows = filtered.map((r) => [
      r.client_name,
      fmtMonth(r.entry_month),
      fmtMonth(r.churn_month),
      reasonLabel(r.reason),
      r.reason_detail || '',
      r.months_active ?? '',
      canSeeFinance ? (r.monthly_value ?? '') : '',
      r.retention_attempted ? 'Sim' : 'Não',
      r.notes || '',
    ]);
    const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cs_motivos_de_saida.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const openMetrics = (m: CsMonthlyMetric) => {
    setMetricsEdit(m);
    const f: Record<string, string> = {};
    METRIC_FIELDS.forEach(({ key }) => {
      const v = m[key];
      f[key as string] = v == null ? '' : String(v);
    });
    f.notes = m.notes || '';
    const bucket = movementMonths.find((b) => b.key === m.month.slice(0, 7));
    if (bucket) f.ltv_months = String(Math.round(bucket.avgLifetime * 10) / 10);
    setMetricsForm(f);
  };

  const saveMetrics = () => {
    if (!metricsEdit) return;
    const payload: Record<string, unknown> = { id: metricsEdit.id, month: metricsEdit.month };
    METRIC_FIELDS.forEach(({ key }) => {
      const raw = metricsForm[key as string];
      payload[key as string] = raw === '' || raw == null ? null : Number(raw);
    });
    payload.notes = metricsForm.notes?.trim() || null;
    upsertMetric.mutate(payload as any, { onSuccess: () => setMetricsEdit(null) });
  };

  const addMonth = () => {
    const d = new Date();
    const existing = new Set(metrics.map((m) => m.month));
    for (let i = 0; i < 24; i++) {
      const cand = monthStart(new Date(d.getFullYear(), d.getMonth() + i, 1));
      if (!existing.has(cand)) {
        upsertMetric.mutate({ month: cand });
        return;
      }
    }
  };

  return (
    <AdminLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">CS — Sucesso do Cliente</h1>
            <p className="text-sm text-muted-foreground">Motivos de saída dos clientes e métricas de acompanhamento</p>
          </div>
          <Select value={String(windowMonths)} onValueChange={(v) => setWindowMonths(Number(v))}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="3">Últimos 3 meses</SelectItem>
              <SelectItem value="6">Últimos 6 meses</SelectItem>
              <SelectItem value="12">Últimos 12 meses</SelectItem>
              <SelectItem value="24">Últimos 24 meses</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : (
          <Tabs defaultValue="painel">
            <TabsList>
              <TabsTrigger value="painel">Painel</TabsTrigger>
              <TabsTrigger value="historico">Histórico de saídas</TabsTrigger>
              <TabsTrigger value="metricas">Métricas mensais</TabsTrigger>
              <TabsTrigger value="priorizacao">Priorização</TabsTrigger>
              <TabsTrigger value="ligacoes">Ligações</TabsTrigger>
              <TabsTrigger value="reunioes">Reuniões de Resultados</TabsTrigger>
            </TabsList>

            <TabsContent value="priorizacao"><PriorizacaoWrapper /></TabsContent>
            <TabsContent value="ligacoes"><FollowupCallsWrapper /></TabsContent>
            <TabsContent value="reunioes"><ResultsMeetingsWrapper /></TabsContent>

            {/* PAINEL */}
            <TabsContent value="painel" className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-sm font-medium flex items-center gap-2"><TrendingDown className="h-4 w-4 text-destructive" />Saídas no mês</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{movementKpis.exitsCurrent}</div>
                    {churnRate != null && <p className="text-xs text-muted-foreground">{churnRate.toFixed(1)}% da base ativa</p>}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-sm font-medium flex items-center gap-2"><Users className="h-4 w-4" />Saídas no período</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{movementKpis.exits}</div>
                    <p className="text-xs text-muted-foreground">últimos {movementKpis.monthsAvailable} meses{movementKpis.truncated ? ' (máx. disponível)' : ''}</p>
                  </CardContent>
                </Card>
                {canSeeFinance && (
                  <Card>
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-medium flex items-center gap-2"><DollarSign className="h-4 w-4" />Valor mensal perdido</CardTitle></CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{fmtMoney(movementKpis.value)}</div>
                      <p className="text-xs text-muted-foreground">{fmtMoney(movementKpis.valueCurrent)} neste mês</p>
                    </CardContent>
                  </Card>
                )}
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-sm font-medium flex items-center gap-2"><Clock className="h-4 w-4" />Permanência média</CardTitle></CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{movementKpis.avgLifetime.toFixed(1)}</div>
                    <p className="text-xs text-muted-foreground">meses até a saída</p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Principais motivos de saída</CardTitle>
                  <CardDescription>Ranking por quantidade nos últimos {windowMonths} meses</CardDescription>
                </CardHeader>
                <CardContent className="h-80">
                  {analytics.byReason.length === 0 ? (
                    <p className="text-muted-foreground">Nenhuma saída registrada no período.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.byReason} layout="vertical" margin={{ left: 140 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis type="number" allowDecimals={false} />
                        <YAxis type="category" dataKey="label" width={200} tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Bar dataKey="count" name="Clientes" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Saídas x entradas por mês</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={entriesSeries}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="label" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="churn" name="Saídas" stroke="hsl(var(--destructive))" strokeWidth={2} />
                      <Line type="monotone" dataKey="entradas" name="Entradas" stroke="hsl(var(--primary))" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Detalhe por motivo</CardTitle></CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Motivo</TableHead>
                        <TableHead className="text-right">Clientes</TableHead>
                        <TableHead className="text-right">% do total</TableHead>
                        <TableHead className="text-right">Permanência média</TableHead>
                        {canSeeFinance && <TableHead className="text-right">Valor perdido</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {analytics.byReason.map((r) => (
                        <TableRow key={r.reason}>
                          <TableCell>{r.label}</TableCell>
                          <TableCell className="text-right">{r.count}</TableCell>
                          <TableCell className="text-right">{r.pct.toFixed(0)}%</TableCell>
                          <TableCell className="text-right">{r.avgMonths.toFixed(1)} meses</TableCell>
                          {canSeeFinance && <TableCell className="text-right">{fmtMoney(r.value)}</TableCell>}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* HISTÓRICO */}
            <TabsContent value="historico" className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Input placeholder="Buscar cliente..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-64" />
                <Select value={reasonFilter} onValueChange={setReasonFilter}>
                  <SelectTrigger className="w-64"><SelectValue placeholder="Motivo" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os motivos</SelectItem>
                    {CHURN_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button variant="outline" onClick={exportCsv}><Download className="h-4 w-4 mr-2" />Exportar CSV</Button>
                {canManage && (
                  <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4 mr-2" />Registrar saída</Button>
                )}
              </div>

              <Card>
                <CardContent className="p-0 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Entrada</TableHead>
                        <TableHead>Saída</TableHead>
                        <TableHead>Motivo</TableHead>
                        <TableHead className="text-right">Meses</TableHead>
                        {canSeeFinance && <TableHead className="text-right">Valor mensal</TableHead>}
                        <TableHead>Retenção</TableHead>
                        {canManage && <TableHead />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="font-medium">{r.client_name}</TableCell>
                          <TableCell>{fmtMonth(r.entry_month)}</TableCell>
                          <TableCell>{fmtDate(r.churn_date)}</TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <Badge variant="secondary" className="w-fit">{reasonLabel(r.reason)}</Badge>
                              {r.reason_detail && <span className="text-xs text-muted-foreground mt-1">{r.reason_detail}</span>}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">{r.months_active ?? '—'}</TableCell>
                          {canSeeFinance && <TableCell className="text-right">{r.monthly_value != null ? fmtMoney(r.monthly_value) : '—'}</TableCell>}
                          <TableCell>{r.retention_attempted ? 'Sim' : 'Não'}</TableCell>
                          {canManage && (
                            <TableCell>
                              <div className="flex gap-1">
                                <Button variant="ghost" size="icon" onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button>
                                <Button variant="ghost" size="icon" onClick={() => setDeleteId(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                              </div>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                      {filtered.length === 0 && (
                        <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-6">Nenhum registro encontrado.</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* MÉTRICAS */}
            <TabsContent value="metricas" className="space-y-4">
              <div className="flex justify-end">
                {canManage && <Button variant="outline" onClick={addMonth}><Plus className="h-4 w-4 mr-2" />Adicionar mês</Button>}
              </div>
              <Card>
                <CardContent className="p-0 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mês</TableHead>
                        <TableHead className="text-right">Ativos</TableHead>
                        <TableHead className="text-right">Fora da meta</TableHead>
                        <TableHead className="text-right">Saídas</TableHead>
                        <TableHead className="text-right">Entradas</TableHead>
                        <TableHead className="text-right">Renovações</TableHead>
                        <TableHead className="text-right">Calls</TableHead>
                        <TableHead className="text-right">% calls</TableHead>
                        <TableHead className="text-right">Inadimplentes</TableHead>
                        <TableHead className="text-right">Upsell</TableHead>
                        <TableHead className="text-right">LTV (meses)</TableHead>
                        {canSeeFinance && <TableHead className="text-right">Valor perdido</TableHead>}
                        {canManage && <TableHead />}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {metrics.map((m) => {
                        const churn = churnByMonthMap.get(m.month);
                        const mv = movementByKey.get(m.month.slice(0, 7));
                        const callsStat = callsByMonth.get(m.month.slice(0, 7));
                        return (
                          <TableRow key={m.id}>
                            <TableCell className="font-medium">{fmtMonth(m.month)}</TableCell>
                            <TableCell className="text-right">{mv?.activeAtEnd ?? m.active_clients ?? '—'}</TableCell>
                            <TableCell className="text-right">{m.off_target_clients ?? '—'}</TableCell>
                            <TableCell className="text-right">{mv?.exitsCount ?? churn?.count ?? 0}</TableCell>
                            <TableCell className="text-right">{mv?.entriesCount ?? m.entries ?? '—'}</TableCell>
                            <TableCell className="text-right">{mv?.renewalsCount ?? m.renewals ?? '—'}</TableCell>
                            <TableCell className="text-right">{callsStat?.total ?? m.clients_in_calls ?? '—'}</TableCell>
                            <TableCell className="text-right">{callsStat ? `${callsStat.pct}%` : (m.calls_delivered_pct != null ? `${m.calls_delivered_pct}%` : '—')}</TableCell>
                            <TableCell className="text-right">{m.overdue_clients ?? '—'}</TableCell>
                            <TableCell className="text-right">{m.upsell_count ?? '—'}</TableCell>
                            <TableCell className="text-right">{mv ? Math.round(mv.avgLifetime * 10) / 10 : (m.ltv_months ?? '—')}</TableCell>
                            {canSeeFinance && <TableCell className="text-right">{fmtMoney(churn?.value ?? 0)}</TableCell>}
                            {canManage && (
                              <TableCell>
                                <Button variant="ghost" size="icon" onClick={() => openMetrics(m)}><Pencil className="h-4 w-4" /></Button>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>

      {/* Editar / criar registro de saída */}
      <ChurnRecordDialog
        open={!!editing || creating}
        record={editing}
        onClose={() => { setEditing(null); setCreating(false); }}
        onSave={(payload) => {
          if (editing) {
            updateRecord.mutate({ id: editing.id, ...payload }, { onSuccess: () => setEditing(null) });
          } else {
            createRecord.mutate(payload, { onSuccess: () => setCreating(false) });
          }
        }}
      />

      {/* Excluir */}
      <Dialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Excluir registro?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Esta ação não pode ser desfeita.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => { if (deleteId) deleteRecord.mutate(deleteId); setDeleteId(null); }}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar métricas do mês */}
      <Dialog open={!!metricsEdit} onOpenChange={(v) => !v && setMetricsEdit(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Métricas de {fmtMonth(metricsEdit?.month || null)}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            {METRIC_FIELDS.map(({ key, label }) => (
              <div key={key as string}>
                <Label>{label}</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={metricsForm[key as string] ?? ''}
                  onChange={(e) => setMetricsForm((f) => ({ ...f, [key as string]: e.target.value }))}
                />
              </div>
            ))}
            <div className="col-span-2">
              <Label>Observações</Label>
              <Textarea value={metricsForm.notes ?? ''} onChange={(e) => setMetricsForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMetricsEdit(null)}>Cancelar</Button>
            <Button onClick={saveMetrics}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

function ChurnRecordDialog({
  open,
  record,
  onClose,
  onSave,
}: {
  open: boolean;
  record: CsChurnRecord | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [clientId, setClientId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const { clients } = useAgencyClients();

  const pickClient = (id: string) => {
    const c = clients.find((x) => x.id === id);
    if (!c) return;
    setClientId(c.id);
    setAccountId(c.account_id);
    const first = clientEntryDate(c);
    setForm((f) => ({
      ...f,
      client_name: c.name,
      monthly_value: c.monthly_value != null ? String(c.monthly_value) : f.monthly_value,
      entry_month: first ? first.slice(0, 7) : f.entry_month,
    }));
  };

  useEffect(() => {
    if (!open) return;
    setClientId(record?.client_id ?? null);
    setAccountId(record?.account_id ?? null);
    setForm({
      client_name: record?.client_name || '',
      reason: record?.reason || '',
      reason_detail: record?.reason_detail || '',
      entry_month: record?.entry_month ? record.entry_month.slice(0, 7) : '',
      churn_date: record?.churn_date || monthStart(new Date()),
      monthly_value: record?.monthly_value != null ? String(record.monthly_value) : '',
      notes: record?.notes || '',
    });
  }, [open, record]);

  const submit = () => {
    const entry = form.entry_month ? `${form.entry_month}-01` : null;
    onSave({
      client_id: clientId,
      account_id: accountId,
      client_name: form.client_name.trim(),
      reason: (form.reason || 'outro') as ChurnReason,
      reason_detail: form.reason_detail?.trim() || null,
      entry_month: entry,
      churn_date: form.churn_date,
      churn_month: monthStart(form.churn_date),
      months_active: monthsBetween(entry, monthStart(form.churn_date)),
      monthly_value: form.monthly_value !== '' ? Number(form.monthly_value) : null,
      retention_attempted: record?.retention_attempted ?? false,
      notes: form.notes?.trim() || null,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{record ? 'Editar saída' : 'Registrar saída'}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Cliente *</Label>
            <Select value={clientId ?? ''} onValueChange={pickClient}>
              <SelectTrigger><SelectValue placeholder={form.client_name || 'Selecione o cliente'} /></SelectTrigger>
              <SelectContent className="max-h-72">
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}{c.status === 'cancelado' ? ' (cancelado)' : ''}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Motivo *</Label>
            <Select value={form.reason ?? ''} onValueChange={(v) => setForm((f) => ({ ...f, reason: v }))}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {CHURN_REASONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Detalhe do motivo</Label>
            <Input value={form.reason_detail ?? ''} onChange={(e) => setForm((f) => ({ ...f, reason_detail: e.target.value }))} />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>Mês de entrada</Label>
              <Input type="month" value={form.entry_month ?? ''} onChange={(e) => setForm((f) => ({ ...f, entry_month: e.target.value }))} />
            </div>
            <div>
              <Label>Data da saída</Label>
              <Input type="date" value={form.churn_date ?? ''} onChange={(e) => setForm((f) => ({ ...f, churn_date: e.target.value }))} />
            </div>
            <div>
              <Label>Valor mensal</Label>
              <Input type="number" step="0.01" value={form.monthly_value ?? ''} onChange={(e) => setForm((f) => ({ ...f, monthly_value: e.target.value }))} />
            </div>
          </div>
          <div>
            <Label>Observações</Label>
            <Textarea value={form.notes ?? ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={submit} disabled={!form.client_name?.trim() || !form.reason}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PriorizacaoWrapper() {
  const { clients } = useAgencyClients();
  return <PriorizacaoTab clients={clients as any} />;
}

function FollowupCallsWrapper() {
  const { clients } = useAgencyClients();
  return <CsFollowupCallsTab clients={clients} />;
}

function ResultsMeetingsWrapper() {
  const { clients } = useAgencyClients();
  const { staff } = useAgencyStaff();
  return <CsResultsMeetingsTab clients={clients} staff={staff || []} />;
}

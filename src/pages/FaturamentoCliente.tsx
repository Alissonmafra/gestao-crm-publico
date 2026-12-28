import { useMemo, useState } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Pencil, Plus, Trash2, TrendingUp, TrendingDown } from 'lucide-react';
import { useClientRevenue, type RevenueMonth } from '@/hooks/useClientRevenue';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const brl = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;

const emptyForm = {
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  revenue: '',
  sales_count: '',
  goal: '',
  ad_spend: '',
  notes: '',
};

type Period = '12m' | 'ano' | 'tudo';

export default function FaturamentoCliente() {
  const { currentAccountName } = useCurrentAccount();
  const { months, isLoading, saveMonth, deleteMonth, clientStartDate, hasAccount } =
    useClientRevenue();

  const [form, setForm] = useState({ ...emptyForm });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RevenueMonth | null>(null);
  const [period, setPeriod] = useState<Period>('12m');

  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveMonth.mutate(
      {
        year: Number(form.year),
        month: Number(form.month),
        revenue: num(form.revenue) ?? 0,
        sales_count: num(form.sales_count) === null ? null : Math.round(num(form.sales_count)!),
        goal: num(form.goal),
        ad_spend: num(form.ad_spend),
        notes: form.notes.trim() || null,
      },
      {
        onSuccess: () => {
          setForm({ ...emptyForm });
          setEditingId(null);
        },
      },
    );
  };

  const startEdit = (m: RevenueMonth) => {
    setEditingId(m.id);
    setForm({
      year: m.year,
      month: m.month,
      revenue: String(m.revenue ?? ''),
      sales_count: m.sales_count === null ? '' : String(m.sales_count),
      goal: m.goal === null ? '' : String(m.goal),
      ad_spend: m.ad_spend === null ? '' : String(m.ad_spend),
      notes: m.notes || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Meses filtrados pelo período escolhido
  const filtered = useMemo(() => {
    const now = new Date();
    if (period === 'tudo') return months;
    if (period === 'ano') return months.filter((m) => m.year === now.getFullYear());
    const limit = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    return months.filter((m) => new Date(m.year, m.month - 1, 1) >= limit);
  }, [months, period]);

  const chartData = useMemo(
    () =>
      filtered.map((m) => ({
        label: `${MONTHS[m.month - 1]}/${String(m.year).slice(2)}`,
        faturamento: m.revenue,
        meta: m.goal ?? 0,
        investimento: m.ad_spend ?? 0,
      })),
    [filtered],
  );

  const summary = useMemo(() => {
    const total = filtered.reduce((a, m) => a + m.revenue, 0);
    const avg = filtered.length ? total / filtered.length : 0;
    const best = filtered.reduce<RevenueMonth | null>(
      (b, m) => (!b || m.revenue > b.revenue ? m : b),
      null,
    );
    const sales = filtered.reduce((a, m) => a + (m.sales_count || 0), 0);
    const spend = filtered.reduce((a, m) => a + (m.ad_spend || 0), 0);
    const currentYear = new Date().getFullYear();
    const yearTotal = months
      .filter((m) => m.year === currentYear)
      .reduce((a, m) => a + m.revenue, 0);
    const allTimeTotal = months.reduce((a, m) => a + m.revenue, 0);
    return {
      total,
      avg,
      best,
      ticket: sales > 0 ? total / sales : 0,
      roi: spend > 0 ? total / spend : 0,
      spend,
      yearTotal,
      allTimeTotal,
    };
  }, [filtered, months]);

  // Comparativo antes x depois da entrada na Sua Agência
  const beforeAfter = useMemo(() => {
    if (!clientStartDate) return null;
    const start = new Date(clientStartDate + 'T00:00:00');
    const startKey = start.getFullYear() * 12 + start.getMonth();
    const before = months.filter((m) => (m.year * 12 + (m.month - 1)) < startKey);
    const after = months.filter((m) => (m.year * 12 + (m.month - 1)) >= startKey);
    const avgOf = (arr: RevenueMonth[]) =>
      arr.length ? arr.reduce((a, m) => a + m.revenue, 0) / arr.length : 0;
    const avgBefore = avgOf(before);
    const avgAfter = avgOf(after);
    return {
      start,
      countBefore: before.length,
      countAfter: after.length,
      avgBefore,
      avgAfter,
      variation: avgBefore > 0 ? ((avgAfter - avgBefore) / avgBefore) * 100 : null,
    };
  }, [months, clientStartDate]);

  const growthOf = (m: RevenueMonth) => {
    const idx = months.findIndex((x) => x.id === m.id);
    const prev = idx > 0 ? months[idx - 1] : null;
    if (!prev || prev.revenue <= 0) return null;
    return ((m.revenue - prev.revenue) / prev.revenue) * 100;
  };

  const rows = [...filtered].reverse();

  if (!hasAccount) {
    return (
      <MainLayout showStats={false}>
        <div className="p-6">
          <p className="text-muted-foreground">Selecione um cliente para ver o faturamento.</p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout showStats={false}>
      <div className="space-y-6 p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Faturamento</h1>
            <p className="text-sm text-muted-foreground">
              Histórico e evolução do faturamento de {currentAccountName || 'cliente'}
            </p>
          </div>
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="12m">Últimos 12 meses</SelectItem>
              <SelectItem value="ano">Ano atual</SelectItem>
              <SelectItem value="tudo">Todo o período</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : (
          <>
            {/* Cartões-resumo */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: 'Faturamento acumulado', value: brl(summary.total) },
                { label: 'Média mensal', value: brl(summary.avg) },
                {
                  label: 'Melhor mês',
                  value: summary.best
                    ? `${brl(summary.best.revenue)} · ${MONTHS[summary.best.month - 1]}/${String(summary.best.year).slice(2)}`
                    : '—',
                },
                { label: 'Ticket médio', value: summary.ticket ? brl(summary.ticket) : '—' },
                {
                  label: 'Retorno sobre anúncios',
                  value: summary.roi ? `${summary.roi.toFixed(2)}x` : '—',
                },
              ].map((c) => (
                <Card key={c.label}>
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">{c.label}</p>
                    <p className="mt-1 text-lg font-semibold">{c.value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Evolução mensal */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Evolução mensal (faturamento x meta)</CardTitle>
              </CardHeader>
              <CardContent className="h-[320px]">
                {chartData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis fontSize={12} tickFormatter={(v) => brl(Number(v))} width={90} />
                      <Tooltip formatter={(v) => brl(Number(v))} />
                      <Legend />
                      <Bar
                        dataKey="faturamento"
                        name="Faturamento"
                        fill="hsl(var(--primary))"
                        radius={[4, 4, 0, 0]}
                      />
                      <Line
                        type="monotone"
                        dataKey="meta"
                        name="Meta"
                        stroke="hsl(var(--destructive))"
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhum lançamento no período.</p>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
              {/* Antes x depois */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Antes x depois da Sua Agência</CardTitle>
                </CardHeader>
                <CardContent>
                  {!beforeAfter ? (
                    <p className="text-sm text-muted-foreground">
                      Informe a data de início do contrato no cadastro do cliente para ver este
                      comparativo.
                    </p>
                  ) : beforeAfter.countBefore === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Faltam dados históricos: nenhum mês anterior a{' '}
                      {beforeAfter.start.toLocaleDateString('pt-BR')} foi lançado.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-lg border p-3">
                          <p className="text-xs text-muted-foreground">
                            Média antes ({beforeAfter.countBefore} meses)
                          </p>
                          <p className="text-lg font-semibold">{brl(beforeAfter.avgBefore)}</p>
                        </div>
                        <div className="rounded-lg border p-3">
                          <p className="text-xs text-muted-foreground">
                            Média depois ({beforeAfter.countAfter} meses)
                          </p>
                          <p className="text-lg font-semibold">{brl(beforeAfter.avgAfter)}</p>
                        </div>
                      </div>
                      {beforeAfter.variation !== null && (
                        <div
                          className={`flex items-center gap-2 text-sm font-medium ${beforeAfter.variation >= 0 ? 'text-primary' : 'text-destructive'}`}
                        >
                          {beforeAfter.variation >= 0 ? (
                            <TrendingUp className="h-4 w-4" />
                          ) : (
                            <TrendingDown className="h-4 w-4" />
                          )}
                          {pct(beforeAfter.variation)} de variação na média mensal
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Acumulados */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Crescimento e acumulado</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total do ano atual</span>
                    <span className="font-semibold">{brl(summary.yearTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Acumulado geral</span>
                    <span className="font-semibold">{brl(summary.allTimeTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Investimento no período</span>
                    <span className="font-semibold">{brl(summary.spend)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Meses lançados</span>
                    <span className="font-semibold">{months.length}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Faturamento x investimento */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Faturamento x investimento em anúncios</CardTitle>
              </CardHeader>
              <CardContent className="h-[280px]">
                {chartData.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis fontSize={12} tickFormatter={(v) => brl(Number(v))} width={90} />
                      <Tooltip formatter={(v) => brl(Number(v))} />
                      <Legend />
                      <Bar
                        dataKey="faturamento"
                        name="Faturamento"
                        fill="hsl(var(--primary))"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="investimento"
                        name="Investimento"
                        fill="hsl(var(--muted-foreground))"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhum lançamento no período.</p>
                )}
              </CardContent>
            </Card>

            {/* Formulário */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {editingId ? 'Editar lançamento' : 'Novo lançamento'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Mês</Label>
                    <Select
                      value={String(form.month)}
                      onValueChange={(v) => setForm((f) => ({ ...f, month: Number(v) }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MONTHS.map((m, i) => (
                          <SelectItem key={m} value={String(i + 1)}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Ano</Label>
                    <Input
                      type="number"
                      value={form.year}
                      onChange={(e) => setForm((f) => ({ ...f, year: Number(e.target.value) }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Faturamento (R$)</Label>
                    <Input
                      inputMode="decimal"
                      value={form.revenue}
                      onChange={(e) => setForm((f) => ({ ...f, revenue: e.target.value }))}
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Nº de vendas/contratos</Label>
                    <Input
                      inputMode="numeric"
                      value={form.sales_count}
                      onChange={(e) => setForm((f) => ({ ...f, sales_count: e.target.value }))}
                      placeholder="—"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Meta do mês (R$)</Label>
                    <Input
                      inputMode="decimal"
                      value={form.goal}
                      onChange={(e) => setForm((f) => ({ ...f, goal: e.target.value }))}
                      placeholder="—"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Investimento em anúncios (R$)</Label>
                    <Input
                      inputMode="decimal"
                      value={form.ad_spend}
                      onChange={(e) => setForm((f) => ({ ...f, ad_spend: e.target.value }))}
                      placeholder="—"
                    />
                  </div>
                  <div className="space-y-1.5 md:col-span-3">
                    <Label>Observações</Label>
                    <Textarea
                      value={form.notes}
                      onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                      rows={2}
                    />
                  </div>
                  <div className="flex gap-2 md:col-span-3">
                    <Button type="submit" disabled={saveMonth.isPending}>
                      <Plus className="mr-2 h-4 w-4" />
                      {editingId ? 'Salvar alterações' : 'Lançar mês'}
                    </Button>
                    {editingId && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditingId(null);
                          setForm({ ...emptyForm });
                        }}
                      >
                        Cancelar
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Tabela */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Lançamentos</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {rows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhum mês lançado ainda.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mês</TableHead>
                        <TableHead className="text-right">Faturamento</TableHead>
                        <TableHead className="text-right">Vendas</TableHead>
                        <TableHead className="text-right">Ticket médio</TableHead>
                        <TableHead className="text-right">Meta</TableHead>
                        <TableHead className="text-right">% da meta</TableHead>
                        <TableHead className="text-right">Investimento</TableHead>
                        <TableHead className="text-right">Retorno</TableHead>
                        <TableHead className="text-right">Crescimento</TableHead>
                        <TableHead>Observações</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((m) => {
                        const growth = growthOf(m);
                        const ticket = m.sales_count ? m.revenue / m.sales_count : null;
                        const goalPct = m.goal ? (m.revenue / m.goal) * 100 : null;
                        const roi = m.ad_spend ? m.revenue / m.ad_spend : null;
                        return (
                          <TableRow key={m.id}>
                            <TableCell className="whitespace-nowrap font-medium">
                              {MONTHS[m.month - 1]}/{String(m.year).slice(2)}
                            </TableCell>
                            <TableCell className="text-right">{brl(m.revenue)}</TableCell>
                            <TableCell className="text-right">{m.sales_count ?? '—'}</TableCell>
                            <TableCell className="text-right">
                              {ticket ? brl(ticket) : '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              {m.goal ? brl(m.goal) : '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              {goalPct ? `${goalPct.toFixed(0)}%` : '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              {m.ad_spend ? brl(m.ad_spend) : '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              {roi ? `${roi.toFixed(2)}x` : '—'}
                            </TableCell>
                            <TableCell
                              className={`text-right ${growth === null ? '' : growth >= 0 ? 'text-primary' : 'text-destructive'}`}
                            >
                              {growth === null ? '—' : pct(growth)}
                            </TableCell>
                            <TableCell className="max-w-[220px] truncate text-muted-foreground">
                              {m.notes || '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button variant="ghost" size="icon" onClick={() => startEdit(m)}>
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteTarget(m)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget &&
                `O faturamento de ${MONTHS[deleteTarget.month - 1]}/${deleteTarget.year} será removido.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) deleteMonth.mutate(deleteTarget.id);
                setDeleteTarget(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}

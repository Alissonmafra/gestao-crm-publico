import { useMemo, useState } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { useClientMovement } from '@/hooks/useClientMovement';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
} from 'recharts';
import { TrendingUp, TrendingDown, Users, DollarSign, Clock, Activity, RefreshCw, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react';
import { semanaDoDia } from '@/lib/comercial/funil/dados';
import type { AgencyClient } from '@/types/agency-client';

const fmtMoney = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

const fmtDate = (d: string | null) => {
  if (!d) return '—';
  const dt = new Date(d + (d.length === 10 ? 'T00:00:00' : ''));
  return dt.toLocaleDateString('pt-BR');
};

/** S1=1–7 · S2=8–14 · S3=15–21 · S4=22–28 · S5=29–fim (mesma convenção do Funil Comercial). */
const fmtSemana = (d: string | null) => {
  if (!d) return '—';
  const dt = new Date(d + (d.length === 10 ? 'T00:00:00' : ''));
  return `S${semanaDoDia(dt.getDate())}`;
};

const ROTULO_ORIGEM: Record<string, string> = {
  indicacao: 'Indicação', social_selling: 'Social selling', anuncio: 'Anúncio',
};

type CampoOrdemEntrada = 'cliente' | 'inicio' | 'semana' | 'valor';
type OrdemEntradas = { campo: CampoOrdemEntrada; dir: 'asc' | 'desc' };

/** Cabeçalho clicável: alterna crescente/decrescente na mesma coluna, troca de coluna sempre começa crescente. */
function CabecalhoOrdenavel({ label, campo, ordem, onOrdenar, align }: {
  label: string; campo: CampoOrdemEntrada; ordem: OrdemEntradas; onOrdenar: (campo: CampoOrdemEntrada) => void; align?: 'right';
}) {
  const ativo = ordem.campo === campo;
  const Icone = !ativo ? ArrowUpDown : ordem.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <TableHead className={align === 'right' ? 'text-right' : undefined}>
      <button type="button" onClick={() => onOrdenar(campo)}
        className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${ativo ? 'text-foreground font-semibold' : ''}`}>
        {label}
        <Icone className={`w-3.5 h-3.5 ${ativo ? '' : 'opacity-40'}`} />
      </button>
    </TableHead>
  );
}

const semanaDoCliente = (c: AgencyClient): number => {
  if (!c.start_date) return 0;
  return semanaDoDia(new Date(c.start_date + 'T00:00:00').getDate());
};

const compararEntradas = (a: AgencyClient, b: AgencyClient, ordem: OrdemEntradas) => {
  const dir = ordem.dir === 'asc' ? 1 : -1;
  if (ordem.campo === 'cliente') return dir * a.name.localeCompare(b.name, 'pt-BR');
  if (ordem.campo === 'valor') return dir * ((a.monthly_value || 0) - (b.monthly_value || 0));
  if (ordem.campo === 'semana') {
    const diff = semanaDoCliente(a) - semanaDoCliente(b);
    return diff !== 0 ? dir * diff : dir * (a.start_date || '').localeCompare(b.start_date || '');
  }
  return dir * (a.start_date || '').localeCompare(b.start_date || '');
};

export default function AdminClientesMovimentacao() {
  const {
    months,
    avgTicket12m,
    avgLifetime12m,
    avgLTV12m,
    avgEntries12m,
    avgEntriesValue12m,
    avgExits12m,
    avgExitsValue12m,
    isLoading,
  } = useClientMovement();
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [ordemEntradas, setOrdemEntradas] = useState<OrdemEntradas>({ campo: 'cliente', dir: 'asc' });
  const ordenarEntradas = (campo: CampoOrdemEntrada) => {
    setOrdemEntradas((o) => (o.campo === campo ? { campo, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { campo, dir: 'asc' }));
  };

  const currentKey = months[months.length - 1]?.key ?? '';
  const activeKey = selectedKey || currentKey;
  const selected = useMemo(
    () => months.find((m) => m.key === activeKey),
    [months, activeKey],
  );

  const entradasOrdenadas = useMemo(
    () => [...(selected?.entries || [])].sort((a, b) => compararEntradas(a, b, ordemEntradas)),
    [selected, ordemEntradas],
  );

  const chartData = useMemo(
    () =>
      months.map((m) => ({
        name: m.label,
        Entradas: m.entriesCount,
        Saidas: -m.exitsCount,
        SaidasAbs: m.exitsCount,
        Renovacoes: m.renewalsCount,
        Saldo: m.activeAtEnd,
        MRR: Math.round(m.mrr),
      })),
    [months],
  );

  return (
    <AdminLayout>
      <div className="space-y-6 p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold">Movimentação de Clientes</h1>
            <p className="text-muted-foreground mt-1">
              Acompanhamento mensal de entradas, saídas, lifetime e MRR.
            </p>
          </div>

          <div className="w-56">
            <Select value={activeKey} onValueChange={setSelectedKey}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o mês" />
              </SelectTrigger>
              <SelectContent>
                {months
                  .slice()
                  .reverse()
                  .map((m) => (
                    <SelectItem key={m.key} value={m.key}>
                      {m.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : !selected ? (
          <p className="text-muted-foreground">Sem dados.</p>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Entradas no mês</CardTitle>
                  <TrendingUp className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">+{selected.entriesCount}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {fmtMoney(selected.entriesValue)} em valor
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Saídas no mês</CardTitle>
                  <TrendingDown className="h-4 w-4 text-red-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-red-600">-{selected.exitsCount}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {fmtMoney(selected.exitsValue)} em valor
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Saldo líquido</CardTitle>
                  <Activity className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className={`text-2xl font-bold ${selected.net >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {selected.net > 0 ? '+' : ''}
                    {selected.net}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {selected.activeAtEnd} clientes ativos no fim do mês
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">LT médio</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{selected.avgLifetime.toFixed(1)} meses</div>
                  <p className="text-xs text-muted-foreground mt-1">Média do mês selecionado</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">MRR do mês</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{fmtMoney(selected.mrr)}</div>
                  <p className="text-xs text-muted-foreground mt-1">Receita recorrente dos ativos</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Clientes ativos</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{selected.activeAtEnd}</div>
                  <p className="text-xs text-muted-foreground mt-1">Fim do mês selecionado</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Renovações no mês</CardTitle>
                  <RefreshCw className="h-4 w-4 text-blue-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-blue-600">{selected.renewalsCount}</div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {fmtMoney(selected.renewalsValue)} renovado
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Ticket médio (12m)</CardTitle>
                  <DollarSign className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{fmtMoney(avgTicket12m)}</div>
                  <p className="text-xs text-muted-foreground mt-1">Média dos últimos 12 meses</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">LT médio (12m)</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{avgLifetime12m.toFixed(1)} meses</div>
                  <p className="text-xs text-muted-foreground mt-1">Média dos últimos 12 meses</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">LTV médio (12m)</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{fmtMoney(avgLTV12m)}</div>
                  <p className="text-xs text-muted-foreground mt-1">Ticket × LT (12m)</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Média de entradas (12m)</CardTitle>
                  <TrendingUp className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600">
                    {avgEntries12m.toFixed(1)} clientes/mês
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {fmtMoney(avgEntriesValue12m)}/mês em valor
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium">Média de saídas (12m)</CardTitle>
                  <TrendingDown className="h-4 w-4 text-red-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-red-600">
                    {avgExits12m.toFixed(1)} clientes/mês
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {fmtMoney(avgExitsValue12m)}/mês em valor
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Chart: Entradas vs Saídas + Saldo */}
            <Card>
              <CardHeader>
                <CardTitle>Entradas e Saídas — últimos 13 meses</CardTitle>
                <CardDescription>
                  Barras: entradas (verde) e saídas (vermelho). Linha: total de clientes ativos.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[340px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="name" />
                      <YAxis yAxisId="left" />
                      <YAxis yAxisId="right" orientation="right" />
                      <Tooltip
                        formatter={(value: number, name: string) => {
                          if (name === 'Saidas') return [Math.abs(value), 'Saídas'];
                          return [value, name];
                        }}
                      />
                      <Legend />
                      <Bar yAxisId="left" dataKey="Entradas" fill="hsl(142 71% 45%)" />
                      <Bar yAxisId="left" dataKey="Saidas" fill="hsl(0 84% 60%)" name="Saidas" />
                      <Bar yAxisId="left" dataKey="Renovacoes" fill="hsl(217 91% 60%)" name="Renovações" />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="Saldo"
                        stroke="hsl(var(--primary))"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        name="Ativos"
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Chart: MRR */}
            <Card>
              <CardHeader>
                <CardTitle>MRR mensal</CardTitle>
                <CardDescription>Receita recorrente dos clientes ativos no fim de cada mês.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="name" />
                      <YAxis tickFormatter={(v) => fmtMoney(v)} width={90} />
                      <Tooltip formatter={(v: number) => fmtMoney(v)} />
                      <Line
                        type="monotone"
                        dataKey="MRR"
                        stroke="hsl(var(--primary))"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Listings */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-green-600">Clientes que entraram</CardTitle>
                  <CardDescription>{selected.entriesCount} no mês</CardDescription>
                </CardHeader>
                <CardContent>
                  {selected.entries.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <CabecalhoOrdenavel label="Cliente" campo="cliente" ordem={ordemEntradas} onOrdenar={ordenarEntradas} />
                          <CabecalhoOrdenavel label="Início" campo="inicio" ordem={ordemEntradas} onOrdenar={ordenarEntradas} />
                          <CabecalhoOrdenavel label="Semana" campo="semana" ordem={ordemEntradas} onOrdenar={ordenarEntradas} />
                          <TableHead>Origem</TableHead>
                          <CabecalhoOrdenavel label="Valor" campo="valor" ordem={ordemEntradas} onOrdenar={ordenarEntradas} align="right" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {entradasOrdenadas.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell className="font-medium">{c.name}</TableCell>
                            <TableCell>{fmtDate(c.start_date)}</TableCell>
                            <TableCell>{fmtSemana(c.start_date)}</TableCell>
                            <TableCell>
                              {c.lead_source ? (
                                <Badge variant="outline">{ROTULO_ORIGEM[c.lead_source] || c.lead_source}</Badge>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              {fmtMoney(c.monthly_value || 0)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-red-600">Clientes que saíram</CardTitle>
                  <CardDescription>{selected.exitsCount} no mês</CardDescription>
                </CardHeader>
                <CardContent>
                  {selected.exits.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Cliente</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Fim</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selected.exits.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell className="font-medium">{c.name}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{c.status}</Badge>
                            </TableCell>
                            <TableCell>{fmtDate(c.end_date)}</TableCell>
                            <TableCell className="text-right">
                              {fmtMoney(c.monthly_value || 0)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-blue-600">Clientes que renovaram</CardTitle>
                <CardDescription>
                  {selected.renewalsCount} renovação(ões) — não contam como cliente novo
                </CardDescription>
              </CardHeader>
              <CardContent>
                {selected.renewals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma renovação no mês.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Início renovação</TableHead>
                        <TableHead>Fim</TableHead>
                        <TableHead>Meses</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selected.renewals.map((r) => (
                        <TableRow key={r.contract.id}>
                          <TableCell className="font-medium">{r.client.name}</TableCell>
                          <TableCell>{fmtDate(r.contract.start_date)}</TableCell>
                          <TableCell>{fmtDate(r.contract.end_date)}</TableCell>
                          <TableCell>{r.contract.contract_months ?? '—'}</TableCell>
                          <TableCell className="text-right">{fmtMoney(r.value)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

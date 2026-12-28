import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useUserAccount } from '@/hooks/useUserAccount';
import { MainLayout } from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarIcon, TrendingUp, TrendingDown, Users, DollarSign } from 'lucide-react';
import type { Lead } from '@/types/lead';
import { withTimeout } from '@/lib/withTimeout';

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(value);
};

const formatPercentage = (value: number) => {
  return value.toFixed(1).replace('.', ',') + '%';
};

const getMonthRange = (date: Date) => {
  const start = startOfMonth(date);
  const end = endOfMonth(date);
  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
};

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { currentAccountId } = useCurrentAccount();
  const { stages } = usePipelineStages();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [closedLeads, setClosedLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMonth, setSelectedMonth] = useState<Date>(new Date());
  const [periodType, setPeriodType] = useState<'current' | 'last' | 'custom'>('current');
  const [tempMonthIndex, setTempMonthIndex] = useState(new Date().getMonth());
  const [tempYear, setTempYear] = useState(new Date().getFullYear());
  const [popoverOpen, setPopoverOpen] = useState(false);

  useEffect(() => {
    loadLeads();

    if (!currentAccountId) return;

    const channel = supabase
      .channel(`leads-changes-${currentAccountId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads', filter: `account_id=eq.${currentAccountId}` }, () => {
        loadLeads();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentAccountId, selectedMonth]);

  const loadLeads = async () => {
    if (!currentAccountId) {
      setLoading(false);
      return;
    }

    try {
      const { start, end } = getMonthRange(selectedMonth);

      // Query 1: leads criados no mês (métricas gerais)
      const [leadsResult, closedResult] = await Promise.all([
        withTimeout(
          supabase
            .from('leads')
            .select('*')
            .eq('account_id', currentAccountId)
            .gte('data_criacao', start)
            .lte('data_criacao', end)
            .order('data_criacao', { ascending: false }),
          10_000,
        ),
        withTimeout(
          supabase
            .from('leads')
            .select('*')
            .eq('account_id', currentAccountId)
            .gte('closed_at', start)
            .lte('closed_at', end),
          10_000,
        ),
      ]);

      const { data, error } = leadsResult;

      if (error) throw error;
      setLeads((data || []) as Lead[]);

      // Query 2: leads fechados (ganho/perdido) no mês (valores financeiros)
      const { data: closedData, error: closedError } = closedResult;

      if (closedError) throw closedError;
      setClosedLeads((closedData || []) as Lead[]);
    } catch (error) {
      console.error('Erro ao carregar leads:', error);
    } finally {
      setLoading(false);
    }
  };

  // Mostrar loading enquanto carrega dados
  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;
  }

  const ganhoStage = stages.find(s => s.name === 'Ganho');
  const perdidoStage = stages.find(s => s.name === 'Perdido');
  const novoLeadStage = stages.find(s => s.name === 'Novo Lead');

  const leadsGanhos = ganhoStage ? closedLeads.filter(l => l.stage_id === ganhoStage.id).length : 0;
  const leadsPerdidos = perdidoStage ? closedLeads.filter(l => l.stage_id === perdidoStage.id).length : 0;

  const leadsPorEtapa = stages.map(stage => {
    const leadsInStage = leads.filter(l => l.stage_id === stage.id);
    return {
      name: stage.name,
      count: leadsInStage.length,
      totalValue: leadsInStage.reduce((sum, lead) => sum + (lead.valor || 0), 0),
      color: stage.color || '#6366f1',
    };
  });

  const valorTotalPipeline = leads.reduce((sum, lead) => sum + (lead.valor || 0), 0);
  const valorGanho = ganhoStage 
    ? closedLeads.filter(l => l.stage_id === ganhoStage.id).reduce((sum, lead) => sum + (lead.valor || 0), 0) 
    : 0;
  const valorPerdido = perdidoStage 
    ? closedLeads.filter(l => l.stage_id === perdidoStage.id).reduce((sum, lead) => sum + (lead.valor || 0), 0) 
    : 0;

  // Novas métricas
  const totalLeadsMes = leads.length;
  const leadsTratados = novoLeadStage 
    ? leads.filter(l => l.stage_id !== novoLeadStage.id).length 
    : leads.length;
  const taxaConversao = totalLeadsMes > 0 
    ? (leadsGanhos / totalLeadsMes) * 100 
    : 0;
  const ticketMedioGanho = leadsGanhos > 0 
    ? valorGanho / leadsGanhos 
    : 0;
  const taxaPerda = totalLeadsMes > 0 
    ? (leadsPerdidos / totalLeadsMes) * 100 
    : 0;

  const handlePeriodChange = (value: 'current' | 'last' | 'custom') => {
    setPeriodType(value);
    if (value === 'current') {
      setSelectedMonth(new Date());
    } else if (value === 'last') {
      setSelectedMonth(subMonths(new Date(), 1));
    } else if (value === 'custom') {
      setTempMonthIndex(selectedMonth.getMonth());
      setTempYear(selectedMonth.getFullYear());
    }
  };

  const handleConfirmMonth = () => {
    setSelectedMonth(new Date(tempYear, tempMonthIndex, 1));
    setPopoverOpen(false);
  };

  const monthNames = Array.from({ length: 12 }, (_, i) =>
    format(new Date(2024, i, 1), 'MMMM', { locale: ptBR })
  );

  return (
    <MainLayout
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      totalLeads={leads.length}
      leadsGanhos={leadsGanhos}
      leadsPerdidos={leadsPerdidos}
    >
      <div className="mx-auto max-w-screen-2xl space-y-6 px-4 py-6 md:px-6 md:py-8 animate-fade-in">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Visão geral</p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">Dashboard</h1>
        </div>

        {/* Seletor de Período */}
        <div className="flex flex-wrap items-center gap-3">
          <Select value={periodType} onValueChange={handlePeriodChange}>
            <SelectTrigger className="h-10 w-[160px] md:w-[180px]">
              <SelectValue placeholder="Selecione o período" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current">Mês atual</SelectItem>
              <SelectItem value="last">Último mês</SelectItem>
              <SelectItem value="custom">Selecionar mês</SelectItem>
            </SelectContent>
          </Select>

          {periodType === 'custom' && (
            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="h-10 w-[200px] justify-start text-left font-normal">
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR })}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-4">
                <div className="flex flex-col gap-3">
                  <div className="flex gap-2">
                    <select
                      value={tempMonthIndex}
                      onChange={(e) => setTempMonthIndex(Number(e.target.value))}
                      className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm capitalize ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {monthNames.map((name, i) => (
                        <option key={i} value={i} className="capitalize">{name}</option>
                      ))}
                    </select>
                    <select
                      value={tempYear}
                      onChange={(e) => setTempYear(Number(e.target.value))}
                      className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {Array.from({ length: 11 }, (_, i) => 2020 + i).map((year) => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                  </div>
                  <Button size="sm" onClick={handleConfirmMonth}>
                    Confirmar
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          )}

          <span className="ml-auto text-xs text-muted-foreground md:text-sm">
            {format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR })}
          </span>
        </div>

        {/* Resumo Financeiro */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
          <KpiCard
            label="Total Pipeline"
            value={formatCurrency(valorTotalPipeline)}
            sub={`${leads.length} leads`}
            icon={DollarSign}
            tone="primary"
          />
          <KpiCard
            label="Valor Ganho"
            value={formatCurrency(valorGanho)}
            sub={`${leadsGanhos} leads`}
            icon={TrendingUp}
            tone="success"
          />
          <KpiCard
            label="Valor Perdido"
            value={formatCurrency(valorPerdido)}
            sub={`${leadsPerdidos} leads`}
            icon={TrendingDown}
            tone="destructive"
          />
        </div>

        {/* Métricas */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <KpiCard label="Leads Tratados"      value={String(leadsTratados)}                sub={`de ${totalLeadsMes}`}     icon={Users}        tone="primary"     compact />
          <KpiCard label="Taxa de Conversão"   value={formatPercentage(taxaConversao)}      sub={`${leadsGanhos} ganhos`}   icon={TrendingUp}   tone="success"     compact />
          <KpiCard label="Ticket Médio"        value={formatCurrency(ticketMedioGanho)}     sub="por lead ganho"            icon={DollarSign}   tone="primary"     compact />
          <KpiCard label="Taxa de Perda"       value={formatPercentage(taxaPerda)}          sub={`${leadsPerdidos} perdas`} icon={TrendingDown} tone="destructive" compact />
        </div>

        {/* Leads por Etapa */}
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Leads por etapa
          </h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {leadsPorEtapa.map((etapa) => (
              <div
                key={etapa.name}
                className="card-hover rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex items-center gap-2">
                  <div
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: etapa.color }}
                  />
                  <p className="truncate text-xs font-medium text-muted-foreground">{etapa.name}</p>
                </div>
                <p className="mt-2 text-2xl font-bold tracking-tight text-foreground md:text-3xl">{etapa.count}</p>
                <p className="mt-0.5 text-xs font-medium text-muted-foreground">{formatCurrency(etapa.totalValue)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </MainLayout>
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  tone: 'primary' | 'success' | 'destructive';
  compact?: boolean;
}

const kpiTone: Record<KpiCardProps['tone'], { bg: string; text: string }> = {
  primary:     { bg: 'bg-primary/10',     text: 'text-primary' },
  success:     { bg: 'bg-success/10',     text: 'text-success' },
  destructive: { bg: 'bg-destructive/10', text: 'text-destructive' },
};

function KpiCard({ label, value, sub, icon: Icon, tone, compact }: KpiCardProps) {
  const t = kpiTone[tone];
  return (
    <div className="card-hover rounded-xl border border-border bg-card p-4 shadow-xs md:p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${t.bg} ${t.text}`}>
          <Icon className="h-4 w-4" strokeWidth={2.25} />
        </div>
      </div>
      <p className={`mt-2 font-bold tracking-tight text-foreground ${compact ? 'text-xl md:text-2xl' : 'text-2xl md:text-3xl'}`}>
        {value}
      </p>
      {sub && <p className="mt-0.5 text-xs font-medium text-muted-foreground">{sub}</p>}
    </div>
  );
}

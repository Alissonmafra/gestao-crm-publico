import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { CheckCircle2, Clock, AlertTriangle, ListTodo } from 'lucide-react';
import { AgencyTaskWithRelations } from '@/types/agency-task';
import { isTaskDatePast } from '@/lib/taskDate';
import { useContentDeliveryBacklog } from '@/hooks/useContentDeliveryBacklog';
import { ContentDeliveryDrilldownDialog } from './ContentDeliveryDrilldownDialog';

interface Props {
  tasks: AgencyTaskWithRelations[];
}

export function TaskDashboard({ tasks }: Props) {
  const { data: contentBacklog = [] } = useContentDeliveryBacklog();
  const contentAtrasado = contentBacklog.filter((r) => r.atrasoAcumulado > 0);
  const [drilldown, setDrilldown] = useState<{ accountId: string; clientName: string } | null>(null);
  // uma linha por cliente (em vez de uma linha por cliente+tipo) — criativos e vídeos
  // lado a lado, com o total de conteúdos do mês somando os dois.
  const contentByClient = useMemo(() => {
    const map = new Map<string, {
      accountId: string; clientName: string;
      criativos: typeof contentBacklog[number] | null;
      videos: typeof contentBacklog[number] | null;
    }>();
    for (const r of contentBacklog) {
      const entry = map.get(r.accountId) || { accountId: r.accountId, clientName: r.clientName, criativos: null, videos: null };
      if (r.tipo === 'videos') entry.videos = r; else entry.criativos = r;
      map.set(r.accountId, entry);
    }
    return Array.from(map.values()).map((e) => ({
      ...e,
      totalMesFeito: (e.criativos?.entregueMesAtual || 0) + (e.videos?.entregueMesAtual || 0),
      totalMesMeta: (e.criativos?.metaMensal || 0) + (e.videos?.metaMensal || 0),
      totalAtraso: (e.criativos?.atrasoAcumulado || 0) + (e.videos?.atrasoAcumulado || 0),
    })).sort((a, b) => b.totalAtraso - a.totalAtraso || a.clientName.localeCompare(b.clientName, 'pt-BR'));
  }, [contentBacklog]);
  const stats = useMemo(() => {
    const total = tasks.length;
    const concluidas = tasks.filter((t) => t.status === 'concluido').length;
    const andamento = tasks.filter((t) => t.status === 'em_andamento').length;
    const atrasadas = tasks.filter(
      (t) => t.status !== 'concluido' && isTaskDatePast(t.due_date)
    ).length;

    const byArea = tasks.reduce<Record<string, number>>((acc, t) => {
      acc[t.area] = (acc[t.area] || 0) + 1;
      return acc;
    }, {});
    const byClient = tasks.reduce<Record<string, number>>((acc, t) => {
      const k = t.account?.name || 'Sem cliente';
      acc[k] = (acc[k] || 0) + 1;
      return acc;
    }, {});

    return { total, concluidas, andamento, atrasadas, byArea, byClient };
  }, [tasks]);

  const StatCard = ({
    icon: Icon,
    label,
    value,
    color,
  }: {
    icon: any;
    label: string;
    value: number | string;
    color: string;
  }) => (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-muted-foreground uppercase">{label}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
        </div>
        <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${color}`}>
          <Icon className="h-5 w-5 text-white" />
        </div>
      </div>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={ListTodo} label="Total" value={stats.total} color="bg-slate-500" />
        <StatCard icon={Clock} label="Em andamento" value={stats.andamento} color="bg-blue-500" />
        <StatCard
          icon={AlertTriangle}
          label="Atrasadas"
          value={stats.atrasadas}
          color="bg-red-500"
        />
        <StatCard
          icon={CheckCircle2}
          label="Concluídas"
          value={stats.concluidas}
          color="bg-emerald-500"
        />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="p-4">
          <h4 className="font-semibold mb-3">Tarefas por área</h4>
          <div className="space-y-2">
            {Object.entries(stats.byArea).length === 0 && (
              <p className="text-sm text-muted-foreground">Sem dados</p>
            )}
            {Object.entries(stats.byArea)
              .sort((a, b) => b[1] - a[1])
              .map(([area, count]) => (
                <div key={area} className="flex items-center justify-between text-sm">
                  <span className="capitalize">{area.replace('_', ' ')}</span>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
          </div>
        </Card>
        <Card className="p-4">
          <h4 className="font-semibold mb-3">Tarefas por cliente</h4>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {Object.entries(stats.byClient).length === 0 && (
              <p className="text-sm text-muted-foreground">Sem dados</p>
            )}
            {Object.entries(stats.byClient)
              .sort((a, b) => b[1] - a[1])
              .map(([name, count]) => (
                <div key={name} className="flex items-center justify-between text-sm">
                  <span className="truncate">{name}</span>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <h4 className="font-semibold mb-1">Entregas de conteúdo (Social Media / Video Maker)</h4>
        <p className="text-xs text-muted-foreground mb-3">
          Criativos e vídeos publicados no Calendário de Conteúdo, por cliente — semana atual, mês atual e atraso acumulado.
        </p>
        {contentByClient.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sem dados</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <th className="py-1.5 pr-2 font-medium" rowSpan={2}>Cliente</th>
                  <th className="py-1.5 pr-2 font-medium text-center" colSpan={2}>Criativos</th>
                  <th className="py-1.5 pr-2 font-medium text-center" colSpan={2}>Vídeos</th>
                  <th className="py-1.5 pr-2 font-medium text-right" rowSpan={2}>Total do mês</th>
                  <th className="py-1.5 pr-2 font-medium text-right" rowSpan={2}>Atraso acumulado</th>
                </tr>
                <tr className="text-left text-xs text-muted-foreground border-b">
                  <th className="py-1 pr-2 font-normal text-right">Semana</th>
                  <th className="py-1 pr-2 font-normal text-right">Mês</th>
                  <th className="py-1 pr-2 font-normal text-right">Semana</th>
                  <th className="py-1 pr-2 font-normal text-right">Mês</th>
                </tr>
              </thead>
              <tbody>
                {contentByClient.map((e) => (
                  <tr key={e.accountId} className="border-b last:border-0">
                    <td className="py-1.5 pr-2 truncate max-w-[180px]">{e.clientName}</td>
                    <td className="py-1.5 pr-2 text-right">
                      {e.criativos ? `${e.criativos.entregueSemanaAtual}/${e.criativos.metaSemanal}` : '—'}
                    </td>
                    <td className="py-1.5 pr-2 text-right">
                      {e.criativos ? `${e.criativos.entregueMesAtual}/${e.criativos.metaMensal}` : '—'}
                    </td>
                    <td className="py-1.5 pr-2 text-right">
                      {e.videos ? `${e.videos.entregueSemanaAtual}/${e.videos.metaSemanal}` : '—'}
                    </td>
                    <td className="py-1.5 pr-2 text-right">
                      {e.videos ? `${e.videos.entregueMesAtual}/${e.videos.metaMensal}` : '—'}
                    </td>
                    <td className="py-1.5 pr-2 text-right font-medium">{e.totalMesFeito}/{e.totalMesMeta}</td>
                    <td className="py-1.5 pr-2 text-right">
                      {e.totalAtraso > 0 ? (
                        <button
                          type="button"
                          className="text-red-600 font-medium hover:underline"
                          onClick={() => setDrilldown({ accountId: e.accountId, clientName: e.clientName })}
                          title="Ver detalhamento semana a semana"
                        >
                          +{e.totalAtraso}
                        </button>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {contentAtrasado.length === 0 && (
              <p className="text-xs text-muted-foreground mt-2">Nenhum atraso de conteúdo acumulado.</p>
            )}
          </div>
        )}
      </Card>

      <ContentDeliveryDrilldownDialog
        accountId={drilldown?.accountId ?? null}
        clientName={drilldown?.clientName ?? ''}
        open={!!drilldown}
        onOpenChange={(v) => !v && setDrilldown(null)}
      />
    </div>
  );
}

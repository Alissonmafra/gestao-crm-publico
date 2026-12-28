import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useAgencyClients } from '@/hooks/useAgencyClients';
import type { AgencyStaff } from '@/hooks/useAgencyStaff';
import { useMonthlyPostCounts } from '@/hooks/useMonthlyPostCounts';
import { useAllAccountsVideoEdits } from '@/hooks/useAllAccountsVideoEdits';

type Item = { name: string; done?: number; plan?: number | null };

type Sector = 'sm' | 'vm' | 'tp';
const SECTORS: { key: Sector; label: string; field: 'sm_responsible_id' | 'vm_responsible_id' | 'tp_responsible_id' }[] = [
  { key: 'sm', label: 'Social Media', field: 'sm_responsible_id' },
  { key: 'vm', label: 'Video Maker', field: 'vm_responsible_id' },
  { key: 'tp', label: 'Tráfego Pago', field: 'tp_responsible_id' },
];

type Row = { id: string; name: string; jobTitle?: string | null; clients: string[]; items?: Item[]; unit?: string; bySector?: Record<Sector, number> };

function PersonRow({ row }: { row: Row }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border">
      <button className="flex w-full items-center gap-3 p-3 text-left" onClick={() => setOpen(!open)}>
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate">{row.name}</div>
          {row.jobTitle && <div className="text-xs text-muted-foreground">{row.jobTitle}</div>}
        </div>
        {row.bySector && (
          <div className="hidden sm:flex gap-1">
            {SECTORS.map((s) => row.bySector![s.key] > 0 && (
              <Badge key={s.key} variant="outline" className="text-xs">{s.label}: {row.bySector![s.key]}</Badge>
            ))}
          </div>
        )}
        {row.items && row.unit && (
          <Badge variant="outline" className="text-xs">
            No mês: {row.items.reduce((a, i) => a + (i.done || 0), 0)} de {row.items.reduce((a, i) => a + (i.plan || 0), 0)} {row.unit}
          </Badge>
        )}
        <Badge>{row.clients.length} {row.clients.length === 1 ? 'cliente' : 'clientes'}</Badge>
      </button>
      {open && (
        <div className="border-t p-3 flex flex-wrap gap-1">
          {row.items ? row.items.map((i) => (
            <Badge key={i.name} variant="secondary">{i.name} · {i.done ?? 0}/{i.plan ?? '—'} {row.unit}</Badge>
          )) : row.clients.length ? row.clients.map((c) => <Badge key={c} variant="secondary">{c}</Badge>)
            : <span className="text-sm text-muted-foreground">Nenhum cliente</span>}
        </div>
      )}
    </div>
  );
}

export function StaffPortfolioCard({ staff }: { staff: AgencyStaff[] }) {
  const { clients, isLoading } = useAgencyClients();
  const active = useMemo(() => clients.filter((c) => c.status === 'ativo'), [clients]);
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const now = new Date();
  const { getCounts } = useMonthlyPostCounts(now.getFullYear(), now.getMonth());
  const { logs } = useAllAccountsVideoEdits({ year: now.getFullYear(), month: now.getMonth() });
  const editsByAccount = useMemo(() => {
    const m = new Map<string, number>();
    logs.forEach((l) => m.set(l.account_id, (m.get(l.account_id) || 0) + (l.quantidade || 0)));
    return m;
  }, [logs]);
  const itemFor = (c: typeof active[number], key: Sector): Item | null => {
    if (key === 'sm') return { name: c.name, done: getCounts(c.account_id).total, plan: c.posts_per_month };
    if (key === 'vm') return { name: c.name, done: c.account_id ? editsByAccount.get(c.account_id) || 0 : 0, plan: c.videos_per_month };
    return null;
  };
  const UNIT: Record<Sector, string | undefined> = { sm: 'posts', vm: 'vídeos', tp: undefined };

  const sectorRows = (sector: typeof SECTORS[number]) => {
    const map = new Map<string, typeof active>();
    const none: typeof active = [];
    active.forEach((c) => {
      const id = c[sector.field];
      if (!id) { none.push(c); return; }
      map.set(id, [...(map.get(id) || []), c]);
    });
    const unit = UNIT[sector.key];
    const build = (cl: typeof active) => {
      const sorted = [...cl].sort((a, b) => a.name.localeCompare(b.name));
      return { clients: sorted.map((c) => c.name), items: unit ? sorted.map((c) => itemFor(c, sector.key)!) : undefined, unit };
    };
    const rows: Row[] = [...map.entries()].map(([id, cl]) => ({
      id, name: staffById.get(id)?.name || 'Funcionário removido', jobTitle: staffById.get(id)?.job_title, ...build(cl),
    })).sort((a, b) => b.clients.length - a.clients.length);
    return { rows, none: build(none) };
  };

  const allRows: Row[] = useMemo(() => {
    const map = new Map<string, { set: Set<string>; by: Record<Sector, number> }>();
    active.forEach((c) => SECTORS.forEach((s) => {
      const id = c[s.field];
      if (!id) return;
      const e = map.get(id) || { set: new Set<string>(), by: { sm: 0, vm: 0, tp: 0 } };
      e.set.add(c.name); e.by[s.key]++; map.set(id, e);
    }));
    return [...map.entries()].map(([id, e]) => ({
      id, name: staffById.get(id)?.name || 'Funcionário removido', jobTitle: staffById.get(id)?.job_title,
      clients: [...e.set].sort(), bySector: e.by,
    })).sort((a, b) => b.clients.length - a.clients.length);
  }, [active, staffById]);

  return (
    <Card className="mt-8">
      <CardHeader><CardTitle className="text-lg">Carteira por funcionário</CardTitle>
        <p className="text-sm text-muted-foreground">{active.length} clientes ativos. Clique na pessoa para ver os clientes. Em Social Media e Video Maker: entregue no mês atual / contratado por mês.</p>
      </CardHeader>
      <CardContent>
        {isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : (
          <Tabs defaultValue="all">
            <TabsList>
              <TabsTrigger value="all">Todos</TabsTrigger>
              {SECTORS.map((s) => <TabsTrigger key={s.key} value={s.key}>{s.label}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="all" className="space-y-2">
              {allRows.map((r) => <PersonRow key={r.id} row={r} />)}
            </TabsContent>
            {SECTORS.map((s) => {
              const { rows, none } = sectorRows(s);
              return (
                <TabsContent key={s.key} value={s.key} className="space-y-2">
                  {rows.map((r) => <PersonRow key={r.id} row={r} />)}
                  {none.clients.length > 0 && <PersonRow row={{ id: 'none', name: 'Sem responsável', ...none }} />}
                </TabsContent>
              );
            })}
          </Tabs>
        )}
      </CardContent>
    </Card>
  );
}

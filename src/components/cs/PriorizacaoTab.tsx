import { Fragment, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { clientEntryDate } from '@/lib/clientEntryDate';
import type { AgencyClient } from '@/types/agency-client';

const L = ['A', 'B', 'C'] as const;

export const ABC_LEGEND: Record<string, string> = {
  A: 'São estratégicos e têm maior impacto',
  B: 'São estratégicos, mas ainda não geram tanto impacto',
  C: 'Ainda não geram tanto impacto',
};
export const SPRINT_LEGEND: Record<string, string> = {
  A: 'Precisa de muita atenção',
  B: 'Resultado mediano',
  C: 'Satisfeito e validado',
};
export const MATRIX_LEGEND: Record<string, string> = {
  AA: 'Prioridade absoluta',
  AB: 'Prioridade, mas pode esperar',
  AC: 'Prioridade, mas o resultado já está validado',
  BA: 'Prioridade mediana, mas está em validação',
  BB: 'Prioridade mediana, mas pode melhorar',
  BC: 'Prioridade mediana, mas a gente sabe que dá resultado',
  CA: 'Prioridade mínima, está em validação',
  CB: 'Prioridade mínima, mas pode melhorar',
  CC: 'Prioridade mínima',
};
const ORDER = Object.keys(MATRIX_LEGEND);

const prioTone = (p: string) =>
  p[0] === 'A' ? 'bg-destructive/15 text-destructive border-destructive/30'
  : p[0] === 'B' ? 'bg-primary/15 text-primary border-primary/30'
  : 'bg-muted text-muted-foreground border-border';

type Row = AgencyClient & { curva_abc?: string | null; sprint?: string | null };

function dueDate(c: Row): string | null {
  const cur = c.contracts?.find((k) => k.is_current) ?? [...(c.contracts || [])].sort((a, b) => (b.end_date || '').localeCompare(a.end_date || ''))[0];
  return cur?.end_date || c.end_date || null;
}
function daysTo(d: string | null) {
  if (!d) return null;
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((new Date(d + 'T00:00:00').getTime() - t.getTime()) / 86400000);
}
const fmt = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '—');
const services = (c: Row) => [c.has_traffic_paid && 'Tráfego', c.has_social_media && 'Social Media', c.has_video_maker && 'Vídeo'].filter(Boolean).join(', ') || '—';
const pct = (n: number, t: number) => (t ? `${Math.round((n / t) * 100)}%` : '0%');

export function PriorizacaoTab({ clients }: { clients: Row[] }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [prio, setPrio] = useState<string>('all');
  const [onlyDue, setOnlyDue] = useState(false);

  const active = useMemo(() => clients.filter((c) => c.status === 'ativo'), [clients]);
  const total = active.length;

  const rows = useMemo(() => active.map((c) => {
    const d = dueDate(c);
    const days = daysTo(d);
    const p = c.curva_abc && c.sprint ? c.curva_abc + c.sprint : '';
    return { c, d, days, p, due: days !== null && days <= 60 };
  }), [active]);

  const count = (fn: (r: typeof rows[number]) => boolean) => rows.filter(fn).length;

  const filtered = rows
    .filter((r) => !search || r.c.name.toLowerCase().includes(search.toLowerCase()))
    .filter((r) => prio === 'all' || (prio === 'none' ? !r.p : r.p === prio))
    .filter((r) => !onlyDue || r.due)
    .sort((a, b) => (a.p ? ORDER.indexOf(a.p) : 99) - (b.p ? ORDER.indexOf(b.p) : 99) || a.c.name.localeCompare(b.c.name));

  const save = async (id: string, field: 'curva_abc' | 'sprint', value: string | null) => {
    const key = ['agency-clients'];
    const prev = qc.getQueryData<Row[]>(key);
    qc.setQueryData<Row[]>(key, (old) => (old || []).map((c) => (c.id === id ? { ...c, [field]: value } : c)));
    const { data, error } = await supabase.from('agency_clients').update({ [field]: value } as any).eq('id', id).select('id');
    if (error || !data?.length) {
      qc.setQueryData(key, prev);
      toast.error(error ? 'Erro ao salvar: ' + error.message : 'Não foi possível salvar (sem permissão).');
    }
  };

  const LetterSelect = ({ id, field, value }: { id: string; field: 'curva_abc' | 'sprint'; value?: string | null }) => (
    <Select value={value || 'none'} onValueChange={(v) => save(id, field, v === 'none' ? null : v)}>
      <SelectTrigger className="h-8 w-16"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">—</SelectItem>
        {L.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Matriz de Priorização</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-[auto_repeat(3,1fr)] gap-1 text-xs">
              <div className="p-1 text-muted-foreground">ABC \ Sprint</div>
              {L.map((s) => <div key={s} className="p-1 text-center font-semibold">{s}</div>)}
              {L.map((a) => (
                <Fragment key={a}>
                  <div className="p-1 font-semibold">{a}</div>
                  {L.map((s) => {
                    const k = a + s;
                    const n = count((r) => r.p === k);
                    return (
                      <button key={k} onClick={() => setPrio(prio === k ? 'all' : k)}
                        className={cn('rounded-md border p-2 text-center transition', prioTone(k), prio === k && 'ring-2 ring-ring')}>
                        <div className="font-bold">{k}</div>
                        <div>{n} · {pct(n, total)}</div>
                      </button>
                    );
                  })}
                </Fragment>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Sem classificação: {count((r) => !r.p)} · Vencendo (≤60 dias): {count((r) => r.due)}</p>
          </CardContent>
        </Card>
        <LegendCard title="Curva ABC" legend={ABC_LEGEND} counts={(k) => count((r) => r.c.curva_abc === k)} total={total} />
        <LegendCard title="Sprint" legend={SPRINT_LEGEND} counts={(k) => count((r) => r.c.sprint === k)} total={total} />
      </div>

      <LegendCard title="Legenda da Priorização" legend={MATRIX_LEGEND} counts={(k) => count((r) => r.p === k)} total={total} grid />

      <Card>
        <CardContent className="space-y-3 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input placeholder="Buscar cliente..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
            <Select value={prio} onValueChange={setPrio}>
              <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as priorizações</SelectItem>
                <SelectItem value="none">Sem classificação</SelectItem>
                {ORDER.map((k) => <SelectItem key={k} value={k}>{k} — {MATRIX_LEGEND[k]}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant={onlyDue ? 'default' : 'outline'} size="sm" onClick={() => setOnlyDue(!onlyDue)}>Só vencendo</Button>
            <span className="ml-auto text-xs text-muted-foreground">{filtered.length} de {total} clientes ativos</span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead><TableHead>Serviço</TableHead><TableHead>Entrada</TableHead>
                <TableHead>Vencimento</TableHead><TableHead>Dias p/ vencer</TableHead><TableHead>Renovação</TableHead>
                <TableHead>Curva ABC</TableHead><TableHead>Sprint</TableHead><TableHead>Priorização</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(({ c, d, days, p, due }) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-xs">{services(c)}</TableCell>
                  <TableCell>{fmt(clientEntryDate(c as any))}</TableCell>
                  <TableCell>{fmt(d)}</TableCell>
                  <TableCell>{days ?? '—'}</TableCell>
                  <TableCell>{due && <Badge variant="destructive">Vencendo</Badge>}</TableCell>
                  <TableCell><LetterSelect id={c.id} field="curva_abc" value={c.curva_abc} /></TableCell>
                  <TableCell><LetterSelect id={c.id} field="sprint" value={c.sprint} /></TableCell>
                  <TableCell>
                    {p ? <Badge variant="outline" className={prioTone(p)} title={MATRIX_LEGEND[p]}>{p}</Badge> : <span className="text-muted-foreground">—</span>}
                    {p && <div className="mt-0.5 text-[10px] text-muted-foreground">{MATRIX_LEGEND[p]}</div>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function LegendCard({ title, legend, counts, total, grid }: { title: string; legend: Record<string, string>; counts: (k: string) => number; total: number; grid?: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className={cn('gap-2 text-sm', grid ? 'grid sm:grid-cols-3' : 'space-y-2')}>
        {Object.entries(legend).map(([k, v]) => (
          <div key={k} className="flex items-start gap-2">
            <Badge variant="outline" className={cn('shrink-0', prioTone(k))}>{k}</Badge>
            <span className="flex-1 text-xs">{v}</span>
            <span className="text-xs text-muted-foreground whitespace-nowrap">{counts(k)} · {pct(counts(k), total)}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

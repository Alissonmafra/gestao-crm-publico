import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
import { Paperclip, MessageCircle } from 'lucide-react';
import { StatusDot } from '@/components/action-plan/StatusDot';
import { cn } from '@/lib/utils';
import logoAsset from '@/assets/agencia-ads-logo-2026.png.asset.json';
const logo = logoAsset.url;

const LABEL: Record<string, string> = {
  pendente: 'Pendente', em_andamento: 'Em andamento', aguardando_cliente: 'Aguardando você', em_revisao: 'Em revisão', concluido: 'Concluído',
};
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export default function PlanoPublico() {
  const { token } = useParams();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const { data: d, error: e } = await supabase.functions.invoke('action-plan-public', { body: { token } });
    if (e || d?.error) setError(d?.error || 'Este link não está disponível.');
    else setData(d);
  };
  useEffect(() => { load(); document.title = 'Plano de Ação | Sua Agência'; }, [token]);

  const toggle = async (id: string, done: boolean) => {
    setData((d: any) => ({ ...d, items: d.items.map((i: any) => (i.id === id ? { ...i, status: done ? 'concluido' : 'pendente' } : i)) }));
    await supabase.functions.invoke('action-plan-public', { body: { token, action: 'toggle', item_id: id, done } });
    load();
  };

  if (error) return <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center text-muted-foreground">{error}</div>;
  if (!data) return <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">Carregando...</div>;

  const p = data.permissions || {};
  const items = data.items as any[];
  const done = items.filter((i) => i.status === 'concluido').length;
  const total = items.length || data.totals.total;
  const pct = total ? Math.round(((items.length ? done : data.totals.done) / total) * 100) : 0;
  const groups = [
    ...data.sections.map((s: any) => ({ name: s.name, items: items.filter((i) => i.section_id === s.id) })),
    { name: 'Outras ações', items: items.filter((i) => !data.sections.find((s: any) => s.id === i.section_id)) },
  ].filter((g) => g.items.length);

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-4 py-10">
        <header className="mb-8 flex items-center justify-between">
          <img src={logo} alt="Sua Agência" className="h-8" />
          <span className="text-xs uppercase tracking-widest text-muted-foreground">Plano de Ação</span>
        </header>
        <h1 className="text-3xl font-bold tracking-tight">{data.account_name}</h1>
        <p className="mt-1 text-muted-foreground">{data.plan.name}</p>
        {data.plan.description && <p className="mt-2 text-sm text-muted-foreground">{data.plan.description}</p>}

        {p.progress !== false && (
          <div className="mt-6 rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-xs font-medium uppercase text-muted-foreground">Progresso geral</p>
                <p className="text-4xl font-bold text-primary">{pct}%</p>
              </div>
              {data.last_update && (
                <p className="text-right text-xs text-muted-foreground">Última atualização<br />{new Date(data.last_update).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
              )}
            </div>
            <Progress value={pct} className="mt-3 h-2.5" />
            <p className="mt-2 text-sm text-muted-foreground">{items.length ? done : data.totals.done} de {total} ações concluídas</p>
          </div>
        )}

        <div className="mt-8 space-y-6">
          {groups.map((g) => (
            <section key={g.name}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wide">{g.name}</h2>
                <span className="text-xs text-muted-foreground">{g.items.filter((i: any) => i.status === 'concluido').length}/{g.items.length}</span>
              </div>
              <div className="divide-y divide-border rounded-xl border border-border bg-card">
                {g.items.map((i: any) => {
                  const late = i.due_date && i.status !== 'concluido' && i.due_date < today();
                  const atts = (data.attachments || []).filter((a: any) => a.item_id === i.id);
                  const cms = (data.comments || []).filter((c: any) => c.item_id === i.id);
                  return (
                    <div key={i.id} className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {p.client_can_check
                          ? <Checkbox checked={i.status === 'concluido'} onCheckedChange={(v) => toggle(i.id, !!v)} />
                          : <StatusDot status={late ? 'atrasado' : i.status} />}
                        <div className="min-w-0 flex-1">
                          <p className={cn('text-sm font-medium', i.status === 'concluido' && 'text-muted-foreground')}>{i.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {late ? <span className="text-destructive">Atrasada</span> : LABEL[i.status]}
                            {i.responsible && ` • ${i.responsible}`}
                            {i.due_date && i.status !== 'concluido' && ` • até ${i.due_date.split('-').reverse().slice(0, 2).join('/')}`}
                            {i.status === 'concluido' && i.completed_at && ` • ${new Date(i.completed_at).toLocaleDateString('pt-BR')}`}
                          </p>
                        </div>
                      </div>
                      {(atts.length > 0 || cms.length > 0) && (
                        <div className="ml-7 mt-2 space-y-1">
                          {atts.map((a: any, k: number) => a.url && (
                            <a key={k} href={a.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-primary hover:underline"><Paperclip className="h-3 w-3" />{a.name}</a>
                          ))}
                          {cms.map((c: any, k: number) => (
                            <p key={k} className="flex gap-1 text-xs text-muted-foreground"><MessageCircle className="mt-0.5 h-3 w-3 shrink-0" /><span><b>{c.user_name}:</b> {c.content}</span></p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <footer className="mt-12 text-center text-xs text-muted-foreground">Sua Agência • Plano de Ação</footer>
      </div>
    </div>
  );
}

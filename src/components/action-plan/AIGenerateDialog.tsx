import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Sparkles, Upload, X, FileText, Loader2, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { apDb, todayStr } from '@/hooks/useActionPlans';
import { extractDocumentText } from '@/lib/extractDocumentText';

interface GeneratedItem {
  title: string;
  description?: string;
  priority?: 'baixa' | 'media' | 'alta' | 'urgente';
  due_offset_days?: number;
  responsible_role?: 'none' | 'tp' | 'sm' | 'vm' | 'cliente';
  checklist?: string[];
}
interface GeneratedSection { name: string; items: GeneratedItem[] }
interface GeneratedPlan { plan_name: string; plan_description?: string; sections: GeneratedSection[] }

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  accountId: string;
  onApplied: (planId: string) => void;
}

function addDays(base: string, n: number) {
  const d = new Date(`${base}T12:00:00`);
  d.setDate(d.getDate() + (n || 0));
  return d.toISOString().slice(0, 10);
}

export function AIGenerateDialog({ open, onOpenChange, accountId, onApplied }: Props) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [creating, setCreating] = useState(false);
  const [result, setResult] = useState<GeneratedPlan | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  const reset = () => {
    setFiles([]);
    setPastedText('');
    setResult(null);
    setExcluded(new Set());
  };

  const close = () => { onOpenChange(false); setTimeout(reset, 200); };

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    setFiles((prev) => [...prev, ...Array.from(list)]);
  };

  const removeFile = (idx: number) => setFiles((prev) => prev.filter((_, i) => i !== idx));

  const generate = async () => {
    if (files.length === 0 && !pastedText.trim()) {
      toast({ title: 'Envie ao menos um documento ou cole um texto', variant: 'destructive' });
      return;
    }
    setExtracting(true);
    let documentText = '';
    try {
      const parts: string[] = [];
      for (const f of files) {
        const text = await extractDocumentText(f);
        parts.push(`### Documento: ${f.name}\n${text}`);
      }
      if (pastedText.trim()) parts.push(`### Texto colado\n${pastedText.trim()}`);
      documentText = parts.join('\n\n');
    } catch (e: any) {
      setExtracting(false);
      toast({ title: 'Erro ao ler documento', description: e.message, variant: 'destructive' });
      return;
    }
    setExtracting(false);
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('action-plan-ai-generate', {
        body: { accountId, documentText },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setResult(data as GeneratedPlan);
    } catch (e: any) {
      toast({ title: 'Erro ao gerar plano com IA', description: e.message, variant: 'destructive' });
    } finally {
      setGenerating(false);
    }
  };

  const itemKey = (si: number, ii: number) => `${si}-${ii}`;
  const toggleItem = (si: number, ii: number) => {
    const k = itemKey(si, ii);
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  };

  const createPlan = async () => {
    if (!result) return;
    setCreating(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { data: ac } = await supabase.from('agency_clients')
        .select('sm_responsible_id,vm_responsible_id,tp_responsible_id,status')
        .eq('account_id', accountId).order('created_at', { ascending: false });
      const client: any = (ac || []).find((c: any) => c.status !== 'cancelado') || (ac || [])[0] || {};
      const roleStaff: Record<string, string | null> = {
        tp: client.tp_responsible_id ?? null, sm: client.sm_responsible_id ?? null, vm: client.vm_responsible_id ?? null,
      };
      const today = todayStr();

      const { data: plan, error: planErr } = await apDb.from('client_action_plans')
        .insert({ account_id: accountId, name: result.plan_name || 'Plano gerado por IA', description: result.plan_description || null, start_date: today, created_by: u.user?.id })
        .select().single();
      if (planErr) throw planErr;

      for (const [si, sec] of result.sections.entries()) {
        const sectionItems = sec.items.filter((_, ii) => !excluded.has(itemKey(si, ii)));
        if (sectionItems.length === 0) continue;
        const { data: ns, error: secErr } = await apDb.from('client_action_plan_sections')
          .insert({ action_plan_id: plan.id, name: sec.name, position: si }).select().single();
        if (secErr) throw secErr;

        for (const [ii, it] of sectionItems.entries()) {
          const role = it.responsible_role || 'none';
          const isClient = role === 'cliente';
          const { data: ni, error: itemErr } = await apDb.from('client_action_plan_items').insert({
            action_plan_id: plan.id, section_id: ns.id, title: it.title, description: it.description || null,
            priority: it.priority || 'media', position: ii, responsible_type: isClient ? 'cliente' : 'staff',
            status: isClient ? 'aguardando_cliente' : 'pendente',
            assigned_to_staff_id: isClient ? null : (roleStaff[role] ?? null),
            client_responsible: isClient,
            assigned_staff_ids: !isClient && roleStaff[role] ? [roleStaff[role] as string] : [],
            start_date: today, due_date: addDays(today, it.due_offset_days || 0), created_by: u.user?.id,
          }).select().single();
          if (itemErr) throw itemErr;
          const cl = it.checklist || [];
          if (ni && cl.length) {
            await apDb.from('client_action_plan_checklist').insert(cl.map((label, idx) => ({ item_id: ni.id, title: label, position: idx })));
          }
        }
      }

      toast({ title: 'Plano gerado com sucesso' });
      onApplied(plan.id);
      close();
    } catch (e: any) {
      toast({ title: 'Erro ao criar plano', description: e.message, variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const ROLE_LABELS: Record<string, string> = { none: 'Sem responsável', tp: 'Tráfego Pago', sm: 'Social Media', vm: 'Vídeo Maker', cliente: 'Cliente' };
  const PRIORITY_LABELS: Record<string, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta', urgente: 'Urgente' };
  const totalItems = result?.sections.reduce((n, s) => n + s.items.length, 0) || 0;
  const totalExcluded = excluded.size;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : close())}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" />Gerar Plano de Ação com IA</DialogTitle>
          <DialogDescription>
            {result ? 'Revise as ações geradas antes de criar o plano. Desmarque o que não fizer sentido.' : 'Envie briefings, propostas, atas de reunião ou relatórios — a IA lê o conteúdo e monta o plano de ação.'}
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <div className="space-y-4">
            <div>
              <Label>Documentos</Label>
              <input ref={fileInputRef} type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden"
                onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 flex w-full flex-col items-center gap-2 rounded-md border-2 border-dashed border-border p-6 text-center hover:bg-muted/40"
              >
                <Upload className="h-6 w-6 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Clique para escolher arquivos — PDF, DOCX, TXT ou MD</span>
              </button>
              {files.length > 0 && (
                <div className="mt-2 space-y-1">
                  {files.map((f, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-md bg-muted/40 px-2 py-1.5 text-sm">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{f.name}</span>
                      <button type="button" onClick={() => removeFile(i)} className="text-muted-foreground hover:text-destructive"><X className="h-4 w-4" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <Label>Ou cole um texto (opcional, soma com os arquivos)</Label>
              <Textarea rows={5} value={pastedText} onChange={(e) => setPastedText(e.target.value)} placeholder="Cole aqui um briefing, resumo de reunião, etc." />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nome do plano</Label>
              <Input value={result.plan_name} onChange={(e) => setResult({ ...result, plan_name: e.target.value })} />
            </div>
            <p className="text-xs text-muted-foreground">{totalItems - totalExcluded} de {totalItems} ações selecionadas</p>
            {result.sections.map((sec, si) => (
              <div key={si} className="space-y-1 rounded-md border border-border p-3">
                <p className="text-sm font-semibold uppercase tracking-wide">{sec.name}</p>
                {sec.items.map((it, ii) => {
                  const k = itemKey(si, ii);
                  const off = excluded.has(k);
                  return (
                    <div key={ii} className={`flex items-start gap-2 rounded px-2 py-1.5 ${off ? 'opacity-40' : ''}`}>
                      <Checkbox checked={!off} onCheckedChange={() => toggleItem(si, ii)} className="mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{it.title}</p>
                        {it.description && <p className="text-xs text-muted-foreground">{it.description}</p>}
                        <p className="text-[11px] text-muted-foreground">
                          {ROLE_LABELS[it.responsible_role || 'none']} • {PRIORITY_LABELS[it.priority || 'media']} • +{it.due_offset_days ?? 0}d
                          {it.checklist?.length ? ` • ${it.checklist.length} itens de checklist` : ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          {result ? (
            <>
              <Button variant="ghost" onClick={() => setResult(null)}><ArrowLeft className="mr-1 h-4 w-4" />Gerar de novo</Button>
              <Button onClick={createPlan} disabled={creating || totalExcluded === totalItems}>
                {creating ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1 h-4 w-4" />}
                Criar plano
              </Button>
            </>
          ) : (
            <Button onClick={generate} disabled={extracting || generating} className="ml-auto">
              {(extracting || generating) ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1 h-4 w-4" />}
              {extracting ? 'Lendo documentos...' : generating ? 'Gerando plano...' : 'Gerar plano'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

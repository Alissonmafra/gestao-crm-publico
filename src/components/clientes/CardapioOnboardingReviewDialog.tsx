import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

interface OnboardingTask {
  id: string;
  title: string;
  status: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  accountId: string | null;
}

// "Marcar onboarding como já realizado" — pra clientes antigos cujo onboarding do
// Cardápio Digital já foi feito manualmente antes do sistema existir. Conclui em lote
// os itens marcados (respeita dependências via bulk_complete_cardapio_onboarding).
export function CardapioOnboardingReviewDialog({ open, onOpenChange, accountId }: Props) {
  const queryClient = useQueryClient();
  const [tasks, setTasks] = useState<OnboardingTask[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !accountId) return;
    setLoading(true);
    (async () => {
      const { data: tmpl } = await supabase
        .from('agency_task_templates')
        .select('id')
        .eq('name', 'Onboarding – Cardápio Digital')
        .maybeSingle();
      if (!tmpl) { setTasks([]); setLoading(false); return; }
      const { data } = await supabase
        .from('agency_tasks')
        .select('id, title, status')
        .eq('account_id', accountId)
        .eq('template_id', tmpl.id)
        .neq('status', 'concluido')
        .order('due_date');
      const rows = (data || []) as OnboardingTask[];
      setTasks(rows);
      setSelected(new Set(rows.map((t) => t.id))); // pré-marcado: assume que tudo já foi feito
      setLoading(false);
    })();
  }, [open, accountId]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const confirm = async () => {
    if (!accountId || selected.size === 0) { onOpenChange(false); return; }
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('bulk_complete_cardapio_onboarding' as any, {
        p_account_id: accountId,
        p_task_ids: Array.from(selected),
      });
      if (error) throw error;
      toast.success(`${data ?? 0} card(s) de onboarding marcado(s) como concluído(s).`);
      queryClient.invalidateQueries({ queryKey: ['agency-tasks'] });
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e.message || 'Erro ao concluir os cards');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Marcar onboarding do Cardápio como já realizado</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Desmarque os itens que ainda não foram feitos de verdade — só os marcados abaixo serão concluídos.
        </p>
        <div className="space-y-2 max-h-80 overflow-y-auto py-2">
          {loading && <p className="text-sm text-muted-foreground">Carregando...</p>}
          {!loading && tasks.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum card de onboarding em aberto.</p>
          )}
          {tasks.map((t) => (
            <div key={t.id} className="flex items-center gap-2">
              <Checkbox checked={selected.has(t.id)} onCheckedChange={() => toggle(t.id)} />
              <Label className="text-sm font-normal cursor-pointer" onClick={() => toggle(t.id)}>
                {t.title}
              </Label>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={confirm} disabled={saving || tasks.length === 0}>
            Concluir {selected.size > 0 ? `(${selected.size})` : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

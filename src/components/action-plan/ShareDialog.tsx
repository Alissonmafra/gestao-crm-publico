import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Copy, RefreshCw } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { apDb } from '@/hooks/useActionPlans';
import { supabase } from '@/integrations/supabase/client';

const PERMS: { key: string; label: string }[] = [
  { key: 'progress', label: 'Progresso' },
  { key: 'tasks', label: 'Tarefas' },
  { key: 'responsibles', label: 'Responsáveis' },
  { key: 'deadlines', label: 'Prazos' },
  { key: 'attachments', label: 'Anexos' },
  { key: 'comments', label: 'Comentários compartilhados' },
  { key: 'client_can_check', label: 'Cliente pode marcar ações como concluídas' },
];

function newToken() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function ShareDialog({ planId, open, onOpenChange }: { planId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { toast } = useToast();
  const [share, setShare] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data } = await apDb.from('client_action_plan_shares').select('*').eq('action_plan_id', planId).maybeSingle();
    if (data) setShare(data);
    else {
      const { data: u } = await supabase.auth.getUser();
      const { data: created, error } = await apDb.from('client_action_plan_shares')
        .insert({ action_plan_id: planId, token: newToken(), created_by: u.user?.id }).select().single();
      if (error) toast({ title: 'Erro ao gerar link', description: error.message, variant: 'destructive' });
      setShare(created);
    }
    setLoading(false);
  };
  useEffect(() => { if (open) load(); }, [open, planId]);

  const update = async (u: any) => {
    setShare((s: any) => ({ ...s, ...u }));
    const { error } = await apDb.from('client_action_plan_shares').update(u).eq('id', share.id);
    if (error) toast({ title: 'Erro ao salvar', description: error.message, variant: 'destructive' });
  };

  const url = share ? `${window.location.origin}/plano/${share.token}` : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Compartilhar plano</DialogTitle>
          <DialogDescription>O cliente acompanha o andamento pelo link, sem precisar entrar no CRM.</DialogDescription>
        </DialogHeader>
        {loading || !share ? <p className="text-sm text-muted-foreground">Carregando...</p> : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>Link ativo</Label>
              <Switch checked={share.is_active} onCheckedChange={(v) => update({ is_active: v })} />
            </div>
            <div className="flex gap-2">
              <Input readOnly value={url} className={share.is_active ? '' : 'opacity-50'} />
              <Button variant="outline" size="icon" onClick={() => { navigator.clipboard.writeText(url); toast({ title: 'Link copiado' }); }}><Copy className="h-4 w-4" /></Button>
            </div>
            <div className="space-y-2 rounded-md border border-border p-3">
              <p className="text-xs font-semibold uppercase text-muted-foreground">O cliente pode ver</p>
              {PERMS.map((p) => (
                <label key={p.key} className="flex items-center justify-between text-sm">
                  {p.label}
                  <Switch checked={!!share.permissions?.[p.key]} onCheckedChange={(v) => update({ permissions: { ...share.permissions, [p.key]: v } })} />
                </label>
              ))}
              <p className="pt-1 text-[11px] text-muted-foreground">Comentários internos nunca aparecem no link.</p>
            </div>
            <Button variant="outline" className="w-full" onClick={() => { if (confirm('Gerar um link novo? O link atual deixará de funcionar.')) update({ token: newToken() }); }}>
              <RefreshCw className="mr-2 h-4 w-4" />Gerar link novo
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

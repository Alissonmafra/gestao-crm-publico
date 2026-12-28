import { useState, useEffect } from 'react';
import { Bot, Copy, Check, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { toast } from 'sonner';

interface WhatsAppInstanceRow {
  id: string;
  instance_name: string | null;
  connected_phone: string | null;
  status: string;
  is_agent_instance: boolean;
}

export function KanbanAgentButton() {
  const { currentAccountId } = useCurrentAccount();
  const [open, setOpen] = useState(false);
  const [instances, setInstances] = useState<WhatsAppInstanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  const agentInstance = instances.find((i) => i.is_agent_instance);
  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-crm-agent`;

  useEffect(() => { if (open && currentAccountId) loadInstances(); }, [open, currentAccountId]);

  async function loadInstances() {
    setLoading(true);
    try {
      // Agente é global à agência: busca todas as instâncias marcadas como agente,
      // independente da conta atualmente selecionada no CRM.
      const { data, error } = await supabase
        .from('whatsapp_instances')
        .select('id, instance_name, connected_phone, status, is_agent_instance')
        .eq('is_agent_instance', true)
        .order('created_at', { ascending: true });
      if (error) throw error;
      setInstances((data || []) as WhatsAppInstanceRow[]);
    } catch { toast.error('Erro ao carregar instâncias WhatsApp'); }
    finally { setLoading(false); }
  }

  async function toggleAgentInstance(instanceId: string, currentValue: boolean) {
    setSaving(instanceId);
    try {
      if (!currentValue) {
        await supabase.from('whatsapp_instances').update({ is_agent_instance: false }).eq('account_id', currentAccountId!);
      }
      const { error } = await supabase.from('whatsapp_instances').update({ is_agent_instance: !currentValue }).eq('id', instanceId);
      if (error) throw error;
      await loadInstances();
      toast.success(!currentValue ? 'Instância configurada como agente CRM!' : 'Instância removida do agente CRM');
    } catch { toast.error('Erro ao salvar configuração'); }
    finally { setSaving(null); }
  }

  async function copyWebhookUrl() {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { toast.error('Não foi possível copiar. Copie manualmente.'); }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}
        className={agentInstance ? 'border-green-500 text-green-700 hover:bg-green-50' : 'border-dashed text-muted-foreground hover:text-foreground'}
      >
        <Bot size={16} className="mr-2" />
        {agentInstance ? 'Agente ativo' : 'Agente WA'}
        {agentInstance && <span className="ml-2 h-2 w-2 rounded-full bg-green-500" />}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Agente CRM via WhatsApp</DialogTitle>
            <DialogDescription>
              Envie áudios ou textos pelo WhatsApp para criar e atualizar leads no Kanban automaticamente usando IA.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 mt-2">
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Instância WhatsApp do agente</h3>
              {loading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 size={16} className="animate-spin" />
                  Carregando instâncias...
                </div>
              ) : instances.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma instância WhatsApp encontrada. Conecte um número em Admin → Agente de Tarefas (WA).
                </p>
              ) : (
                <div className="space-y-2">
                  {instances.map((inst) => (
                    <div key={inst.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex-shrink-0 h-2 w-2 rounded-full bg-green-500" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {inst.instance_name || 'Sem nome'}
                          </p>
                          {inst.connected_phone && (
                            <p className="text-xs text-muted-foreground">+{inst.connected_phone}</p>
                          )}
                        </div>
                        {inst.is_agent_instance && (
                          <Badge variant="default" className="flex-shrink-0 text-[10px]">Agente</Badge>
                        )}
                      </div>
                      <Button size="sm" variant={inst.is_agent_instance ? 'outline' : 'secondary'} onClick={() => toggleAgentInstance(inst.id, inst.is_agent_instance)} className="flex-shrink-0">
                        {saving === inst.id ? <Loader2 size={14} className="animate-spin" /> : inst.is_agent_instance ? 'Remover' : 'Usar como agente'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {agentInstance && (
              <div className="space-y-3">
                <h3 className="text-sm font-medium">URL do Webhook (Evolution API)</h3>
                <div className="flex items-center gap-2 rounded-md border bg-muted px-3 py-2">
                  <code className="text-xs flex-1 break-all font-mono text-muted-foreground">
                    {webhookUrl}
                  </code>
                  <Button size="icon" variant="ghost" onClick={copyWebhookUrl}>
                    {copied ? <Check size={16} className="text-green-600" /> : <Copy size={16} />}
                  </Button>
                </div>
              </div>
            )}

            <div className="rounded-md border p-3 space-y-2">
              <button type="button" className="flex items-center gap-2 w-full text-left" onClick={() => setShowInstructions((v) => !v)}>
                <span className="text-sm font-medium">Como usar o agente</span>
                {showInstructions ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {showInstructions && (
                <div className="space-y-2 text-sm text-muted-foreground pt-1">
                  <p>
                    <strong>Criar lead por texto:</strong><br />
                    João Silva, tel 11999999999, interesse em gestão de tráfego, São Paulo/SP
                  </p>
                  <p>
                    <strong>Criar lead por áudio:</strong><br />
                    Grave um áudio falando as informações. O agente transcreve automaticamente usando IA.
                  </p>
                  <p>
                    <strong>Atualizar lead existente:</strong><br />
                    Atualizar 11999999999 — mover para Proposta Enviada, valor 3000
                  </p>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

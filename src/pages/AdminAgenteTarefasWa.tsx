import { useState, useEffect, useCallback } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  Bot,
  Loader2,
  RefreshCw,
  CheckCircle,
  XCircle,
  Copy,
  Check,
  Plus,
  Trash2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

interface WaInstance {
  id: string;
  instance_name: string | null;
  connected_phone: string | null;
  status: 'pending_qr' | 'connected' | 'disconnected';
  qr_code_data: string | null;
  is_agent_instance: boolean;
  account_id: string | null;
  openai_model: string;
}

const OPENAI_MODELS: { value: string; label: string }[] = [
  { value: 'gpt-4o-mini', label: 'gpt-4o-mini — Rápido e barato (padrão)' },
  { value: 'gpt-4o', label: 'gpt-4o — Equilibrado' },
  { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini — Mais novo e barato' },
  { value: 'gpt-4.1', label: 'gpt-4.1 — Mais preciso' },
];

function statusDotClass(status: string) {
  if (status === 'connected') return 'bg-green-500';
  if (status === 'pending_qr') return 'bg-yellow-400';
  return 'bg-gray-300';
}
function statusLabel(status: string) {
  if (status === 'connected') return 'Conectado';
  if (status === 'pending_qr') return 'Aguardando QR';
  return 'Desconectado';
}

export default function AdminAgenteTarefasWa() {
  const [defaultAccountId, setDefaultAccountId] = useState<string>('');
  const [instances, setInstances] = useState<WaInstance[]>([]);
  const [expandedQR, setExpandedQR] = useState<string | null>(null);
  const [instanceName, setInstanceName] = useState('');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [togglingAgent, setTogglingAgent] = useState<string | null>(null);
  const [refreshingQR, setRefreshingQR] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savingModelId, setSavingModelId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [restartingId, setRestartingId] = useState<string | null>(null);

  const webhookUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-crm-agent`;

  const loadDefaultAccount = useCallback(async () => {
    // Escolhe uma conta padrão (Sua Agência / admin) para vincular novas instâncias.
    // A tela mostra instâncias de agente de TODAS as contas (visão global).
    const { data } = await supabase.from('accounts').select('id, name').order('name');
    const list = data || [];
    const agencia = list.find(
      (a) => a.name.toLowerCase().includes('agencia') || a.name.toLowerCase().includes('admin'),
    );
    setDefaultAccountId(agencia?.id || list[0]?.id || '');
  }, []);

  const loadInstances = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await supabase
        .from('whatsapp_instances')
        .select(
          'id, instance_name, connected_phone, status, qr_code_data, is_agent_instance, account_id, openai_model',
        )
        .eq('is_agent_instance', true)
        .order('created_at', { ascending: true });
      setInstances(((data as WaInstance[]) ?? []));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDefaultAccount();
    loadInstances();
  }, [loadDefaultAccount, loadInstances]);

  useEffect(() => {
    const hasPending = instances.some((i) => i.status === 'pending_qr');
    if (!hasPending) return;
    const t = setInterval(() => {
      if (!document.hidden) loadInstances();
    }, 8000);
    return () => clearInterval(t);
  }, [instances, loadInstances]);

  async function handleCreateInstance() {
    if (!instanceName.trim()) {
      toast.error('Digite um nome para a instância');
      return;
    }
    if (!defaultAccountId) {
      toast.error('Conta padrão não encontrada');
      return;
    }
    setCreating(true);
    const normalizedName = instanceName.trim().toLowerCase().replace(/\s+/g, '-');
    let createdDbId: string | null = null;
    try {
      const { data: exists } = await supabase
        .from('whatsapp_instances')
        .select('id')
        .eq('instance_name', normalizedName)
        .limit(1);
      if (exists && exists.length > 0) {
        toast.error('Já existe uma instância com esse nome.');
        setCreating(false);
        return;
      }

      const { data: dbInstance, error: dbError } = await supabase
        .from('whatsapp_instances')
        .insert({
          instance_name: normalizedName,
          status: 'pending_qr',
          account_id: defaultAccountId,
          is_agent_instance: false, // ativado manualmente após conectar
        })
        .select('id')
        .single();
      if (dbError) throw dbError;
      createdDbId = dbInstance.id;

      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'create',
          instanceName: normalizedName,
          dbInstanceId: dbInstance.id,
        },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Erro ao criar instância');

      toast.success('Instância criada! Escaneie o QR Code e depois ative como agente.');
      setInstanceName('');
      setShowNewForm(false);
      setExpandedQR(dbInstance.id);
      await loadInstances();
    } catch (err: any) {
      if (createdDbId) {
        await supabase.from('whatsapp_instances').delete().eq('id', createdDbId);
      }
      toast.error(err.message || 'Erro ao criar instância');
    } finally {
      setCreating(false);
    }
  }

  async function handleRefreshQR(inst: WaInstance) {
    setRefreshingQR(inst.id);
    try {
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'refresh',
          instanceName: inst.instance_name,
          dbInstanceId: inst.id,
        },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Erro ao gerar QR');
      toast.info('QR Code atualizado');
      await loadInstances();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao atualizar QR Code');
    } finally {
      setRefreshingQR(null);
    }
  }

  async function handleToggleAgent(inst: WaInstance) {
    setTogglingAgent(inst.id);
    try {
      const newValue = !inst.is_agent_instance;
      // Só uma instância pode ser o agente ativo em toda a agência
      if (newValue) {
        await supabase
          .from('whatsapp_instances')
          .update({ is_agent_instance: false })
          .eq('is_agent_instance', true);
      }
      const { error } = await supabase
        .from('whatsapp_instances')
        .update({ is_agent_instance: newValue })
        .eq('id', inst.id);
      if (error) throw error;
      toast.success(newValue ? 'Instância marcada como agente!' : 'Agente desativado');
      await loadInstances();
    } catch {
      toast.error('Erro ao salvar configuração');
    } finally {
      setTogglingAgent(null);
    }
  }

  async function handleDeleteInstance(inst: WaInstance) {
    setDeletingId(inst.id);
    try {
      try {
        await supabase.functions.invoke('whatsapp-evolution', {
          body: {
            action: 'delete',
            instanceName: inst.instance_name,
            dbInstanceId: inst.id,
          },
        });
      } catch (e) {
        console.warn('Falha ao deletar na Evolution:', e);
      }
      await supabase.from('whatsapp_instances').delete().eq('id', inst.id);
      toast.success('Instância excluída');
      if (expandedQR === inst.id) setExpandedQR(null);
      await loadInstances();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao excluir instância');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleChangeModel(inst: WaInstance, model: string) {
    if (model === inst.openai_model) return;
    setSavingModelId(inst.id);
    setInstances((prev) =>
      prev.map((i) => (i.id === inst.id ? { ...i, openai_model: model } : i)),
    );
    try {
      const { error } = await supabase
        .from('whatsapp_instances')
        .update({ openai_model: model })
        .eq('id', inst.id);
      if (error) throw error;
      toast.success('Modelo atualizado');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar modelo');
      await loadInstances();
    } finally {
      setSavingModelId(null);
    }
  }

  async function handleRestartInstance(inst: WaInstance) {
    if (!inst.instance_name) return;
    setRestartingId(inst.id);
    try {
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: { action: 'restart_instance', instanceName: inst.instance_name },
      });
      if (error) throw error;
      if (data?.qrRequired) {
        toast.warning('Instância reiniciada — escaneie o QR novamente.');
      } else if (data?.success) {
        toast.success(`Instância ${inst.instance_name} reiniciada.`);
      } else {
        toast.error('Não foi possível reiniciar a instância.');
      }
      await loadInstances();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao reiniciar instância');
    } finally {
      setRestartingId(null);
    }
  }

  async function copyWebhookUrl() {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Não foi possível copiar');
    }
  }

  // Instâncias de agente + candidatas (as que não têm agente ativo ainda, para permitir ativar)
  const [candidates, setCandidates] = useState<WaInstance[]>([]);
  const loadCandidates = useCallback(async () => {
    const { data } = await supabase
      .from('whatsapp_instances')
      .select(
        'id, instance_name, connected_phone, status, qr_code_data, is_agent_instance, account_id, openai_model',
      )
      .eq('is_agent_instance', false)
      .eq('status', 'connected')
      .order('created_at', { ascending: true });
    setCandidates(((data as WaInstance[]) ?? []));
  }, []);

  useEffect(() => {
    loadCandidates();
  }, [loadCandidates, instances]);

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-4xl space-y-6">
        <div className="flex items-center gap-3">
          <Bot className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold">Agente de Tarefas (WhatsApp)</h1>
            <p className="text-muted-foreground">
              Número que a sua equipe usa para criar tarefas, lançar atividades comerciais e receber lembretes. Único para toda a agência.
            </p>
          </div>
        </div>

        {loading && instances.length === 0 ? (
          <div className="flex justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            {instances.length === 0 && (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum número está ativo como agente ainda. Conecte um novo número abaixo ou ative um número já conectado.
                </CardContent>
              </Card>
            )}

            {instances.map((inst) => (
              <Card key={inst.id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={`h-2.5 w-2.5 rounded-full ${statusDotClass(inst.status)}`} />
                      <CardTitle className="text-lg">{inst.instance_name}</CardTitle>
                      {inst.is_agent_instance && <Badge variant="secondary">Agente ativo</Badge>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-muted-foreground">{statusLabel(inst.status)}</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Reiniciar instância (destrava webhook parado)"
                        onClick={() => handleRestartInstance(inst)}
                        disabled={restartingId === inst.id}
                      >
                        {restartingId === inst.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" disabled={deletingId === inst.id} title="Excluir instância">
                            {deletingId === inst.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4 text-destructive" />
                            )}
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Excluir instância?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Isso desconecta o número e remove a instância "{inst.instance_name}". Esta ação não pode ser desfeita.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDeleteInstance(inst)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Excluir
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                  {inst.connected_phone && <CardDescription>+{inst.connected_phone}</CardDescription>}
                </CardHeader>
                <CardContent className="space-y-4">
                  {inst.status === 'connected' && (
                    <div className="flex items-center gap-2 text-green-600">
                      <CheckCircle className="h-5 w-5" />
                      <span>WhatsApp conectado e pronto</span>
                    </div>
                  )}
                  {inst.status === 'disconnected' && (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <XCircle className="h-5 w-5" />
                        <span>Desconectado</span>
                      </div>
                      <Button onClick={() => handleRefreshQR(inst)} disabled={refreshingQR === inst.id}>
                        {refreshingQR === inst.id && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                        Reconectar
                      </Button>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t pt-4">
                    <p className="text-sm text-muted-foreground">
                      {inst.is_agent_instance
                        ? 'Este número recebe os comandos da equipe'
                        : 'Ativar como agente da agência'}
                    </p>
                    <Button
                      variant={inst.is_agent_instance ? 'destructive' : 'default'}
                      onClick={() => handleToggleAgent(inst)}
                      disabled={togglingAgent === inst.id || inst.status !== 'connected'}
                    >
                      {togglingAgent === inst.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : inst.is_agent_instance ? (
                        'Desativar'
                      ) : (
                        'Ativar agente'
                      )}
                    </Button>
                  </div>

                  {inst.is_agent_instance && (
                    <div className="border-t pt-4 space-y-4">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium flex items-center gap-2">
                          Modelo OpenAI
                          {savingModelId === inst.id && (
                            <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                          )}
                        </Label>
                        <Select
                          value={inst.openai_model || 'gpt-4o-mini'}
                          onValueChange={(v) => handleChangeModel(inst, v)}
                          disabled={savingModelId === inst.id}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {OPENAI_MODELS.map((m) => (
                              <SelectItem key={m.value} value={m.value}>
                                {m.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                          Define qual modelo o agente usa para interpretar mensagens.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="font-medium text-sm">URL do Webhook — configure na Evolution API</p>
                        <div className="flex items-center gap-2">
                          <code className="flex-1 text-xs bg-muted p-2 rounded break-all">{webhookUrl}</code>
                          <Button size="sm" variant="outline" onClick={copyWebhookUrl}>
                            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}

            {candidates.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Ativar um número já conectado</CardTitle>
                  <CardDescription>
                    Números conectados no CRM que podem ser promovidos a agente da agência.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {candidates.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-2 w-2 rounded-full bg-green-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{c.instance_name}</p>
                          {c.connected_phone && (
                            <p className="text-xs text-muted-foreground">+{c.connected_phone}</p>
                          )}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleToggleAgent(c)}
                        disabled={togglingAgent === c.id}
                      >
                        {togglingAgent === c.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          'Usar como agente'
                        )}
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {!showNewForm ? (
              <Button variant="outline" onClick={() => setShowNewForm(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Conectar novo número
              </Button>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Conectar novo número</CardTitle>
                  <CardDescription>Escolha um nome para identificar esta instância</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="instanceName">Nome da instância</Label>
                    <Input
                      id="instanceName"
                      placeholder="ex: agente-agencia"
                      value={instanceName}
                      onChange={(e) => setInstanceName(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Use apenas letras minúsculas, números e hífens
                    </p>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => { setShowNewForm(false); setInstanceName(''); }}>
                      Cancelar
                    </Button>
                    <Button onClick={handleCreateInstance} disabled={creating}>
                      {creating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      {creating ? 'Criando...' : 'Criar e gerar QR Code'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Área de QR para instâncias pending_qr desta lista de agentes */}
            {instances.filter((i) => i.status === 'pending_qr').map((inst) => (
              <Card key={`qr-${inst.id}`}>
                <CardHeader>
                  <CardTitle className="text-base">QR Code — {inst.instance_name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        const next = expandedQR === inst.id ? null : inst.id;
                        setExpandedQR(next);
                        if (next && !inst.qr_code_data && refreshingQR !== inst.id) {
                          handleRefreshQR(inst);
                        }
                      }}
                    >
                      {expandedQR === inst.id ? 'Ocultar QR Code' : 'Mostrar QR Code'}
                    </Button>
                    {expandedQR === inst.id && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRefreshQR(inst)}
                        disabled={refreshingQR === inst.id}
                      >
                        {refreshingQR === inst.id ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4 mr-2" />
                        )}
                        Atualizar QR
                      </Button>
                    )}
                  </div>
                  {expandedQR === inst.id && (
                    <div className="flex flex-col items-center gap-3">
                      {inst.qr_code_data ? (
                        <div className="bg-white p-4 rounded-lg">
                          {inst.qr_code_data.startsWith('data:image') ? (
                            <img src={inst.qr_code_data} alt="QR Code" className="w-64 h-64" />
                          ) : (
                            <QRCodeSVG value={inst.qr_code_data} size={256} />
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground py-8">
                          <Loader2 className="h-6 w-6 animate-spin" />
                          <span>
                            {refreshingQR === inst.id ? 'Gerando QR Code...' : 'QR Code ainda não disponível.'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Como a equipe usa</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="font-medium">Criar tarefa:</p>
              <p className="text-muted-foreground">
                "Criar tarefa: fazer prospecção segunda 08h, prioridade alta"
              </p>
            </div>
            <div>
              <p className="font-medium">Consultar tarefas:</p>
              <p className="text-muted-foreground">
                "Quais tarefas eu tenho vencidas hoje?"
              </p>
            </div>
            <div>
              <p className="font-medium">Lançar atividade comercial:</p>
              <p className="text-muted-foreground">
                "Reunião agendada dia 30/06 às 06h vindo de indicação"
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

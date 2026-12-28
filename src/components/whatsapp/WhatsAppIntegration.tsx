import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { WhatsAppInstance } from '@/types/lead';
import { toast } from 'sonner';
import { Loader2, RefreshCw, CheckCircle, XCircle, QrCode as QrCodeIcon, AlertCircle, Wifi, WifiOff, Clock } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

interface ConnectionStatus {
  evolution: {
    status: string;
    connected: boolean;
  };
  database: {
    status: string;
    connected_phone: string | null;
    last_webhook_at: string | null;
    last_webhook_minutes_ago: number | null;
  };
  issues: string[];
  healthy: boolean;
}

export function WhatsAppIntegration() {
  const { currentAccountId } = useCurrentAccount();
  const [instance, setInstance] = useState<WhatsAppInstance | null>(null);
  const [loading, setLoading] = useState(false);
  const [instanceName, setInstanceName] = useState('');
  // ETAPA 6: Estado para controlar tentativas de reconexão
  const [retryCount, setRetryCount] = useState(0);
  const [autoReconnecting, setAutoReconnecting] = useState(false);
  // Novo: status de conexão detalhado
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus | null>(null);
  const [checkingConnection, setCheckingConnection] = useState(false);

  useEffect(() => {
    if (currentAccountId) {
      loadInstance();
    }
  }, [currentAccountId]);

  // Auto-refresh somente enquanto aguarda leitura do QR code.
  useEffect(() => {
    if (!instance) return;
    
    // Depois de conectado, o webhook mantém o status atualizado sem polling permanente.
    if (instance.status !== 'pending_qr') return;

    const checkStatus = async () => {
      if (document.hidden) return;
      console.log('🔍 Auto-verificando status:', instance.instance_name);
      try {
        const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
          body: {
            action: 'status',
            instanceName: instance.instance_name,
          },
        });

        if (!error && data?.status) {
          console.log('📊 Status atual no DB:', instance.status);
          console.log('📊 Status da Evolution API:', data.status);
          
          // Se o status mudou, atualizar no banco
          if (data.status !== instance.status) {
            console.log('🔄 Status mudou! Atualizando banco de dados...');
            
            const { error: updateError } = await supabase
              .from('whatsapp_instances')
              .update({
                status: data.status,
                updated_at: new Date().toISOString(),
              })
              .eq('id', instance.id);

            if (!updateError) {
              console.log('✅ Banco de dados atualizado');
              
              if (data.status === 'connected') {
                toast.success('WhatsApp conectado com sucesso!');
                setRetryCount(0); // Reset retry count ao conectar
              } else if (data.status === 'disconnected') {
                toast.error('Conexão perdida. Tente reconectar.');
                // ETAPA 6: Tentar auto-reconexão se possível
                handleAutoReconnect();
              }
              
              // Recarregar instância
              loadInstance();
            } else {
              console.error('❌ Erro ao atualizar banco:', updateError);
            }
          }
        }
      } catch (error) {
        console.error('❌ Erro no auto-check:', error);
      }
    };

    // Polling a cada 8 segundos
    const interval = setInterval(checkStatus, 8000);

    return () => clearInterval(interval);
  }, [instance]);

  // ETAPA 6: Sistema de auto-reconexão
  const handleAutoReconnect = async () => {
    if (!instance || autoReconnecting || retryCount >= 2) {
      // Só tenta reconectar até 2 vezes automaticamente
      if (retryCount >= 2) {
        console.log('⚠️ Limite de tentativas automáticas atingido');
      }
      return;
    }

    setAutoReconnecting(true);
    console.log(`🔄 Auto-reconexão tentativa ${retryCount + 1} de 2...`);
    
    try {
      // Aguardar 5 segundos antes de tentar
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      // Incrementar contador
      setRetryCount(prev => prev + 1);
      
      // Tentar refresh do status
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'refresh',
          instanceName: instance.instance_name,
          dbInstanceId: instance.id,
        },
      });

      if (!error && data?.success) {
        toast.info(`Tentativa automática ${retryCount + 1}: Novo QR Code gerado`);
        await loadInstance();
      }
    } catch (error) {
      console.error('❌ Erro na auto-reconexão:', error);
    } finally {
      setAutoReconnecting(false);
    }
  };

  // Verificar conexão detalhada
  const checkConnection = useCallback(async () => {
    if (!instance) return;
    
    setCheckingConnection(true);
    try {
      console.log('🔍 Verificando conexão detalhada...');
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'check_connection',
          instanceName: instance.instance_name,
        },
      });

      if (error) throw error;
      
      console.log('📊 Status de conexão:', data);
      setConnectionStatus(data);
      
      // Mostrar alertas para problemas
      if (data?.issues?.length > 0) {
        data.issues.forEach((issue: string) => {
          toast.warning(issue);
        });
      }
    } catch (error) {
      console.error('❌ Erro ao verificar conexão:', error);
    } finally {
      setCheckingConnection(false);
    }
  }, [instance]);

  // Verificar conexão quando instância carrega (se estiver conectada)
  useEffect(() => {
    if (instance?.status === 'connected') {
      checkConnection();
    }
  }, [instance?.id, instance?.status, checkConnection]);

  const loadInstance = async () => {
    if (!currentAccountId) {
      console.log('⚠️ currentAccountId não definido, não carregando instância');
      return;
    }
    
    try {
      const { data, error } = await supabase
        .from('whatsapp_instances')
        .select('id, instance_id, instance_name, qr_code_data, status, created_at, updated_at, evolution_api_base_url, connected_phone, profile_picture_url, organization_id, account_id, last_webhook_at, is_agent_instance, openai_model')
        .eq('account_id', currentAccountId)
        .eq('is_agent_instance', false)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      setInstance(data as WhatsAppInstance);
    } catch (error) {
      console.error('Erro ao carregar instância:', error);
    }
  };

  const handleConnect = async () => {
    if (!instanceName.trim()) {
      toast.error('Por favor, insira um nome para a instância');
      return;
    }

    setLoading(true);
    try {
      console.log("🚀 [Frontend] Iniciando conexão...");

      // Normalizar nome: lowercase e substituir espaços por hífens
      const normalizedName = instanceName.trim().toLowerCase().replace(/\s+/g, '-');
      console.log("🔄 [Frontend] Nome normalizado:", normalizedName);

      if (!currentAccountId) {
        toast.error('Nenhuma conta selecionada');
        throw new Error('Account ID not found');
      }

      // Criar no banco via edge function (valida permissão no servidor)
      console.log("💾 [Frontend] Criando instância no banco...");
      const { data: createDb, error: createDbError } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'create_db_instance',
          instanceName: normalizedName,
          accountId: currentAccountId,
          replaceInstanceId: instance?.id ?? null,
        },
      });

      if (createDbError || !createDb?.success) {
        const msg = createDb?.error || createDbError?.message || 'Erro ao criar instância no banco';
        console.error("❌ [Frontend] Erro ao criar instância no banco:", msg);
        throw new Error(msg);
      }

      const dbInstance = createDb.instance as { id: string };
      console.log("✅ [Frontend] Instância criada no banco:", dbInstance.id);

      // Chamar edge function para criar instância na Evolution API
      console.log("📡 [Frontend] Chamando edge function 'create'...");
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'create',
          instanceName: normalizedName,
          dbInstanceId: dbInstance.id,
        },
      });

      if (error) {
        console.error("❌ [Frontend] Erro na edge function:", error);
        throw error;
      }
      console.log("✅ [Frontend] Edge function executada com sucesso:", data);
      
      if (!data || !data.success) {
        throw new Error('Falha ao criar instância na Evolution API');
      }

      toast.success('Instância criada! Aguarde o QR Code...');
      
      // Esperar um pouco para a API processar
      console.log("⏳ [Frontend] Aguardando processamento...");
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Recarregar dados do banco
      console.log("🔄 [Frontend] Recarregando dados da instância...");
      await loadInstance();
    } catch (error: any) {
      console.error("❌ [Frontend] Erro geral na conexão:", error);
      toast.error('Erro ao criar instância: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleClearAndReconnect = async () => {
    if (!instance) return;

    setLoading(true);

    try {
      console.log("🔄 [Frontend] Limpando e reconectando...");
      
      // 1. Deletar da Evolution API
      console.log("📡 [Frontend] Chamando edge function 'delete'...");
      await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'delete',
          instanceName: instance.instance_name,
        },
      });

      // 2. Deletar do banco (via edge function, com validação de permissão)
      console.log("🗑️ [Frontend] Deletando do banco...");
      const { data: delDb, error: delDbError } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'delete_db_instance',
          dbInstanceId: instance.id,
          accountId: currentAccountId,
        },
      });
      if (delDbError || !delDb?.success) {
        throw new Error(delDb?.error || delDbError?.message || 'Erro ao remover instância');
      }

      // 3. Limpar estado
      setInstance(null);

      toast.success('Instância limpa! Agora você pode criar uma nova conexão.');
    } catch (error: any) {
      console.error("❌ [Frontend] Erro ao limpar:", error);
      toast.error('Erro ao limpar: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!instance) return;

    setLoading(true);
    try {
      console.log('🔄 Verificando status e gerando novo QR se necessário...');
      
      // Primeiro verifica o status
      const { data: statusData, error: statusError } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'status',
          instanceName: instance.instance_name,
        },
      });

      if (statusError) throw statusError;

      console.log('Status atual:', statusData?.status);

      // Se estiver desconectado ou pendente, busca novo QR code
      if (statusData?.status === 'disconnected' || statusData?.status === 'pending_qr') {
        console.log('🔄 Instância desconectada, gerando novo QR Code...');
        
        const { data: refreshData, error: refreshError } = await supabase.functions.invoke('whatsapp-evolution', {
          body: {
            action: 'refresh',
            instanceName: instance.instance_name,
            dbInstanceId: instance.id,
          },
        });

        if (refreshError) throw refreshError;
        
        toast.success('Novo QR Code gerado! Escaneie rapidamente.');
      } else if (statusData?.status === 'connected') {
        toast.success('WhatsApp já está conectado!');
      } else {
        toast.info('Status atualizado: ' + statusData?.status);
      }

      await loadInstance();
    } catch (error: any) {
      console.error('Erro ao atualizar:', error);
      toast.error('Erro ao atualizar: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!instance) return;

    if (!confirm('Tem certeza que deseja desconectar e excluir esta instância?')) {
      return;
    }

    setLoading(true);
    try {
      console.log("🗑️ [Frontend] Deletando instância...");
      const { error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'delete',
          instanceName: instance.instance_name,
          dbInstanceId: instance.id,
        },
      });

      if (error) throw error;

      toast.success('Instância excluída com sucesso!');
      setInstance(null);
      setInstanceName('');
    } catch (error: any) {
      console.error('Erro ao excluir:', error);
      toast.error('Erro ao excluir instância: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfigureWebhook = async () => {
    if (!instance) return;

    setLoading(true);
    try {
      console.log("🔧 [Frontend] Configurando webhook...");
      console.log('🔧 Configurando webhook para instância:', instance.instance_name);
      
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'configure_webhook',
          instanceName: instance.instance_name,
        },
      });

      if (error) throw error;

      if (data?.success) {
        toast.success('Webhook configurado com sucesso! As mensagens agora chegarão no CRM.');
      } else {
        throw new Error(data?.error || 'Falha ao configurar webhook');
      }
    } catch (error: any) {
      console.error('Erro ao configurar webhook:', error);
      toast.error('Erro ao configurar webhook: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = () => {
    if (!instance) return null;
    
    switch (instance.status) {
      case 'connected':
        return <CheckCircle className="h-5 w-5 text-green-600" />;
      case 'disconnected':
        return <XCircle className="h-5 w-5 text-red-600" />;
      case 'pending_qr':
        return <QrCodeIcon className="h-5 w-5 text-yellow-600" />;
    }
  };

  const getStatusText = () => {
    if (!instance) return 'Não conectado';
    
    switch (instance.status) {
      case 'connected':
        return 'Conectado';
      case 'disconnected':
        return 'Desconectado';
      case 'pending_qr':
        return 'Aguardando leitura do QR Code';
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            Integração WhatsApp
            {getStatusIcon()}
          </CardTitle>
          <CardDescription>
            Conecte sua conta do WhatsApp via Evolution API para receber leads automaticamente
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-primary/5 border border-primary/20 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className={`h-3 w-3 rounded-full ${
                instance?.status === 'connected' ? 'bg-green-500' :
                instance?.status === 'pending_qr' ? 'bg-yellow-500' :
                'bg-red-500'
              }`} />
              <span className="font-semibold">Status: {getStatusText()}</span>
            </div>
            {instance && (
              <div className="text-sm text-muted-foreground space-y-1">
                <p>Nome da instância: {instance.instance_name}</p>
                <p>Criado em: {new Date(instance.created_at).toLocaleString('pt-BR')}</p>
              </div>
            )}
          </div>

          {!instance ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="instanceName">Nome da Instância</Label>
                <Input
                  id="instanceName"
                  value={instanceName}
                  onChange={(e) => setInstanceName(e.target.value)}
                  placeholder="Ex: Atendimento, Vendas, Suporte..."
                />
                <p className="text-xs text-muted-foreground">
                  Escolha um nome descritivo para identificar esta conexão
                </p>
              </div>
              <Button
                onClick={handleConnect}
                disabled={loading || !instanceName}
                className="w-full bg-cta hover:bg-cta-hover text-cta-foreground"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Conectando...
                  </>
                ) : (
                  'Conectar WhatsApp'
                )}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex gap-2">
                <Button
                  onClick={handleConnect}
                  disabled={loading}
                  variant="outline"
                  className="flex-1"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Reconectando...
                    </>
                  ) : (
                    'Reconectar WhatsApp'
                  )}
                </Button>
                <Button
                  onClick={handleClearAndReconnect}
                  disabled={loading}
                  variant="outline"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Limpar e Reconectar'
                  )}
                </Button>
                <Button
                  onClick={handleDelete}
                  disabled={loading}
                  variant="destructive"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Excluir'
                  )}
                </Button>
              </div>
              {instance.status === 'pending_qr' && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <p className="text-sm text-yellow-800 mb-2">
                    <strong>Aguardando conexão...</strong>
                  </p>
                  <p className="text-sm text-yellow-800">
                    A instância foi criada na Evolution API. Escaneie o QR Code acima para conectar seu WhatsApp.
                  </p>
                </div>
              )}

              {instance.status === 'connected' && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="h-5 w-5 text-green-600" />
                      <p className="text-sm font-semibold text-green-800">
                        WhatsApp conectado com sucesso!
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={checkConnection}
                      disabled={checkingConnection}
                      className="text-green-700 hover:text-green-900 hover:bg-green-100"
                    >
                      {checkingConnection ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Wifi className="h-4 w-4 mr-1" />
                          Verificar Conexão
                        </>
                      )}
                    </Button>
                  </div>
                  
                  {instance.connected_phone && (
                    <div className="bg-white/50 rounded px-3 py-2 border border-green-200">
                      <p className="text-xs text-green-700 mb-1">📱 Número conectado:</p>
                      <p className="font-mono text-sm text-green-900 font-semibold">
                        {instance.connected_phone}
                      </p>
                    </div>
                  )}

                  {/* Status de Conexão Detalhado */}
                  {connectionStatus && (
                    <div className={`rounded px-3 py-2 border ${connectionStatus.healthy ? 'bg-white/50 border-green-200' : 'bg-yellow-50 border-yellow-300'}`}>
                      <div className="flex items-center gap-2 mb-2">
                        {connectionStatus.healthy ? (
                          <Wifi className="h-4 w-4 text-green-600" />
                        ) : (
                          <WifiOff className="h-4 w-4 text-yellow-600" />
                        )}
                        <p className={`text-xs font-semibold ${connectionStatus.healthy ? 'text-green-700' : 'text-yellow-700'}`}>
                          {connectionStatus.healthy ? 'Conexão saudável' : 'Atenção necessária'}
                        </p>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-muted-foreground">Evolution API:</span>
                          <span className={`ml-1 font-medium ${
                            connectionStatus.evolution.status === 'open' ? 'text-green-600' :
                            connectionStatus.evolution.status === 'connecting' ? 'text-yellow-600' :
                            'text-red-600'
                          }`}>
                            {connectionStatus.evolution.status === 'open' ? 'Conectado' :
                             connectionStatus.evolution.status === 'connecting' ? 'Conectando...' :
                             connectionStatus.evolution.status === 'close' ? 'Desconectado' :
                             connectionStatus.evolution.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-muted-foreground" />
                          <span className="text-muted-foreground">Último webhook:</span>
                          <span className="font-medium">
                            {connectionStatus.database.last_webhook_minutes_ago !== null 
                              ? connectionStatus.database.last_webhook_minutes_ago === 0 
                                ? 'Agora'
                                : `${connectionStatus.database.last_webhook_minutes_ago} min atrás`
                              : 'Nunca'}
                          </span>
                        </div>
                      </div>

                      {/* Mensagem para quando nunca recebeu webhook */}
                      {connectionStatus.database.last_webhook_at === null && connectionStatus.evolution.connected && (
                        <div className="mt-2 pt-2 border-t border-blue-300">
                          <p className="text-xs text-blue-700 flex items-start gap-1">
                            <AlertCircle className="h-3 w-3 mt-0.5 flex-shrink-0" />
                            Ainda não recebemos nenhum webhook desta instância. Envie uma mensagem de teste para o número conectado.
                          </p>
                        </div>
                      )}

                      {connectionStatus.issues.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-yellow-300">
                          {connectionStatus.issues.map((issue, idx) => (
                            <p key={idx} className="text-xs text-yellow-700 flex items-start gap-1">
                              <AlertCircle className="h-3 w-3 mt-0.5 flex-shrink-0" />
                              {issue}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-green-700">
                    ✓ Novos contatos serão automaticamente criados como leads.
                  </p>
                  
                  <Alert className="bg-green-50 border-green-200">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <AlertTitle className="text-green-800">Webhook Configurado</AlertTitle>
                    <AlertDescription>
                      <p className="text-xs text-green-700">
                        ✓ O webhook foi configurado automaticamente. As mensagens recebidas neste WhatsApp serão automaticamente convertidas em leads no CRM.
                      </p>
                    </AlertDescription>
                  </Alert>
                </div>
              )}

              {instance.status === 'disconnected' && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>⚠️ Erro de Persistência no Servidor Evolution API</AlertTitle>
                  <AlertDescription>
                    <div className="space-y-3 mt-2">
                      <p className="text-sm font-semibold">
                        🚨 PROBLEMA CRÍTICO DETECTADO: Servidor sem Redis/MongoDB
                      </p>
                      
                      <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
                        <p className="text-xs font-semibold mb-2">
                          🔧 Configuração Necessária no Servidor:
                        </p>
                        <p className="text-xs mb-2">
                          O servidor Evolution API em <code className="bg-yellow-100 px-1 py-0.5 rounded">evo.example.com</code> precisa ter:
                        </p>
                        <ul className="text-xs list-disc list-inside space-y-1 ml-2">
                          <li><strong>Redis</strong> (recomendado) ou <strong>MongoDB</strong> configurado</li>
                          <li>Variáveis: <code>AUTHENTICATION</code>, <code>STORE</code>, <code>DATABASE</code></li>
                          <li>Persistência de sessão habilitada na Evolution API</li>
                        </ul>
                        <p className="text-xs italic mt-2">
                          💡 Sem persistência, as credenciais são perdidas após conectar, causando erro 401.
                        </p>
                      </div>

                      {autoReconnecting && (
                        <div className="bg-blue-50 border border-blue-200 rounded p-3">
                          <p className="text-xs text-blue-800 flex items-center gap-2">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Auto-reconexão em andamento (tentativa {retryCount} de 2)...
                          </p>
                        </div>
                      )}

                      {retryCount >= 2 && (
                        <div className="bg-orange-50 border border-orange-200 rounded p-3">
                          <p className="text-xs text-orange-800 font-semibold">
                            ⚠️ Limite de tentativas automáticas atingido
                          </p>
                          <p className="text-xs text-orange-800 mt-1">
                            Configure Redis/MongoDB no servidor ou use "Reconectar" manualmente.
                          </p>
                        </div>
                      )}
                      
                      <div className="bg-blue-50 border border-blue-200 rounded p-3">
                        <p className="text-xs font-semibold mb-1">
                          💡 Para tentar conectar mesmo assim:
                        </p>
                        <ol className="text-xs list-decimal list-inside space-y-1 ml-2">
                          <li>Desconecte outras sessões do WhatsApp Web</li>
                          <li>Clique em "Reconectar WhatsApp"</li>
                          <li><strong>Escaneie IMEDIATAMENTE</strong> (20 segundos)</li>
                          <li><strong>Mantenha WhatsApp aberto por 2 minutos</strong></li>
                        </ol>
                      </div>
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              {instance.qr_code_data && 
               instance.status === 'pending_qr' && 
               typeof instance.qr_code_data === 'string' && 
               instance.qr_code_data.trim().length > 0 &&
               instance.qr_code_data.length < 1000 &&
               !instance.qr_code_data.startsWith('data:image') ? (
                <div className="flex flex-col items-center gap-4">
                  <div className="bg-white p-4 rounded-lg border shadow-lg">
                    <QRCodeSVG 
                      value={instance.qr_code_data}
                      size={256}
                      level="M"
                      includeMargin={true}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground text-center font-medium text-orange-600">
                    ⚡ Escaneie RAPIDAMENTE - QR expira em 20 segundos!
                  </p>
                  <p className="text-xs text-muted-foreground text-center">
                    Abra o WhatsApp → Menu (⋮) → Aparelhos conectados → Conectar um aparelho
                  </p>
                  <div className="bg-blue-50 border border-blue-200 rounded p-3 text-center">
                    <p className="text-xs text-blue-800 font-semibold">
                      ⏱️ Após escanear, mantenha o WhatsApp aberto por 60 segundos
                    </p>
                  </div>
                </div>
              ) : instance.status === 'pending_qr' ? (
                <div className="flex flex-col items-center gap-4 p-8">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground text-center">
                    {instance.qr_code_data && instance.qr_code_data.length >= 1000 
                      ? '❌ QR Code inválido detectado. Clique em "Reconectar WhatsApp" para gerar um novo.'
                      : 'Gerando QR Code... Aguarde alguns segundos.'}
                  </p>
                  {instance.qr_code_data && instance.qr_code_data.length >= 1000 && (
                    <Button
                      onClick={handleConnect}
                      disabled={loading}
                      variant="default"
                      size="sm"
                    >
                      Reconectar Agora
                    </Button>
                  )}
                </div>
              ) : null}

              <Button
                onClick={handleRefreshStatus}
                disabled={loading}
                variant="outline"
                className="w-full"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Atualizando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4" />
                    Atualizar Status
                  </>
                )}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Como funciona</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>
            <strong>1. Conexão:</strong> Ao conectar, uma instância é criada na Evolution API e um QR Code é gerado.
          </p>
          <p>
            <strong>2. Autenticação:</strong> Escaneie o QR Code com seu WhatsApp para autenticar a conexão.
          </p>
          <p>
            <strong>3. Webhook:</strong> O webhook já está configurado automaticamente para receber mensagens.
          </p>
          <p>
            <strong>4. Leads automáticos:</strong> Quando alguém enviar a primeira mensagem, um lead será criado automaticamente com nome e telefone.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

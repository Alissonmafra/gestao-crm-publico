import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { extractFunctionErrorMessage } from '@/lib/edgeFunctionError';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MessageTextareaWithVariables } from './MessageTextareaWithVariables';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Loader2, Send, Plus, Play, Trash2, Upload, Users, Pause, ImagePlus, X, ChevronDown, ChevronUp } from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { CsvUploadField, ParsedContact } from './CsvUploadField';

interface Campaign {
  id: string;
  nome: string;
  mensagem: string;
  delay_seconds: number;
  delay_seconds_max?: number | null;
  status: 'draft' | 'scheduled' | 'sending' | 'finished' | 'paused';
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  instance_name: string;
  created_at: string;
  recipients_source?: 'crm' | 'upload';
  uploaded_list_name?: string;
  image_url?: string | null;
  scheduled_start_at?: string | null;
  daily_limit?: number | null;
  daily_sent_count?: number | null;
  daily_count_date?: string | null;
  send_window_start?: string | null;
  send_window_end?: string | null;
}

interface WhatsAppInstance {
  id: string;
  instance_name: string | null;
  status: string;
}

// Embaralha a ordem dos destinatários — reduz o padrão previsível de
// disparo sequencial, uma das medidas anti-bloqueio.
function shuffleArray<T>(arr: T[]): T[] {
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function WhatsAppCampaigns() {
  const { currentAccountId } = useCurrentAccount();
  const { stages } = usePipelineStages();
  
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sendingCampaigns, setSendingCampaigns] = useState<Set<string>>(new Set());
  const sendingRef = useRef<Set<string>>(new Set());

  // Recipients state
  const [expandedCampaign, setExpandedCampaign] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<any[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [recipientFilter, setRecipientFilter] = useState<'all' | 'sent' | 'failed' | 'pending'>('all');
  const [recipientLimit, setRecipientLimit] = useState(200);
  
  // Form state
  const [nome, setNome] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [delaySeconds, setDelaySeconds] = useState(3);
  const [delaySecondsMax, setDelaySecondsMax] = useState(8);
  const [selectedStages, setSelectedStages] = useState<string[]>([]);

  // Agendamento e segurança
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduledDate, setScheduledDate] = useState(''); // yyyy-mm-dd
  const [scheduledTime, setScheduledTime] = useState(''); // HH:mm
  const [dailyLimit, setDailyLimit] = useState('');
  const [windowEnabled, setWindowEnabled] = useState(false);
  const [sendWindowStart, setSendWindowStart] = useState('08:00');
  const [sendWindowEnd, setSendWindowEnd] = useState('20:00');
  const [allLeads, setAllLeads] = useState(false);
  const [previewCount, setPreviewCount] = useState(0);
  const [instances, setInstances] = useState<WhatsAppInstance[]>([]);
  const [selectedInstance, setSelectedInstance] = useState('');
  
  // New state for source mode and CSV upload
  const [sourceMode, setSourceMode] = useState<'crm' | 'upload'>('crm');
  const [uploadedContacts, setUploadedContacts] = useState<ParsedContact[]>([]);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  // Image attachment state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  useEffect(() => {
    if (currentAccountId) {
      loadCampaigns();
      loadInstances();
    }
  }, [currentAccountId]);

  // Mantém os cards (Total/Enviados/Falhas/status) em tempo real — o
  // disparo pode estar rodando em outra aba, em outro dispositivo, ou
  // sozinho via cron mesmo com esta tela fechada.
  useEffect(() => {
    if (!currentAccountId) return;

    const channel = supabase
      .channel(`whatsapp-campaigns-${currentAccountId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'whatsapp_campaigns', filter: `account_id=eq.${currentAccountId}` },
        () => loadCampaigns()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentAccountId]);

  // Enquanto a lista de destinatários estiver aberta, atualiza em tempo real
  // conforme cada mensagem é enviada/falha — não importa se é esta aba, outra
  // aba ou o disparo automático (cron) quem está enviando.
  useEffect(() => {
    if (!expandedCampaign) return;

    const channel = supabase
      .channel(`whatsapp-campaign-recipients-${expandedCampaign}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'whatsapp_campaign_recipients', filter: `campaign_id=eq.${expandedCampaign}` },
        () => loadRecipients(expandedCampaign)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [expandedCampaign, recipientLimit]);

  useEffect(() => {
    if (currentAccountId && sourceMode === 'crm') {
      updatePreviewCount();
    }
  }, [selectedStages, allLeads, currentAccountId, sourceMode]);

  const loadInstances = async () => {
    if (!currentAccountId) return;
    
    const { data, error } = await supabase
      .from('whatsapp_instances')
      .select('id, instance_name, status')
      .eq('account_id', currentAccountId)
      .eq('status', 'connected');

    if (!error && data) {
      setInstances(data);
      if (data.length > 0 && !selectedInstance) {
        setSelectedInstance(data[0].instance_name || '');
      }
    }
  };

  const loadCampaigns = async () => {
    if (!currentAccountId) return;
    
    setLoading(true);
    const { data, error } = await supabase
      .from('whatsapp_campaigns')
      .select('*')
      .eq('account_id', currentAccountId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao carregar campanhas:', error);
      toast.error('Erro ao carregar campanhas');
    } else {
      setCampaigns((data || []) as Campaign[]);
    }
    setLoading(false);
  };

  const updatePreviewCount = async () => {
    if (!currentAccountId) return;

    let query = supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('account_id', currentAccountId);

    if (!allLeads && selectedStages.length > 0) {
      query = query.in('stage_id', selectedStages);
    }

    const { count, error } = await query;

    if (!error) {
      setPreviewCount(count || 0);
    }
  };

  const handleCsvParsed = (contacts: ParsedContact[], fileName: string) => {
    setUploadedContacts(contacts);
    setUploadedFileName(fileName);
  };

  const handleCsvClear = () => {
    setUploadedContacts([]);
    setUploadedFileName(null);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione apenas arquivos de imagem');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 5MB');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleImageClear = () => {
    setImageFile(null);
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImagePreview(null);
  };

  const getRecipientCount = () => {
    if (sourceMode === 'upload') {
      return uploadedContacts.length;
    }
    return previewCount;
  };

  const handleCreateCampaign = async () => {
    if (!currentAccountId || !nome || !mensagem || !selectedInstance) {
      toast.error('Preencha todos os campos obrigatórios');
      return;
    }

    if (instances.length === 0) {
      toast.error('Nenhuma instância de WhatsApp conectada');
      return;
    }

    const recipientCount = getRecipientCount();
    if (recipientCount === 0) {
      toast.error('Nenhum destinatário selecionado');
      return;
    }

    let scheduledStartAt: string | null = null;
    if (scheduleEnabled) {
      if (!scheduledDate || !scheduledTime) {
        toast.error('Informe a data e o horário do agendamento');
        return;
      }
      const scheduled = new Date(`${scheduledDate}T${scheduledTime}:00`);
      if (Number.isNaN(scheduled.getTime()) || scheduled.getTime() <= Date.now()) {
        toast.error('O agendamento precisa ser no futuro');
        return;
      }
      scheduledStartAt = scheduled.toISOString();
    }

    try {
      // 0) Upload da imagem se existir
      let campaignImageUrl: string | null = null;

      // 1) Criar campanha
      const { data: campaign, error: campError } = await supabase
        .from('whatsapp_campaigns')
        .insert({
          account_id: currentAccountId,
          instance_name: selectedInstance,
          nome,
          mensagem,
          delay_seconds: delaySeconds,
          delay_seconds_max: delaySecondsMax > delaySeconds ? delaySecondsMax : null,
          total_recipients: recipientCount,
          recipients_source: sourceMode,
          uploaded_list_name: sourceMode === 'upload' ? uploadedFileName : null,
          scheduled_start_at: scheduledStartAt,
          status: scheduledStartAt ? 'scheduled' : 'draft',
          daily_limit: dailyLimit ? parseInt(dailyLimit, 10) : null,
          send_window_start: windowEnabled ? `${sendWindowStart}:00` : null,
          send_window_end: windowEnabled ? `${sendWindowEnd}:00` : null,
        })
        .select()
        .single();

      if (campError) throw campError;

      // Upload image after campaign creation (need campaign.id for path)
      if (imageFile) {
        const ext = imageFile.name.split('.').pop() || 'jpg';
        const filePath = `${campaign.id}/image.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from('campaign-media')
          .upload(filePath, imageFile, { upsert: true });

        if (uploadError) {
          console.error('Erro ao fazer upload da imagem:', uploadError);
          toast.error('Erro ao enviar imagem, campanha criada sem imagem');
        } else {
          const { data: publicUrlData } = supabase.storage
            .from('campaign-media')
            .getPublicUrl(filePath);
          campaignImageUrl = publicUrlData.publicUrl;

          // Update campaign with image_url
          await supabase
            .from('whatsapp_campaigns')
            .update({ image_url: campaignImageUrl } as any)
            .eq('id', campaign.id);
        }
      }

      if (sourceMode === 'upload') {
        // Inserir destinatários do CSV (ordem embaralhada — anti-bloqueio)
        const recipients = shuffleArray(uploadedContacts).map((contact) => ({
          campaign_id: campaign.id,
          phone: contact.phone,
          lead_name: contact.name || null,
          name: contact.name || null,
          email: contact.email || null,
          city: contact.city || null,
          uf: contact.uf || null,
          source: 'upload',
          extra_data: contact.raw,
        }));

        const { error: recipientsError } = await supabase
          .from('whatsapp_campaign_recipients')
          .insert(recipients);

        if (recipientsError) throw recipientsError;
      } else {
        // 2) Buscar leads do CRM
        let query = supabase
          .from('leads')
          .select('id, nome, telefone, cidade, uf')
          .eq('account_id', currentAccountId);

        if (!allLeads && selectedStages.length > 0) {
          query = query.in('stage_id', selectedStages);
        }

        const { data: leads, error: leadsError } = await query;
        if (leadsError) throw leadsError;

        // 3) Criar destinatários (ordem embaralhada — anti-bloqueio)
        const recipients = shuffleArray(leads).map((lead) => ({
          campaign_id: campaign.id,
          lead_id: lead.id,
          phone: lead.telefone,
          lead_name: lead.nome,
          name: lead.nome,
          city: lead.cidade,
          uf: lead.uf,
          source: 'crm',
        }));

        const { error: recipientsError } = await supabase
          .from('whatsapp_campaign_recipients')
          .insert(recipients);

        if (recipientsError) throw recipientsError;
      }

      toast.success(scheduledStartAt ? 'Campanha agendada com sucesso!' : 'Campanha criada com sucesso!');
      setDialogOpen(false);
      resetForm();
      loadCampaigns();
    } catch (error) {
      console.error('Erro ao criar campanha:', error);
      const message = (error as { message?: string })?.message || String(error);
      toast.error(`Erro ao criar campanha: ${message}`);
    }

  };

  const handleStartSending = async (campaignId: string) => {
    sendingRef.current.add(campaignId);
    setSendingCampaigns((prev) => new Set(prev).add(campaignId));

    try {
      let hasMore = true;
      let iteration = 0;

      while (hasMore) {
        // Verificar via ref se foi pausado pelo usuário
        if (!sendingRef.current.has(campaignId) && iteration > 0) {
          console.log('⏸️ Disparo pausado pelo usuário');
          break;
        }

        iteration++;
        console.log(`🚀 Iteração ${iteration} - Enviando lote...`);

        const { data, error } = await supabase.functions.invoke('whatsapp-bulk-send', {
          body: { campaignId },
        });

        if (error || !data?.success) {
          const message = data?.error || (error ? await extractFunctionErrorMessage(error, 'Erro desconhecido') : 'Erro desconhecido');
          toast.error('Erro no disparo: ' + message);
          break;
        }

        // Sinal sistêmico de bloqueio/rate-limit — a campanha já foi pausada no backend
        if (data.blockedReason) {
          console.warn('🛑 Possível bloqueio detectado:', data.blockedReason);
          toast.error(`Disparo pausado: possível bloqueio detectado (${data.blockedReason})`);
          await loadCampaigns();
          break;
        }

        // Se foi pausado na edge function (ex: instância desconectada)
        if (data.paused) {
          console.log('⏸️ Campanha pausada');
          toast.info(data.blockedReason || 'Campanha pausada');
          await loadCampaigns();
          break;
        }

        // Limite diário atingido — o cron dispatcher continua sozinho amanhã
        if (data.dailyLimitReached) {
          console.log('📅 Limite diário atingido');
          toast.info('Limite diário atingido — o envio continua automaticamente amanhã');
          await loadCampaigns();
          break;
        }

        // Atualizar UI com progresso
        await loadCampaigns();

        if (data.finished || !data.hasMore) {
          hasMore = false;
          toast.success('Campanha finalizada!');
        } else {
          // Se a chamada não processou ninguém (ainda não chegou a hora do
          // próximo envio — campanhas com intervalo longo, tipo 240-300s),
          // espera mais entre tentativas pra não ficar batendo na function
          // à toa a cada 2s.
          const madeProgress = (data.sent || 0) > 0 || (data.failed || 0) > 0;
          await new Promise((resolve) => setTimeout(resolve, madeProgress ? 2000 : 15000));
        }
      }
    } catch (error) {
      console.error('Erro ao enviar campanha:', error);
      toast.error('Erro ao enviar campanha');
    } finally {
      sendingRef.current.delete(campaignId);
      setSendingCampaigns((prev) => {
        const next = new Set(prev);
        next.delete(campaignId);
        return next;
      });
      await loadCampaigns();
    }
  };

  const handlePauseCampaign = async (campaignId: string) => {
    try {
      const { error } = await supabase
        .from('whatsapp_campaigns')
        .update({ status: 'paused', updated_at: new Date().toISOString() })
        .eq('id', campaignId);

      if (error) throw error;

      toast.success('Campanha pausada!');

      // Remover do ref e do set para parar o loop
      sendingRef.current.delete(campaignId);
      setSendingCampaigns((prev) => {
        const next = new Set(prev);
        next.delete(campaignId);
        return next;
      });

      await loadCampaigns();
    } catch (error) {
      console.error('Erro ao pausar campanha:', error);
      toast.error('Erro ao pausar campanha');
    }
  };

  const handleCancelSchedule = async (campaignId: string) => {
    try {
      const { error } = await supabase
        .from('whatsapp_campaigns')
        .update({ status: 'draft', scheduled_start_at: null, updated_at: new Date().toISOString() })
        .eq('id', campaignId);

      if (error) throw error;

      toast.success('Agendamento cancelado');
      await loadCampaigns();
    } catch (error) {
      console.error('Erro ao cancelar agendamento:', error);
      toast.error('Erro ao cancelar agendamento');
    }
  };

  const handleDeleteCampaign = async (campaignId: string) => {
    if (!confirm('Tem certeza que deseja excluir esta campanha?')) return;

    const { error } = await supabase
      .from('whatsapp_campaigns')
      .delete()
      .eq('id', campaignId);

    if (error) {
      toast.error('Erro ao excluir campanha');
    } else {
      toast.success('Campanha excluída');
      loadCampaigns();
    }
  };

  const resetForm = () => {
    setNome('');
    setMensagem('');
    setDelaySeconds(3);
    setDelaySecondsMax(8);
    setSelectedStages([]);
    setAllLeads(false);
    setPreviewCount(0);
    setSourceMode('crm');
    setUploadedContacts([]);
    setUploadedFileName(null);
    setScheduleEnabled(false);
    setScheduledDate('');
    setScheduledTime('');
    setDailyLimit('');
    setWindowEnabled(false);
    setSendWindowStart('08:00');
    setSendWindowEnd('20:00');
    handleImageClear();
  };

  const loadRecipients = async (campaignId: string) => {
    setRecipientsLoading(true);
    const { data, error } = await supabase
      .from('whatsapp_campaign_recipients')
      .select('id, lead_name, name, phone, status, error_message, sent_at')
      .eq('campaign_id', campaignId)
      .order('status', { ascending: true })
      .order('sent_at', { ascending: false })
      .limit(recipientLimit);

    if (error) {
      console.error('Erro ao carregar destinatários:', error);
      toast.error('Erro ao carregar destinatários');
    } else {
      setRecipients(data || []);
    }
    setRecipientsLoading(false);
  };

  const toggleRecipients = async (campaignId: string) => {
    if (expandedCampaign === campaignId) {
      setExpandedCampaign(null);
      setRecipients([]);
      setRecipientFilter('all');
      return;
    }
    setExpandedCampaign(campaignId);
    setRecipientFilter('all');
    await loadRecipients(campaignId);
  };

  const getRecipientStatusBadge = (status: string) => {
    switch (status) {
      case 'sent':
        return <Badge className="bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30">Enviado</Badge>;
      case 'failed':
        return <Badge className="bg-destructive/15 text-destructive border-destructive/30">Falhou</Badge>;
      case 'pending':
      default:
        return <Badge className="bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-500/30">Pendente</Badge>;
    }
  };

  const filteredRecipients = recipientFilter === 'all'
    ? recipients
    : recipients.filter(r => r.status === recipientFilter);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'draft':
        return <Badge variant="secondary">Rascunho</Badge>;
      case 'scheduled':
        return <Badge className="bg-blue-500 text-white">Agendada</Badge>;
      case 'sending':
        return (
          <Badge className="bg-yellow-500 text-white">
            <Loader2 className="w-3 h-3 mr-1 animate-spin" />
            Enviando
          </Badge>
        );
      case 'finished':
        return <Badge className="bg-green-500 text-white">Finalizada</Badge>;
      case 'paused':
        return <Badge className="bg-orange-500 text-white">Pausada</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const getSourceBadge = (source?: 'crm' | 'upload', listName?: string) => {
    if (source === 'upload') {
      return (
        <Badge variant="outline" className="text-xs">
          <Upload className="w-3 h-3 mr-1" />
          {listName || 'Lista importada'}
        </Badge>
      );
    }
    return (
      <Badge variant="outline" className="text-xs">
        <Users className="w-3 h-3 mr-1" />
        CRM
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Campanhas de WhatsApp</h2>
          <p className="text-muted-foreground">Envie mensagens em massa para seus leads</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Nova Campanha
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Criar Nova Campanha</DialogTitle>
              <DialogDescription>
                Configure sua campanha de WhatsApp em massa
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="nome">Nome da Campanha *</Label>
                <Input
                  id="nome"
                  placeholder="Ex: Promoção Black Friday"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="instance">Instância do WhatsApp *</Label>
                <Select value={selectedInstance} onValueChange={setSelectedInstance}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione uma instância" />
                  </SelectTrigger>
                  <SelectContent>
                    {instances.map((instance) => (
                      <SelectItem key={instance.id} value={instance.instance_name || ''}>
                        {instance.instance_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {instances.length === 0 && (
                  <p className="text-sm text-destructive">
                    Nenhuma instância conectada. Conecte uma instância primeiro.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="mensagem">Mensagem *</Label>
                <MessageTextareaWithVariables
                  id="mensagem"
                  placeholder="Ex: Oi {{primeiro_nome}}, tudo bem? Aqui é a Tamiris da Sua Agência..."
                  value={mensagem}
                  onChange={setMensagem}
                  rows={6}
                />
              </div>

              <div className="space-y-2">
                <Label>Imagem (opcional)</Label>
                {imagePreview ? (
                  <div className="relative inline-block">
                    <img src={imagePreview} alt="Preview" className="max-h-40 rounded-md border" />
                    <button
                      type="button"
                      onClick={handleImageClear}
                      className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 hover:opacity-80"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center gap-2 cursor-pointer border border-dashed rounded-md p-4 hover:bg-muted/50 transition-colors">
                    <ImagePlus className="w-5 h-5 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Clique para anexar uma imagem</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                )}
                <p className="text-sm text-muted-foreground">
                  A imagem será enviada junto com a mensagem. Máx 5MB.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Intervalo entre mensagens (segundos)</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    min="1"
                    max="120"
                    placeholder="Mínimo"
                    value={delaySeconds}
                    onChange={(e) => setDelaySeconds(parseInt(e.target.value) || 1)}
                  />
                  <Input
                    type="number"
                    min="1"
                    max="180"
                    placeholder="Máximo"
                    value={delaySecondsMax}
                    onChange={(e) => setDelaySecondsMax(parseInt(e.target.value) || 1)}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  Recomendado: 3-8 segundos. O intervalo real varia aleatoriamente dentro dessa faixa a cada mensagem — reduz o risco de bloqueio.
                </p>
              </div>

              <Collapsible>
                <CollapsibleTrigger asChild>
                  <Button type="button" variant="outline" className="w-full justify-between">
                    Agendamento e segurança (opcional)
                    <ChevronDown className="w-4 h-4" />
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-4 pt-4">
                  <div className="space-y-2 border rounded-lg p-3">
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="scheduleEnabled"
                        checked={scheduleEnabled}
                        onChange={(e) => setScheduleEnabled(e.target.checked)}
                        className="rounded"
                      />
                      <label htmlFor="scheduleEnabled" className="text-sm font-medium">
                        Agendar para depois (em vez de rascunho)
                      </label>
                    </div>
                    {scheduleEnabled && (
                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <div className="space-y-1">
                          <Label htmlFor="scheduledDate" className="text-xs">Data</Label>
                          <Input
                            id="scheduledDate"
                            type="date"
                            value={scheduledDate}
                            onChange={(e) => setScheduledDate(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="scheduledTime" className="text-xs">Horário</Label>
                          <Input
                            id="scheduledTime"
                            type="time"
                            value={scheduledTime}
                            onChange={(e) => setScheduledTime(e.target.value)}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground col-span-2">
                          O disparo começa sozinho nesse dia/horário, mesmo com o CRM fechado.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="dailyLimit">Limite de disparos por dia (opcional)</Label>
                    <Input
                      id="dailyLimit"
                      type="number"
                      min="1"
                      placeholder="Ex: 100 (deixe em branco para sem limite)"
                      value={dailyLimit}
                      onChange={(e) => setDailyLimit(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Ao atingir o limite, o disparo pausa e continua sozinho no dia seguinte.
                    </p>
                  </div>

                  <div className="space-y-2 border rounded-lg p-3">
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="windowEnabled"
                        checked={windowEnabled}
                        onChange={(e) => setWindowEnabled(e.target.checked)}
                        className="rounded"
                      />
                      <label htmlFor="windowEnabled" className="text-sm font-medium">
                        Restringir horário de envio automático
                      </label>
                    </div>
                    {windowEnabled && (
                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Início</Label>
                          <Input
                            type="time"
                            value={sendWindowStart}
                            onChange={(e) => setSendWindowStart(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Fim</Label>
                          <Input
                            type="time"
                            value={sendWindowEnd}
                            onChange={(e) => setSendWindowEnd(e.target.value)}
                          />
                        </div>
                        <p className="text-xs text-muted-foreground col-span-2">
                          Fora desse horário, o envio automático (agendado ou continuando de outro dia) espera até a janela abrir. Não afeta o "Iniciar Disparo" manual.
                        </p>
                      </div>
                    )}
                  </div>
                </CollapsibleContent>
              </Collapsible>

              <div className="space-y-4">
                <Label>Origem dos Destinatários</Label>
                <RadioGroup
                  value={sourceMode}
                  onValueChange={(value) => setSourceMode(value as 'crm' | 'upload')}
                  className="grid grid-cols-2 gap-4"
                >
                  <div className="flex items-center space-x-2 border rounded-lg p-4 cursor-pointer hover:bg-muted/50 transition-colors">
                    <RadioGroupItem value="crm" id="source-crm" />
                    <Label htmlFor="source-crm" className="flex items-center gap-2 cursor-pointer">
                      <Users className="w-4 h-4" />
                      Leads do CRM
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2 border rounded-lg p-4 cursor-pointer hover:bg-muted/50 transition-colors">
                    <RadioGroupItem value="upload" id="source-upload" />
                    <Label htmlFor="source-upload" className="flex items-center gap-2 cursor-pointer">
                      <Upload className="w-4 h-4" />
                      Importar lista (CSV)
                    </Label>
                  </div>
                </RadioGroup>

                {sourceMode === 'crm' ? (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="allLeads"
                        checked={allLeads}
                        onChange={(e) => setAllLeads(e.target.checked)}
                        className="rounded"
                      />
                      <label htmlFor="allLeads" className="text-sm">
                        Todos os leads da conta
                      </label>
                    </div>

                    {!allLeads && (
                      <div className="space-y-2">
                        <Label>Filtrar por etapas do funil:</Label>
                        <div className="grid grid-cols-2 gap-2">
                          {stages.map((stage) => (
                            <div key={stage.id} className="flex items-center space-x-2">
                              <input
                                type="checkbox"
                                id={`stage-${stage.id}`}
                                checked={selectedStages.includes(stage.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedStages([...selectedStages, stage.id]);
                                  } else {
                                    setSelectedStages(selectedStages.filter((s) => s !== stage.id));
                                  }
                                }}
                                className="rounded"
                              />
                              <label htmlFor={`stage-${stage.id}`} className="text-sm">
                                {stage.name}
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="pt-2">
                    <CsvUploadField onParsed={handleCsvParsed} onClear={handleCsvClear} />
                  </div>
                )}

                <div className="mt-2 p-3 bg-muted rounded-md">
                  <p className="text-sm font-medium">
                    📊 Destinatários selecionados: <strong>{getRecipientCount()}</strong>
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={handleCreateCampaign} disabled={!nome || !mensagem || getRecipientCount() === 0}>
                  Criar Campanha
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4">
        {campaigns.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">Nenhuma campanha criada ainda.</p>
              <p className="text-sm text-muted-foreground mt-2">
                Clique em "Nova Campanha" para começar.
              </p>
            </CardContent>
          </Card>
        ) : (
          campaigns.map((campaign) => {
            const isSending = sendingCampaigns.has(campaign.id);
            const progress = campaign.total_recipients > 0
              ? Math.round((campaign.sent_count / campaign.total_recipients) * 100)
              : 0;

            return (
              <Card key={campaign.id}>
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle>{campaign.nome}</CardTitle>
                      <CardDescription className="mt-2 flex flex-wrap items-center gap-2">
                        <span>Instância: {campaign.instance_name}</span>
                        <span>|</span>
                        <span>
                          Intervalo: {campaign.delay_seconds}
                          {campaign.delay_seconds_max && campaign.delay_seconds_max > campaign.delay_seconds
                            ? `-${campaign.delay_seconds_max}`
                            : ''}s
                        </span>
                        <span>|</span>
                        {getSourceBadge(campaign.recipients_source, campaign.uploaded_list_name)}
                        {campaign.status === 'scheduled' && campaign.scheduled_start_at && (
                          <>
                            <span>|</span>
                            <span>Agendada para {format(new Date(campaign.scheduled_start_at), 'dd/MM/yyyy HH:mm')}</span>
                          </>
                        )}
                        {campaign.daily_limit != null && (
                          <>
                            <span>|</span>
                            <span>
                              Hoje: {campaign.daily_count_date === format(new Date(), 'yyyy-MM-dd') ? (campaign.daily_sent_count || 0) : 0}/{campaign.daily_limit}
                            </span>
                          </>
                        )}
                      </CardDescription>
                    </div>
                    {getStatusBadge(campaign.status)}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <p className="text-sm text-muted-foreground mb-2">Mensagem:</p>
                      <p className="text-sm bg-muted p-3 rounded-md whitespace-pre-wrap">
                        {campaign.mensagem}
                      </p>
                    </div>

                    {campaign.image_url && (
                      <div>
                        <p className="text-sm text-muted-foreground mb-2">Imagem anexada:</p>
                        <img src={campaign.image_url} alt="Imagem da campanha" className="max-h-32 rounded-md border" />
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground">Total</p>
                        <p className="text-2xl font-bold">{campaign.total_recipients}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Enviados</p>
                        <p className="text-2xl font-bold text-green-600">{campaign.sent_count}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Falhas</p>
                        <p className="text-2xl font-bold text-red-600">{campaign.failed_count}</p>
                      </div>
                    </div>

                    {campaign.status !== 'finished' && (
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>Progresso</span>
                          <span>{progress}%</span>
                        </div>
                        <div className="w-full bg-muted rounded-full h-2">
                          <div
                            className="bg-primary h-2 rounded-full transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 flex-wrap">
                      {/* Botão Iniciar/Continuar */}
                      {(campaign.status === 'draft' || campaign.status === 'paused' || campaign.status === 'scheduled') && !isSending && (
                        <Button onClick={() => handleStartSending(campaign.id)}>
                          <Play className="w-4 h-4 mr-2" />
                          {campaign.status === 'scheduled'
                            ? 'Iniciar Agora'
                            : campaign.status === 'paused'
                            ? 'Continuar Disparo'
                            : 'Iniciar Disparo'}
                        </Button>
                      )}

                      {/* Botão Cancelar Agendamento */}
                      {campaign.status === 'scheduled' && !isSending && (
                        <Button variant="outline" onClick={() => handleCancelSchedule(campaign.id)}>
                          Cancelar Agendamento
                        </Button>
                      )}

                      {/* Botão Enviando... (quando está enviando) */}
                      {isSending && (
                        <Button disabled>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Enviando...
                        </Button>
                      )}

                      {/* Botão Pausar - aparece APENAS durante envio */}
                      {isSending && (
                        <Button
                          variant="outline"
                          onClick={() => handlePauseCampaign(campaign.id)}
                          className="border-orange-500 text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-950"
                        >
                          <Pause className="w-4 h-4 mr-2" />
                          Pausar
                        </Button>
                      )}

                      {/* Botão Continuar - quando status "sending" mas não está enviando ativamente */}
                      {campaign.status === 'sending' && !isSending && (
                        <Button onClick={() => handleStartSending(campaign.id)}>
                          <Send className="w-4 h-4 mr-2" />
                          Continuar Disparo
                        </Button>
                      )}

                      {/* Botão Ver Destinatários */}
                      <Button
                        variant="outline"
                        onClick={() => toggleRecipients(campaign.id)}
                      >
                        <Users className="w-4 h-4 mr-2" />
                        Ver Destinatários
                        {expandedCampaign === campaign.id ? (
                          <ChevronUp className="w-4 h-4 ml-1" />
                        ) : (
                          <ChevronDown className="w-4 h-4 ml-1" />
                        )}
                      </Button>

                      {/* Botão Excluir */}
                      <Button
                        variant="destructive"
                        onClick={() => handleDeleteCampaign(campaign.id)}
                        disabled={isSending}
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Excluir
                      </Button>
                    </div>

                    {/* Recipients list */}
                    {expandedCampaign === campaign.id && (
                      <div className="mt-4 border rounded-lg">
                        <div className="p-3 border-b flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium mr-2">Filtrar:</span>
                          {(['all', 'sent', 'failed', 'pending'] as const).map((f) => (
                            <Button
                              key={f}
                              size="sm"
                              variant={recipientFilter === f ? 'default' : 'outline'}
                              onClick={() => setRecipientFilter(f)}
                              className="h-7 text-xs"
                            >
                              {f === 'all' ? 'Todos' : f === 'sent' ? 'Enviados' : f === 'failed' ? 'Falhas' : 'Pendentes'}
                              {f !== 'all' && (
                                <span className="ml-1">
                                  ({recipients.filter(r => r.status === f).length})
                                </span>
                              )}
                            </Button>
                          ))}
                        </div>

                        {recipientsLoading ? (
                          <div className="flex items-center justify-center p-8">
                            <Loader2 className="w-6 h-6 animate-spin" />
                          </div>
                        ) : filteredRecipients.length === 0 ? (
                          <div className="p-8 text-center text-muted-foreground text-sm">
                            Nenhum destinatário encontrado.
                          </div>
                        ) : (
                          <TooltipProvider>
                            <div className="max-h-[400px] overflow-auto">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead>Nome</TableHead>
                                    <TableHead>Telefone</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Horário</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {filteredRecipients.map((r) => (
                                    <TableRow key={r.id}>
                                      <TableCell className="font-medium">
                                        {r.lead_name || r.name || '—'}
                                      </TableCell>
                                      <TableCell className="text-muted-foreground">
                                        {r.phone}
                                      </TableCell>
                                      <TableCell>
                                        {r.status === 'failed' && r.error_message ? (
                                          <Tooltip>
                                            <TooltipTrigger asChild>
                                              <span className="cursor-help">
                                                {getRecipientStatusBadge(r.status)}
                                              </span>
                                            </TooltipTrigger>
                                            <TooltipContent className="max-w-xs">
                                              <p className="text-xs">{r.error_message}</p>
                                            </TooltipContent>
                                          </Tooltip>
                                        ) : (
                                          getRecipientStatusBadge(r.status)
                                        )}
                                      </TableCell>
                                      <TableCell className="text-muted-foreground text-xs">
                                        {r.sent_at ? format(new Date(r.sent_at), 'dd/MM HH:mm:ss') : '—'}
                                      </TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                          </TooltipProvider>
                        )}

                        {recipients.length >= recipientLimit && (
                          <div className="p-3 border-t text-center">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setRecipientLimit(prev => prev + 200);
                                loadRecipients(campaign.id);
                              }}
                            >
                              Carregar mais...
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}

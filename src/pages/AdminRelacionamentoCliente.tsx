import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { useIsAgencyMember } from '@/hooks/useAgencyTaskNotifications';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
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
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Loader2, Users, RefreshCw, ChevronsUpDown, Check, MessageSquare, ChevronDown, ExternalLink, Phone, X, Plus, AlertTriangle, Unlink } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';

interface Account {
  id: string;
  name: string;
  status: string;
}

interface MonitoredInactiveClient {
  account_id: string;
  name: string;
  status: string;
  whatsapp_group_name: string | null;
}

interface RelationshipSettings {
  whatsapp_group_jid: string | null;
  whatsapp_group_name: string | null;
  google_doc_id: string | null;
  direct_contact_phones: string[];
}

interface HistoryEntry {
  id: string;
  summary_date: string;
  summary: string;
  sentiment: string | null;
  engagement: string | null;
  max_response_gap_hours: number | null;
  highlights: string[] | null;
  message_count: number;
}

interface AlertSettings {
  instance_name: string | null;
  alert_group_jid: string | null;
  alert_group_name: string | null;
  response_sla_minutes: number;
}

interface RawMessage {
  id: string;
  source: 'Grupo' | 'Particular' | 'Direto';
  sender: string;
  message: string | null;
  direction: string | null;
  created_at: string;
}

const SENTIMENT_CONFIG: Record<string, { label: string; className: string }> = {
  positivo: { label: '🙂 Positivo', className: 'bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/20' },
  neutro: { label: '😐 Neutro', className: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20' },
  atencao: { label: '⚠️ Atenção', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20' },
  negativo: { label: '🔴 Negativo', className: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/20' },
};

const ENGAGEMENT_CONFIG: Record<string, { label: string; className: string }> = {
  responsivo: { label: '⚡ Responsivo', className: 'bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/20' },
  moderado: { label: '🙂 Moderado', className: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20' },
  lento: { label: '🐢 Lento', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20' },
  sem_resposta: { label: '🚨 Sem resposta', className: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/20' },
};

export default function AdminRelacionamentoCliente() {
  const navigate = useNavigate();
  const { data: membership, isLoading: membershipLoading } = useIsAgencyMember();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [settings, setSettings] = useState<RelationshipSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(false);

  const [instances, setInstances] = useState<{ instance_name: string; connected_phone: string | null }[]>([]);
  const [selectedInstanceName, setSelectedInstanceName] = useState('');
  const [loadingInstances, setLoadingInstances] = useState(false);

  const [groupPickerOpen, setGroupPickerOpen] = useState(false);
  const [groups, setGroups] = useState<{ id: string; subject: string }[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [refreshingGroups, setRefreshingGroups] = useState(false);
  const [savingGroup, setSavingGroup] = useState(false);

  const [newDirectPhone, setNewDirectPhone] = useState('');
  const [savingDirectPhone, setSavingDirectPhone] = useState(false);

  const [alertSettings, setAlertSettings] = useState<AlertSettings | null>(null);
  const [loadingAlertSettings, setLoadingAlertSettings] = useState(false);
  const [alertInstanceName, setAlertInstanceName] = useState('');
  const [alertGroupPickerOpen, setAlertGroupPickerOpen] = useState(false);
  const [alertGroups, setAlertGroups] = useState<{ id: string; subject: string }[]>([]);
  const [loadingAlertGroups, setLoadingAlertGroups] = useState(false);
  const [refreshingAlertGroups, setRefreshingAlertGroups] = useState(false);
  const [savingAlertGroup, setSavingAlertGroup] = useState(false);
  const [slaMinutesInput, setSlaMinutesInput] = useState('60');
  const [savingSla, setSavingSla] = useState(false);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const [rawMessages, setRawMessages] = useState<RawMessage[]>([]);
  const [loadingRaw, setLoadingRaw] = useState(false);

  const [monitoredInactive, setMonitoredInactive] = useState<MonitoredInactiveClient[]>([]);
  const [loadingMonitoredInactive, setLoadingMonitoredInactive] = useState(false);
  const [unlinkingAccountId, setUnlinkingAccountId] = useState<string | null>(null);

  const loadMonitoredInactive = useCallback(async () => {
    setLoadingMonitoredInactive(true);
    try {
      // Sem FK direta entre client_relationship_settings e agency_clients (ambas
      // só referenciam accounts) — o PostgREST não embeda uma na outra, então
      // junta no cliente a partir dos account_id monitorados.
      const { data: monitored } = await supabase
        .from('client_relationship_settings')
        .select('account_id, whatsapp_group_name')
        .not('whatsapp_group_jid', 'is', null);
      const accountIds = (monitored || []).map((m: any) => m.account_id as string);
      if (!accountIds.length) {
        setMonitoredInactive([]);
        return;
      }
      const { data: clients } = await supabase
        .from('agency_clients')
        .select('account_id, name, status')
        .in('account_id', accountIds)
        .neq('status', 'ativo');
      const groupNameByAccount = new Map((monitored || []).map((m: any) => [m.account_id, m.whatsapp_group_name as string | null]));
      const rows = (clients || []).map((c: any) => ({
        account_id: c.account_id as string,
        name: c.name as string,
        status: c.status as string,
        whatsapp_group_name: groupNameByAccount.get(c.account_id) || null,
      }));
      setMonitoredInactive(rows);
    } finally {
      setLoadingMonitoredInactive(false);
    }
  }, []);

  useEffect(() => {
    loadMonitoredInactive();
  }, [loadMonitoredInactive]);

  async function handleUnlinkGroup(accountId: string) {
    setUnlinkingAccountId(accountId);
    try {
      const { error } = await supabase
        .from('client_relationship_settings')
        .update({ whatsapp_group_jid: null, whatsapp_group_name: null })
        .eq('account_id', accountId);
      if (error) throw error;
      toast.success('Grupo desvinculado — a IA não vai mais ler esse grupo');
      if (accountId === selectedAccountId) await loadSettings();
      await loadMonitoredInactive();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao desvincular grupo');
    } finally {
      setUnlinkingAccountId(null);
    }
  }

  useEffect(() => {
    supabase
      .from('agency_clients')
      .select('account_id, name, status')
      .not('account_id', 'is', null)
      .order('name')
      .then(({ data }) => {
        const seen = new Set<string>();
        const unique = (data || [])
          .filter((c: any) => {
            if (!c.account_id || seen.has(c.account_id)) return false;
            seen.add(c.account_id);
            return true;
          })
          .map((c: any) => ({ id: c.account_id as string, name: c.name as string, status: c.status as string }));
        setAccounts(unique);
      });
  }, []);

  // As instâncias de WhatsApp são carregadas uma vez, pra agência toda — o
  // número que fica nos grupos dos clientes costuma ser um só, compartilhado
  // entre todos eles, não uma instância própria por cliente.
  useEffect(() => {
    setLoadingInstances(true);
    supabase
      .from('whatsapp_instances')
      .select('instance_name, connected_phone')
      .eq('status', 'connected')
      .order('instance_name')
      .then(({ data }) => {
        const rows = (data || []) as { instance_name: string; connected_phone: string | null }[];
        setInstances(rows);
        if (rows.length === 1) {
          setSelectedInstanceName(rows[0].instance_name);
          // Não sobrescreve se o alerta já tiver uma instância salva (carregada por loadAlertSettings).
          setAlertInstanceName((prev) => prev || rows[0].instance_name);
        }
        setLoadingInstances(false);
      });
  }, []);

  const loadSettings = useCallback(async () => {
    if (!selectedAccountId) return;
    setLoadingSettings(true);
    try {
      const { data } = await supabase
        .from('client_relationship_settings')
        .select('whatsapp_group_jid, whatsapp_group_name, google_doc_id, direct_contact_phones')
        .eq('account_id', selectedAccountId)
        .maybeSingle();
      setSettings((data as RelationshipSettings) || null);
    } finally {
      setLoadingSettings(false);
    }
  }, [selectedAccountId]);

  const loadHistory = useCallback(async () => {
    if (!selectedAccountId) return;
    setLoadingHistory(true);
    try {
      const { data } = await supabase
        .from('client_relationship_history')
        .select('id, summary_date, summary, sentiment, engagement, max_response_gap_hours, highlights, message_count')
        .eq('account_id', selectedAccountId)
        .order('summary_date', { ascending: false })
        .limit(60);
      setHistory((data || []) as HistoryEntry[]);
    } finally {
      setLoadingHistory(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    setSettings(null);
    setHistory([]);
    setExpandedDate(null);
    if (selectedAccountId) {
      loadSettings();
      loadHistory();
    }
  }, [selectedAccountId, loadSettings, loadHistory]);

  const loadAlertSettings = useCallback(async () => {
    setLoadingAlertSettings(true);
    try {
      const { data } = await supabase
        .from('client_relationship_alert_settings')
        .select('instance_name, alert_group_jid, alert_group_name, response_sla_minutes')
        .eq('id', true)
        .maybeSingle();
      const row = data as AlertSettings | null;
      setAlertSettings(row);
      // Não sobrescreve o default de instância única (carregado por outro efeito) com vazio.
      if (row?.instance_name) setAlertInstanceName(row.instance_name);
      setSlaMinutesInput(String(row?.response_sla_minutes ?? 60));
    } finally {
      setLoadingAlertSettings(false);
    }
  }, []);

  useEffect(() => {
    loadAlertSettings();
  }, [loadAlertSettings]);

  const loadAlertGroupsFromCache = useCallback(async (instanceName: string) => {
    if (!instanceName) {
      setAlertGroups([]);
      return;
    }
    setLoadingAlertGroups(true);
    try {
      const { data } = await supabase
        .from('whatsapp_instance_groups')
        .select('group_jid, group_name')
        .eq('instance_name', instanceName)
        .order('group_name');
      setAlertGroups((data || []).map((g: any) => ({ id: g.group_jid as string, subject: (g.group_name as string) || g.group_jid })));
    } finally {
      setLoadingAlertGroups(false);
    }
  }, []);

  useEffect(() => {
    loadAlertGroupsFromCache(alertInstanceName);
  }, [alertInstanceName, loadAlertGroupsFromCache]);

  async function handleRefreshAlertGroups() {
    if (!alertInstanceName) return;
    setRefreshingAlertGroups(true);
    try {
      const { data, error } = await supabase.functions.invoke('whatsapp-list-groups', {
        body: { instance_name: alertInstanceName },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setAlertGroups(data?.groups || []);
      toast.success('Lista de grupos atualizada');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao atualizar grupos do WhatsApp');
    } finally {
      setRefreshingAlertGroups(false);
    }
  }

  async function handleSelectAlertGroup(group: { id: string; subject: string }) {
    setSavingAlertGroup(true);
    try {
      const { error } = await supabase.from('client_relationship_alert_settings').upsert({
        id: true,
        instance_name: alertInstanceName,
        alert_group_jid: group.id,
        alert_group_name: group.subject,
      });
      if (error) throw error;
      toast.success('Grupo de alerta vinculado com sucesso');
      setAlertGroupPickerOpen(false);
      await loadAlertSettings();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao vincular grupo de alerta');
    } finally {
      setSavingAlertGroup(false);
    }
  }

  async function handleSaveSla() {
    const minutes = parseInt(slaMinutesInput, 10);
    if (!minutes || minutes < 5) {
      toast.error('Informe um número de minutos válido (mínimo 5)');
      return;
    }
    setSavingSla(true);
    try {
      const { error } = await supabase.from('client_relationship_alert_settings').upsert({
        id: true,
        response_sla_minutes: minutes,
      });
      if (error) throw error;
      toast.success('Tempo limite salvo');
      await loadAlertSettings();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao salvar tempo limite');
    } finally {
      setSavingSla(false);
    }
  }

  const loadGroupsFromCache = useCallback(async (instanceName: string) => {
    if (!instanceName) {
      setGroups([]);
      return;
    }
    setLoadingGroups(true);
    try {
      const { data } = await supabase
        .from('whatsapp_instance_groups')
        .select('group_jid, group_name')
        .eq('instance_name', instanceName)
        .order('group_name');
      setGroups((data || []).map((g: any) => ({ id: g.group_jid as string, subject: (g.group_name as string) || g.group_jid })));
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  useEffect(() => {
    loadGroupsFromCache(selectedInstanceName);
  }, [selectedInstanceName, loadGroupsFromCache]);

  async function handleRefreshGroups() {
    if (!selectedInstanceName) return;
    setRefreshingGroups(true);
    try {
      const { data, error } = await supabase.functions.invoke('whatsapp-list-groups', {
        body: { instance_name: selectedInstanceName },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setGroups(data?.groups || []);
      toast.success('Lista de grupos atualizada');
    } catch (err: any) {
      toast.error(err.message || 'Erro ao atualizar grupos do WhatsApp');
    } finally {
      setRefreshingGroups(false);
    }
  }

  async function handleSelectGroup(group: { id: string; subject: string }) {
    setSavingGroup(true);
    try {
      const { error } = await supabase.from('client_relationship_settings').upsert({
        account_id: selectedAccountId,
        whatsapp_group_jid: group.id,
        whatsapp_group_name: group.subject,
      });
      if (error) throw error;
      toast.success('Grupo vinculado com sucesso');
      setGroupPickerOpen(false);
      await loadSettings();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao vincular grupo');
    } finally {
      setSavingGroup(false);
    }
  }

  function normalizePhone(phone: string): string {
    let digits = phone.replace(/\D/g, '');
    if (!digits.startsWith('55') && digits.length <= 11) digits = '55' + digits;
    return digits;
  }

  async function handleAddDirectPhone() {
    const phone = normalizePhone(newDirectPhone);
    if (!phone || phone.length < 12) {
      toast.error('Digite um número válido com DDD');
      return;
    }
    const current = settings?.direct_contact_phones || [];
    if (current.includes(phone)) {
      toast.error('Esse número já está cadastrado');
      return;
    }
    setSavingDirectPhone(true);
    try {
      const { error } = await supabase.from('client_relationship_settings').upsert({
        account_id: selectedAccountId,
        direct_contact_phones: [...current, phone],
      });
      if (error) throw error;
      toast.success('Número adicionado');
      setNewDirectPhone('');
      await loadSettings();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao adicionar número');
    } finally {
      setSavingDirectPhone(false);
    }
  }

  async function handleRemoveDirectPhone(phone: string) {
    const current = settings?.direct_contact_phones || [];
    try {
      const { error } = await supabase
        .from('client_relationship_settings')
        .update({ direct_contact_phones: current.filter((p) => p !== phone) })
        .eq('account_id', selectedAccountId);
      if (error) throw error;
      await loadSettings();
    } catch (err: any) {
      toast.error(err.message || 'Erro ao remover número');
    }
  }

  async function toggleRawMessages(dateStr: string) {
    if (expandedDate === dateStr) {
      setExpandedDate(null);
      return;
    }
    setExpandedDate(dateStr);
    setLoadingRaw(true);
    try {
      const start = `${dateStr}T00:00:00-03:00`;
      const end = `${dateStr}T23:59:59.999-03:00`;

      const [{ data: relMsgs }, { data: leadMsgs }] = await Promise.all([
        supabase
          .from('client_relationship_messages')
          .select('id, sender_name, sender_phone, message, direction, source, created_at')
          .eq('account_id', selectedAccountId)
          .gte('created_at', start)
          .lte('created_at', end)
          .order('created_at', { ascending: true }),
        supabase
          .from('lead_interactions')
          .select('id, push_name, message, direction, created_at')
          .eq('account_id', selectedAccountId)
          .gte('created_at', start)
          .lte('created_at', end)
          .order('created_at', { ascending: true }),
      ]);

      const merged: RawMessage[] = [
        ...(relMsgs || []).map((m: any) => {
          const source: 'Grupo' | 'Particular' = m.source === 'direct' ? 'Particular' : 'Grupo';
          return {
            id: m.id,
            source,
            sender: m.direction === 'out' ? 'Agência' : m.sender_name || m.sender_phone || 'Contato',
            message: m.message,
            direction: m.direction,
            created_at: m.created_at,
          };
        }),
        ...(leadMsgs || []).map((m: any) => ({
          id: m.id,
          source: 'Direto' as const,
          sender: m.direction === 'out' ? 'Agência' : m.push_name || 'Contato',
          message: m.message,
          direction: m.direction,
          created_at: m.created_at,
        })),
      ].sort((a, b) => a.created_at.localeCompare(b.created_at));

      setRawMessages(merged);
    } finally {
      setLoadingRaw(false);
    }
  }

  if (membershipLoading || !membership?.isMember) {
    if (!membershipLoading && membership && !membership.isMember) {
      toast.error('Acesso restrito à equipe da agência');
      navigate('/admin');
    }
    return (
      <AdminLayout>
        <div className="container mx-auto p-6">Carregando...</div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-4xl space-y-6">
        <div className="flex items-center gap-3">
          <MessageSquare className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold">Relacionamento com o Cliente</h1>
            <p className="text-muted-foreground">
              Histórico gerado por IA a partir das conversas de WhatsApp — uso interno do CS, o cliente não vê essa tela
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Alerta de demora da equipe
            </CardTitle>
            <CardDescription>
              Se o cliente ficar sem resposta no grupo por mais tempo que o limite abaixo, avisa automaticamente num grupo interno.
              Identifica quem é da equipe pelos números cadastrados em Equipe da Agência.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingInstances ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : instances.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma instância de WhatsApp conectada na agência ainda.</p>
            ) : instances.length > 1 ? (
              <div>
                <p className="text-xs text-muted-foreground mb-1.5">Instância que vai mandar o aviso:</p>
                <Select value={alertInstanceName} onValueChange={setAlertInstanceName}>
                  <SelectTrigger className="max-w-sm">
                    <SelectValue placeholder="Selecione a instância" />
                  </SelectTrigger>
                  <SelectContent>
                    {instances.map((inst) => (
                      <SelectItem key={inst.instance_name} value={inst.instance_name}>
                        {inst.instance_name}
                        {inst.connected_phone ? ` (${inst.connected_phone})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Instância: <span className="font-medium">{instances[0].instance_name}</span>
                {instances[0].connected_phone ? ` (${instances[0].connected_phone})` : ''}
              </p>
            )}

            {loadingAlertSettings ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : (
              <div className="flex items-center justify-between">
                <div>
                  {alertSettings?.alert_group_jid ? (
                    <>
                      <p className="text-sm font-medium">{alertSettings.alert_group_name || alertSettings.alert_group_jid}</p>
                      <p className="text-xs text-muted-foreground">{alertSettings.alert_group_jid}</p>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nenhum grupo de alerta vinculado ainda.</p>
                  )}
                </div>
                <Popover open={alertGroupPickerOpen} onOpenChange={setAlertGroupPickerOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant={alertSettings?.alert_group_jid ? 'outline' : 'default'}
                      size="sm"
                      disabled={!alertInstanceName}
                    >
                      <ChevronsUpDown className="h-3.5 w-3.5 mr-1.5" />
                      {alertSettings?.alert_group_jid ? 'Trocar grupo' : 'Selecionar grupo'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[340px] p-0" align="end">
                    <Command shouldFilter>
                      <CommandInput placeholder="Buscar pelo nome do grupo..." />
                      <CommandList>
                        <CommandEmpty>
                          {loadingAlertGroups ? 'Carregando...' : 'Nenhum grupo em cache — clique em "Atualizar lista" abaixo.'}
                        </CommandEmpty>
                        <CommandGroup>
                          {alertGroups.map((g) => (
                            <CommandItem key={g.id} value={g.subject} onSelect={() => handleSelectAlertGroup(g)} disabled={savingAlertGroup}>
                              {g.subject}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                    <div className="border-t p-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="w-full text-xs"
                        onClick={handleRefreshAlertGroups}
                        disabled={refreshingAlertGroups}
                      >
                        {refreshingAlertGroups ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Atualizar lista de grupos
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            )}

            <div className="flex items-center gap-2 border-t pt-3">
              <p className="text-xs text-muted-foreground">Avisar depois de</p>
              <Input
                type="number"
                min={5}
                value={slaMinutesInput}
                onChange={(e) => setSlaMinutesInput(e.target.value)}
                className="w-20 h-8"
              />
              <p className="text-xs text-muted-foreground">minutos sem resposta</p>
              <Button size="sm" variant="outline" onClick={handleSaveSla} disabled={savingSla} className="ml-auto">
                {savingSla ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Salvar'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {(loadingMonitoredInactive || monitoredInactive.length > 0) && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Unlink className="h-4 w-4" />
                Clientes não ativos ainda monitorados
              </CardTitle>
              <CardDescription>
                Clientes com status diferente de "ativo" cujo grupo a IA ainda está lendo — desvincule quem não atendemos mais
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {loadingMonitoredInactive ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : (
                monitoredInactive.map((c) => (
                  <div key={c.account_id} className="flex items-center justify-between border rounded-md px-3 py-2">
                    <div>
                      <p className="text-sm font-medium">{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.whatsapp_group_name} · status: {c.status}
                      </p>
                    </div>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" disabled={unlinkingAccountId === c.account_id}>
                          {unlinkingAccountId === c.account_id ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <Unlink className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Desvincular
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Desvincular grupo de "{c.name}"?</AlertDialogTitle>
                          <AlertDialogDescription>
                            A IA para de ler o grupo "{c.whatsapp_group_name}". O histórico já gerado continua disponível, só para
                            de gerar resumos novos.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleUnlinkGroup(c.account_id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Desvincular
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Cliente</CardTitle>
            <CardDescription>Escolha a conta para ver ou configurar o histórico</CardDescription>
          </CardHeader>
          <CardContent>
            <Select value={selectedAccountId} onValueChange={setSelectedAccountId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um cliente" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {selectedAccountId && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                Grupo do WhatsApp
              </CardTitle>
              <CardDescription>
                Fonte principal do histórico — o número conectado precisa já estar no grupo do cliente
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingInstances ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : instances.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma instância de WhatsApp conectada na agência ainda.
                </p>
              ) : instances.length > 1 ? (
                <div>
                  <p className="text-xs text-muted-foreground mb-1.5">
                    De qual instância buscar os grupos (geralmente o número que fica em todos os grupos dos clientes):
                  </p>
                  <Select value={selectedInstanceName} onValueChange={setSelectedInstanceName}>
                    <SelectTrigger className="max-w-sm">
                      <SelectValue placeholder="Selecione a instância" />
                    </SelectTrigger>
                    <SelectContent>
                      {instances.map((inst) => (
                        <SelectItem key={inst.instance_name} value={inst.instance_name}>
                          {inst.instance_name}
                          {inst.connected_phone ? ` (${inst.connected_phone})` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Instância: <span className="font-medium">{instances[0].instance_name}</span>
                  {instances[0].connected_phone ? ` (${instances[0].connected_phone})` : ''}
                </p>
              )}

              {loadingSettings ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    {settings?.whatsapp_group_jid ? (
                      <>
                        <p className="text-sm font-medium">{settings.whatsapp_group_name || settings.whatsapp_group_jid}</p>
                        <p className="text-xs text-muted-foreground">{settings.whatsapp_group_jid}</p>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">Nenhum grupo vinculado ainda.</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {settings?.whatsapp_group_jid && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="outline" size="sm" disabled={unlinkingAccountId === selectedAccountId}>
                            {unlinkingAccountId === selectedAccountId ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            ) : (
                              <Unlink className="h-3.5 w-3.5 mr-1.5" />
                            )}
                            Desvincular
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Desvincular grupo?</AlertDialogTitle>
                            <AlertDialogDescription>
                              A IA para de ler o grupo "{settings.whatsapp_group_name || settings.whatsapp_group_jid}" — útil pra clientes
                              que não são mais atendidos. O histórico já gerado continua disponível, só para de gerar resumos novos.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleUnlinkGroup(selectedAccountId)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Desvincular
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                    <Popover open={groupPickerOpen} onOpenChange={setGroupPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant={settings?.whatsapp_group_jid ? 'outline' : 'default'}
                        size="sm"
                        disabled={!selectedInstanceName}
                      >
                        <ChevronsUpDown className="h-3.5 w-3.5 mr-1.5" />
                        {settings?.whatsapp_group_jid ? 'Trocar grupo' : 'Selecionar grupo'}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[340px] p-0" align="end">
                      <Command shouldFilter>
                        <CommandInput placeholder="Buscar pelo nome do grupo..." />
                        <CommandList>
                          <CommandEmpty>
                            {loadingGroups ? 'Carregando...' : 'Nenhum grupo em cache — clique em "Atualizar lista" abaixo.'}
                          </CommandEmpty>
                          <CommandGroup>
                            {groups.map((g) => (
                              <CommandItem key={g.id} value={g.subject} onSelect={() => handleSelectGroup(g)} disabled={savingGroup}>
                                {g.subject}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                      <div className="border-t p-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="w-full text-xs"
                          onClick={handleRefreshGroups}
                          disabled={refreshingGroups}
                        >
                          {refreshingGroups ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                          )}
                          Atualizar lista de grupos
                        </Button>
                      </div>
                    </PopoverContent>
                  </Popover>
                  </div>
                </div>
              )}

              {settings?.google_doc_id && (
                <div className="flex items-center justify-between border-t pt-3">
                  <p className="text-sm text-muted-foreground">
                    Documento de relacionamento no Drive (atualizado toda semana)
                  </p>
                  <a
                    href={`https://docs.google.com/document/d/${settings.google_doc_id}/edit`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Button variant="outline" size="sm">
                      Abrir Google Doc
                      <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                    </Button>
                  </a>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {selectedAccountId && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Phone className="h-4 w-4" />
                Contatos diretos (particular)
              </CardTitle>
              <CardDescription>
                Números de pessoas que preferem falar no particular em vez do grupo — o agente também lê essas conversas
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(settings?.direct_contact_phones || []).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {settings!.direct_contact_phones.map((phone) => (
                    <Badge key={phone} variant="secondary" className="gap-1.5 py-1">
                      {phone}
                      <button
                        type="button"
                        onClick={() => handleRemoveDirectPhone(phone)}
                        className="hover:text-destructive"
                        title="Remover"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <Input
                  placeholder="Ex: 11999998888"
                  value={newDirectPhone}
                  onChange={(e) => setNewDirectPhone(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddDirectPhone()}
                  className="max-w-xs"
                />
                <Button size="sm" onClick={handleAddDirectPhone} disabled={savingDirectPhone}>
                  {savingDirectPhone ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {selectedAccountId && (
          <Card>
            <CardHeader>
              <CardTitle>Histórico de relacionamento</CardTitle>
              <CardDescription>Gerado automaticamente todo dia a partir das conversas do dia anterior</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingHistory ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : history.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum histórico ainda. Ele aparece aqui a partir do primeiro dia com mensagens depois do grupo vinculado.
                </p>
              ) : (
                history.map((entry) => {
                  const sentimentCfg = SENTIMENT_CONFIG[entry.sentiment || 'neutro'] || SENTIMENT_CONFIG.neutro;
                  const engagementCfg = entry.engagement ? ENGAGEMENT_CONFIG[entry.engagement] : null;
                  const isExpanded = expandedDate === entry.summary_date;
                  return (
                    <div key={entry.id} className="border rounded-lg p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold">
                          {format(new Date(entry.summary_date + 'T12:00:00'), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                        </p>
                        <div className="flex gap-1.5">
                          {engagementCfg && (
                            <Badge variant="outline" className={engagementCfg.className}>
                              {engagementCfg.label}
                            </Badge>
                          )}
                          <Badge variant="outline" className={sentimentCfg.className}>
                            {sentimentCfg.label}
                          </Badge>
                        </div>
                      </div>
                      <p className="text-sm">{entry.summary}</p>
                      {entry.max_response_gap_hours != null && entry.max_response_gap_hours >= 12 && (
                        <p className="text-xs text-amber-600 dark:text-amber-400">
                          ⏱️ Maior intervalo sem resposta do cliente: {entry.max_response_gap_hours}h
                        </p>
                      )}
                      {entry.highlights && entry.highlights.length > 0 && (
                        <ul className="text-sm text-muted-foreground list-disc pl-5">
                          {entry.highlights.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        <p className="text-xs text-muted-foreground">{entry.message_count} mensagem(ns) analisada(s)</p>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7"
                          onClick={() => toggleRawMessages(entry.summary_date)}
                        >
                          <ChevronDown className={cn('h-3.5 w-3.5 mr-1 transition-transform', isExpanded && 'rotate-180')} />
                          {isExpanded ? 'Ocultar mensagens' : 'Ver mensagens'}
                        </Button>
                      </div>
                      {isExpanded && (
                        <div className="mt-2 space-y-1.5 border-t pt-2 max-h-80 overflow-y-auto">
                          {loadingRaw ? (
                            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                          ) : rawMessages.length === 0 ? (
                            <p className="text-xs text-muted-foreground">Nenhuma mensagem encontrada.</p>
                          ) : (
                            rawMessages.map((m) => (
                              <div key={`${m.source}-${m.id}`} className="text-xs">
                                <span className="text-muted-foreground">
                                  [{format(new Date(m.created_at), 'HH:mm')}] ({m.source}){' '}
                                </span>
                                <span className="font-medium">{m.sender}:</span> {m.message || '(mídia)'}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}

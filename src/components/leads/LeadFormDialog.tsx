import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Lead } from '@/types/lead';
import { LEAD_SOURCES } from '@/lib/leadSourceMapper';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { useUsers } from '@/hooks/useUsers';
import { useInterestOptions } from '@/hooks/useInterestOptions';
import { useNicheOptions } from '@/hooks/useNicheOptions';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarIcon, X, Settings, Paperclip, ChevronDown, Instagram, Globe } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';
import { LeadAttachments } from './LeadAttachments';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useLeadObservations } from '@/hooks/useLeadObservations';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';

interface LeadFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead?: Lead | null;
  onSave: (lead: Partial<Lead>) => Promise<void>;
}

export function LeadFormDialog({ open, onOpenChange, lead, onSave }: LeadFormDialogProps) {
  const { stages } = usePipelineStages();
  const { users } = useUsers();
  const { options: interestOptions } = useInterestOptions();
  const { options: nicheOptions } = useNicheOptions();
  const { isAdmin } = useIsAdmin();
  const { permissions } = useStaffPermissions();
  const { currentAccountId } = useCurrentAccount();
  const { observations, loading: obsLoading, saving: savingObs, addObservation, refetch: refetchObservations } = useLeadObservations(lead?.id || null);
  const [newObservation, setNewObservation] = useState('');
  
  const canEditLeadSource = isAdmin || permissions.isAgencyStaff;
  
  const [formData, setFormData] = useState<Partial<Lead>>({
    nome: '',
    email: '',
    telefone: '',
    interesse: '',
    nicho: '',
    valor: undefined,
    cidade: '',
    uf: '',
    instagram_url: '',
    website_url: '',
    stage_id: stages[0]?.id,
    assigned_to: null,
    follow_up_date: null,
    lead_source: 'Não informado',
    etapa_funil: 'Novo Lead',
  });
  const [loading, setLoading] = useState(false);
  const [utmOpen, setUtmOpen] = useState(false);

  // Resetar o textarea de nova observação ao trocar de lead ou abrir/fechar o diálogo,
  // para que o texto digitado em um card não apareça em outro.
  useEffect(() => {
    setNewObservation('');
    if (open && lead?.id) refetchObservations();
  }, [lead?.id, open, refetchObservations]);


  useEffect(() => {
    if (lead) {
      // NUNCA copiar o campo legado `observacoes` para o formData,
      // senão ele é regravado em todo Salvar e pode vazar entre leads
      // se o usuário trocar de lead sem fechar o diálogo.
      const { observacoes: _legacy, ...rest } = lead as any;
      setFormData(rest);
    } else if (stages.length > 0) {
      setFormData({
        nome: '',
        email: '',
        telefone: '',
        interesse: '',
        nicho: '',
        valor: undefined,
        cidade: '',
        uf: '',
        instagram_url: '',
        website_url: '',
        stage_id: stages[0]?.id,
        assigned_to: null,
        follow_up_date: null,
        lead_source: 'Não informado',
        etapa_funil: 'Novo Lead',
      });
    }
  }, [lead, open, stages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.nome || !formData.telefone) {
      toast.error('Nome e telefone são obrigatórios');
      return;
    }

    if (formData.uf && formData.uf.length > 2) {
      toast.error('UF deve ter no máximo 2 caracteres');
      return;
    }

    // Garantir que stage_id está preenchido
    const dataToSave = { ...formData };
    if (!dataToSave.stage_id && stages.length > 0) {
      dataToSave.stage_id = stages[0].id;
    }

    if (!dataToSave.stage_id) {
      toast.error('Aguarde o carregamento das etapas do funil');
      return;
    }

    // Sincronizar etapa_funil com o nome da stage selecionada
    const selectedStage = stages.find(s => s.id === dataToSave.stage_id);
    if (selectedStage) {
      const validEtapas = ['Novo Lead', 'Em atendimento', 'Em Agendamento', 
        'Reunião Agendada', 'Proposta Enviada', 'Ganho', 'Perdido', 
        'Sem interesse', 'Ghost', 'Nutrir'];
      dataToSave.etapa_funil = validEtapas.includes(selectedStage.name) 
        ? selectedStage.name as any 
        : 'Novo Lead';
    }

    // Garantir que assigned_to é null se não selecionado (evita erro de FK)
    if (!dataToSave.assigned_to || dataToSave.assigned_to === 'none') {
      dataToSave.assigned_to = null;
    }

    // Remover campos calculados/não-editáveis antes de salvar
    // `observacoes` é campo legado: nunca regravar pelo diálogo (ver useEffect acima).
    const { interaction_count, id, data_criacao, has_unread_message, last_message_preview, ultima_interacao_at, observacoes: _legacyObs, ...cleanData } = dataToSave as any;

    // Detectar se a data de follow-up mudou para registrar como follow-up realizado
    const followUpChanged = lead?.id && lead?.account_id
      && formData.follow_up_date !== lead.follow_up_date;

    setLoading(true);
    try {
      await onSave(cleanData);

      // Registrar interação de follow-up se a data mudou
      if (followUpChanged) {
        const dateLabel = formData.follow_up_date
          ? format(new Date(formData.follow_up_date), "dd/MM/yyyy", { locale: ptBR })
          : 'removida';
        await supabase.from('lead_interactions').insert({
          lead_id: lead.id,
          account_id: lead.account_id,
          is_follow_up: true,
          message: `Follow-up agendado para ${dateLabel}`,
          direction: 'outbound',
          canal: 'sistema',
        });
      }

      onOpenChange(false);
    } catch (error) {
      console.error('Erro ao salvar lead:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{lead ? 'Editar Lead' : 'Novo Lead'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="nome">Nome *</Label>
              <Input
                id="nome"
                value={formData.nome}
                onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email || ''}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="telefone">Telefone *</Label>
              <Input
                id="telefone"
                value={formData.telefone}
                onChange={(e) => setFormData({ ...formData, telefone: e.target.value })}
                required
                placeholder="(11) 99999-9999"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="interesse">Interesse</Label>
                <Link 
                  to="/settings/interests" 
                  className="text-xs text-primary hover:underline flex items-center gap-1"
                >
                  <Settings className="h-3 w-3" />
                  Gerenciar
                </Link>
              </div>
              <Select
                value={formData.interesse || 'none'}
                onValueChange={(value) => setFormData({ ...formData, interesse: value === 'none' ? '' : value })}
              >
                <SelectTrigger id="interesse">
                  <SelectValue placeholder="Selecione o interesse" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {interestOptions.map((option) => (
                    <SelectItem key={option.id} value={option.name}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="nicho">Nicho</Label>
                <Link 
                  to="/settings/niches" 
                  className="text-xs text-primary hover:underline flex items-center gap-1"
                >
                  <Settings className="h-3 w-3" />
                  Gerenciar
                </Link>
              </div>
              <Select
                value={formData.nicho || 'none'}
                onValueChange={(value) => setFormData({ ...formData, nicho: value === 'none' ? '' : value })}
              >
                <SelectTrigger id="nicho">
                  <SelectValue placeholder="Selecione o nicho" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {nicheOptions.map((option) => (
                    <SelectItem key={option.id} value={option.name}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="valor">Valor (R$)</Label>
              <Input
                id="valor"
                type="number"
                step="0.01"
                value={formData.valor || ''}
                onChange={(e) => setFormData({ ...formData, valor: e.target.value ? parseFloat(e.target.value) : undefined })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cidade">Cidade</Label>
              <Input
                id="cidade"
                value={formData.cidade || ''}
                onChange={(e) => setFormData({ ...formData, cidade: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="uf">UF</Label>
              <Input
                id="uf"
                value={formData.uf || ''}
                onChange={(e) => setFormData({ ...formData, uf: e.target.value.toUpperCase() })}
                maxLength={2}
                placeholder="SP"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="instagram_url" className="flex items-center gap-1.5">
                <Instagram className="h-3.5 w-3.5" />
                Instagram
              </Label>
              <Input
                id="instagram_url"
                value={formData.instagram_url || ''}
                onChange={(e) => setFormData({ ...formData, instagram_url: e.target.value })}
                placeholder="@usuario ou URL"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="website_url" className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5" />
                Site
              </Label>
              <Input
                id="website_url"
                value={formData.website_url || ''}
                onChange={(e) => setFormData({ ...formData, website_url: e.target.value })}
                placeholder="https://..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="etapa">Etapa do Funil *</Label>
              <Select
                value={formData.stage_id}
                onValueChange={(value) => {
                  const selectedStage = stages.find(s => s.id === value);
                  const clearFollowUp = selectedStage?.name === 'Ganho' || selectedStage?.name === 'Perdido';
                  setFormData({ 
                    ...formData, 
                    stage_id: value,
                    ...(clearFollowUp ? { follow_up_date: null } : {})
                  });
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {stages.map((stage) => (
                    <SelectItem key={stage.id} value={stage.id}>
                      {stage.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="assigned_to">Responsável</Label>
            <Select
              value={formData.assigned_to || 'none'}
              onValueChange={(value) => setFormData({ ...formData, assigned_to: value === 'none' ? null : value })}
            >
              <SelectTrigger id="assigned_to">
                <SelectValue placeholder="Selecione o responsável" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum</SelectItem>
                {users.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.full_name || user.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="follow_up_date">Retornar em (data e horário)</Label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    id="follow_up_date"
                    variant="outline"
                    className={cn(
                      "flex-1 justify-start text-left font-normal",
                      !formData.follow_up_date && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {formData.follow_up_date ? (
                      format(new Date(formData.follow_up_date), "PPP", { locale: ptBR })
                    ) : (
                      <span>Selecione uma data</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={formData.follow_up_date ? new Date(formData.follow_up_date) : undefined}
                    onSelect={(date) => {
                      if (!date) return;
                      const current = formData.follow_up_date ? new Date(formData.follow_up_date) : null;
                      date.setHours(current ? current.getHours() : 9, current ? current.getMinutes() : 0, 0, 0);
                      setFormData({ ...formData, follow_up_date: date.toISOString() });
                    }}
                    initialFocus
                    className="pointer-events-auto"
                  />
                </PopoverContent>
              </Popover>
              <Input
                type="time"
                className="w-28 shrink-0"
                value={formData.follow_up_date ? format(new Date(formData.follow_up_date), "HH:mm") : "09:00"}
                disabled={!formData.follow_up_date}
                onChange={(e) => {
                  if (!e.target.value) return;
                  const [hours, minutes] = e.target.value.split(":").map(Number);
                  const base = formData.follow_up_date ? new Date(formData.follow_up_date) : new Date();
                  base.setHours(hours, minutes, 0, 0);
                  setFormData({ ...formData, follow_up_date: base.toISOString() });
                }}
              />
              {formData.follow_up_date && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  title="Limpar"
                  onClick={() => setFormData({ ...formData, follow_up_date: null })}
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              O card no Kanban vai avisar quando chegar esse horário.
            </p>
          </div>
          </div>
          
          {/* Campo de Origem do Lead */}
          <div className="space-y-2">
            <Label htmlFor="lead_source">Origem do Lead</Label>
            <Select
              value={formData.lead_source || 'Não informado'}
              onValueChange={(value) => setFormData({ ...formData, lead_source: value })}
              disabled={!canEditLeadSource}
            >
              <SelectTrigger id="lead_source">
                <SelectValue placeholder="Selecione a origem" />
              </SelectTrigger>
              <SelectContent>
                {LEAD_SOURCES.map((source) => (
                  <SelectItem key={source} value={source}>
                    {source}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!canEditLeadSource && formData.lead_source && formData.lead_source !== 'Não informado' && (
              <p className="text-xs text-muted-foreground">
                Apenas administradores podem editar a origem
              </p>
            )}
          </div>

          {/* Seção de UTMs - colapsável e apenas visualização */}
          {lead?.id && (lead.utm_source || lead.utm_medium || lead.utm_campaign || lead.utm_content || lead.utm_term) && (
            <Collapsible open={utmOpen} onOpenChange={setUtmOpen}>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" className="w-full justify-between p-2 h-auto">
                  <span className="text-sm font-medium">Dados de Rastreamento (UTM)</span>
                  <ChevronDown className={cn("h-4 w-4 transition-transform", utmOpen && "rotate-180")} />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-2 pt-2">
                <div className="grid grid-cols-2 gap-2 text-sm bg-muted/50 rounded-lg p-3">
                  {lead.utm_source && (
                    <div>
                      <span className="text-muted-foreground">utm_source:</span>{' '}
                      <span className="font-medium">{lead.utm_source}</span>
                    </div>
                  )}
                  {lead.utm_medium && (
                    <div>
                      <span className="text-muted-foreground">utm_medium:</span>{' '}
                      <span className="font-medium">{lead.utm_medium}</span>
                    </div>
                  )}
                  {lead.utm_campaign && (
                    <div className="col-span-2">
                      <span className="text-muted-foreground">utm_campaign:</span>{' '}
                      <span className="font-medium">{lead.utm_campaign}</span>
                    </div>
                  )}
                  {lead.utm_content && (
                    <div>
                      <span className="text-muted-foreground">utm_content:</span>{' '}
                      <span className="font-medium">{lead.utm_content}</span>
                    </div>
                  )}
                  {lead.utm_term && (
                    <div>
                      <span className="text-muted-foreground">utm_term:</span>{' '}
                      <span className="font-medium">{lead.utm_term}</span>
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}

          <div className="space-y-2">
            <Label>Observações</Label>
            
            {/* Legacy observation */}
            {lead?.observacoes && (
              <div className="rounded-md border p-3 bg-muted/30 text-sm">
                <p className="text-xs text-muted-foreground mb-1">Observação anterior (legado)</p>
                <p className="whitespace-pre-wrap">{lead.observacoes}</p>
              </div>
            )}

            {/* Observation history */}
            {lead?.id && (
              <>
                {obsLoading ? (
                  <p className="text-sm text-muted-foreground text-center py-2">Carregando...</p>
                ) : observations.length > 0 ? (
                  <div className="space-y-2">
                    {observations.map((obs) => (
                      <div key={obs.id} className="rounded-md border p-3 text-sm">
                        <p className="text-xs text-muted-foreground mb-1">
                          {format(new Date(obs.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })} — {obs.created_by_name || 'Usuário'}
                        </p>
                        <p className="whitespace-pre-wrap break-words">{obs.content}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            )}

            {/* New observation input */}
            <div className="flex gap-2">
              <Textarea
                value={newObservation}
                onChange={(e) => setNewObservation(e.target.value)}
                rows={2}
                placeholder="Adicionar nova observação..."
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                disabled={!newObservation.trim() || !lead?.id || savingObs}
                onClick={async () => {
                  if (!lead?.id) return;
                  const accountId = lead.account_id || currentAccountId;
                  if (!accountId) {
                    toast.error('Conta do lead não identificada');
                    return;
                  }
                  try {
                    await addObservation(newObservation.trim(), accountId);
                    setNewObservation('');
                    toast.success('Observação adicionada!');
                  } catch (error: any) {
                    console.error('Erro ao adicionar observação:', error);
                    toast.error(`Erro ao adicionar observação: ${error?.message || 'erro desconhecido'}`);
                  }
                }}
                className="self-end"
              >
                {savingObs ? 'Salvando...' : 'Adicionar'}
              </Button>

            </div>
          </div>

          {/* Seção de Anexos - apenas para leads existentes */}
          {lead?.id && (
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Paperclip className="h-4 w-4" />
                Documentos Anexados
              </Label>
              <LeadAttachments leadId={lead.id} />
            </div>
          )}
          <div className="flex gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className="bg-cta hover:bg-cta-hover text-cta-foreground"
            >
              {loading ? 'Salvando...' : 'Salvar'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

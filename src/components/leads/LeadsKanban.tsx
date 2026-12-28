import { useState, useEffect } from 'react';
import { Lead, PipelineStage } from '@/types/lead';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { LeadFormDialog } from './LeadFormDialog';
import { Plus, Settings, Tag, GitBranch } from 'lucide-react';
import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { usePipelines } from '@/hooks/usePipelines';
import { useUsers } from '@/hooks/useUsers';
import { useNavigate } from 'react-router-dom';
import { DraggableLeadCard } from './DraggableLeadCard';
import { DroppableColumn } from './DroppableColumn';
import { StickyHorizontalScroller } from '@/components/ui/sticky-horizontal-scroller';
import { supabase } from '@/integrations/supabase/client';
import { useLeadObservations } from '@/hooks/useLeadObservations';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ScrollArea } from '@/components/ui/scroll-area';

interface LeadsKanbanProps {
  leads: Lead[];
  onUpdateLead: (lead: Lead) => Promise<void>;
  onCreateLead: (lead: Partial<Lead>) => Promise<void>;
  onMarkAsRead?: (leadId: string) => Promise<void>;
  followUpCounts?: Record<string, number>;
}

export function LeadsKanban({ leads, onUpdateLead, onCreateLead, onMarkAsRead, followUpCounts = {} }: LeadsKanbanProps) {
  const navigate = useNavigate();
  const { activePipelines, selectedPipelineId, selectPipeline, createPipeline, loading: pipelinesLoading } = usePipelines();
  const [newPipelineOpen, setNewPipelineOpen] = useState(false);
  const [newPipelineName, setNewPipelineName] = useState('');
  const [newPipelineDesc, setNewPipelineDesc] = useState('');
  const [newPipelineColor, setNewPipelineColor] = useState('#2563eb');
  const [creatingPipeline, setCreatingPipeline] = useState(false);

  const handleCreatePipeline = async () => {
    if (!newPipelineName.trim()) return;
    setCreatingPipeline(true);
    try {
      const created: any = await createPipeline({
        name: newPipelineName,
        description: newPipelineDesc || null,
        color: newPipelineColor,
      });
      if (created?.id) selectPipeline(created.id);
      setNewPipelineOpen(false);
      setNewPipelineName('');
      setNewPipelineDesc('');
      setNewPipelineColor('#2563eb');
    } catch (error) {
      console.error('Erro ao criar funil:', error);
    } finally {
      setCreatingPipeline(false);
    }
  };
  const { stages, loading: stagesLoading } = usePipelineStages(selectedPipelineId);
  const { users } = useUsers();
  const { currentAccountId } = useCurrentAccount();
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [notesDialogOpen, setNotesDialogOpen] = useState(false);
  const [notesLead, setNotesLead] = useState<Lead | null>(null);
  const [newNote, setNewNote] = useState('');
  const { observations, loading: obsLoading, saving: savingNote, addObservation, refetch: refetchObservations } = useLeadObservations(notesLead?.id || null);

  // Transferência entre funis
  const [transferLead, setTransferLead] = useState<Lead | null>(null);
  const [transferPipelineId, setTransferPipelineId] = useState<string>('');
  const [transferStageId, setTransferStageId] = useState<string>('');
  const [transferStages, setTransferStages] = useState<PipelineStage[]>([]);
  const [transferring, setTransferring] = useState(false);

  // Resetar o campo de nova observação ao trocar de lead ou fechar o diálogo,
  // para que o texto digitado em um card não apareça em outro.
  useEffect(() => {
    setNewNote('');
    if (notesDialogOpen && notesLead?.id) refetchObservations();
  }, [notesLead?.id, notesDialogOpen, refetchObservations]);


  // Carregar etapas do funil de destino
  useEffect(() => {
    if (!transferPipelineId) {
      setTransferStages([]);
      setTransferStageId('');
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('pipeline_stages')
        .select('*')
        .eq('pipeline_id', transferPipelineId)
        .order('order_index', { ascending: true });
      if (cancelled) return;
      if (error) {
        toast.error('Erro ao carregar etapas do funil de destino');
        return;
      }
      const list = (data || []) as PipelineStage[];
      setTransferStages(list);
      setTransferStageId(list[0]?.id || '');
    })();
    return () => {
      cancelled = true;
    };
  }, [transferPipelineId]);

  const openTransferDialog = (lead: Lead) => {
    setTransferLead(lead);
    const firstOther = activePipelines.find((p) => p.id !== lead.pipeline_id);
    setTransferPipelineId(firstOther?.id || '');
  };

  const confirmTransfer = async () => {
    if (!transferLead || !transferPipelineId || !transferStageId) return;
    setTransferring(true);
    try {
      await onUpdateLead({
        ...transferLead,
        pipeline_id: transferPipelineId,
        stage_id: transferStageId,
      } as Lead);
      toast.success('Lead transferido de funil');
      setTransferLead(null);
    } catch (error) {
      toast.error('Erro ao transferir lead');
    } finally {
      setTransferring(false);
    }
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Marcar lead como lido (usa callback otimístico do parent)
  const markAsRead = async (lead: Lead) => {
    if (lead.has_unread_message && onMarkAsRead) {
      await onMarkAsRead(lead.id);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    
    if (!over) {
      setActiveId(null);
      return;
    }

    const leadId = active.id as string;
    const newStageId = over.id as string;
    
    const lead = leads.find(l => l.id === leadId);
    if (lead && lead.stage_id !== newStageId) {
      try {
        const targetStage = stages.find(s => s.id === newStageId);
        const isClosedStage =
          targetStage?.stage_type === 'ganho' ||
          targetStage?.stage_type === 'perdido' ||
          targetStage?.name === 'Ganho' ||
          targetStage?.name === 'Perdido';
        await onUpdateLead({ 
          ...lead, 
          stage_id: newStageId,
          closed_at: isClosedStage ? new Date().toISOString() : null,
          ...(isClosedStage ? { follow_up_date: null } : {})
        });
        toast.success('Lead movido com sucesso!');
      } catch (error) {
        toast.error('Erro ao mover lead');
      }
    }
    
    setActiveId(null);
  };

  const openNotesDialog = (lead: Lead) => {
    setNotesLead(lead);
    setNewNote('');
    setNotesDialogOpen(true);
  };

  const saveNotes = async () => {
    if (!notesLead || !newNote.trim()) return;
    const accountId = notesLead.account_id || currentAccountId;
    if (!accountId) {
      toast.error('Conta do lead não identificada');
      return;
    }

    try {
      await addObservation(newNote.trim(), accountId);
      setNewNote('');
      toast.success('Observação adicionada!');
    } catch (error: any) {
      console.error('Erro ao salvar observação:', error);
      toast.error(`Erro ao salvar observação: ${error?.message || 'erro desconhecido'}`);
    }
  };


  const activeLead = activeId ? leads.find(l => l.id === activeId) : null;

  // Leads do funil selecionado
  const pipelineLeads = selectedPipelineId
    ? leads.filter(lead => lead.pipeline_id === selectedPipelineId)
    : leads;

  if (stagesLoading || pipelinesLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Abas de funis */}
      <div className="flex items-center gap-2 px-4 pt-4 overflow-x-auto shrink-0">
        <GitBranch className="h-4 w-4 text-muted-foreground shrink-0" />
        {activePipelines.map((pipeline) => (
          <Button
            key={pipeline.id}
            variant={pipeline.id === selectedPipelineId ? 'default' : 'outline'}
            size="sm"
            className="shrink-0"
            onClick={() => selectPipeline(pipeline.id)}
          >
            {pipeline.name}{pipeline.is_default ? ' ★' : ''}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 gap-1"
          onClick={() => setNewPipelineOpen(true)}
        >
          <Plus className="h-4 w-4" />
          {activePipelines.length === 0 ? 'Criar primeiro funil' : 'Novo funil'}
        </Button>
      </div>

      {/* Barra de ações */}
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3 pb-2 shrink-0">
        <Button
          variant="outline"
          onClick={() => navigate('/settings/pipeline')}
          className="gap-2"
        >
          <Settings className="h-4 w-4" />
          Gerenciar Funis
        </Button>
        <Button
          variant="outline"
          onClick={() => navigate('/settings/interests')}
          className="gap-2"
        >
          <Tag className="h-4 w-4" />
          Configurar Interesses
        </Button>
        <Button
          onClick={() => {
            setSelectedLead(null);
            setDialogOpen(true);
          }}
          className="bg-cta hover:bg-cta-hover text-cta-foreground gap-2"
        >
          <Plus className="h-4 w-4" />
          Novo Lead
        </Button>
      </div>

      {/* Dialog: novo funil */}
      <Dialog open={newPipelineOpen} onOpenChange={setNewPipelineOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Novo funil de vendas</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="pipeline-name">Nome *</Label>
              <Input
                id="pipeline-name"
                value={newPipelineName}
                onChange={(e) => setNewPipelineName(e.target.value)}
                placeholder="Ex: Funil de Vendas"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pipeline-desc">Descrição</Label>
              <Textarea
                id="pipeline-desc"
                value={newPipelineDesc}
                onChange={(e) => setNewPipelineDesc(e.target.value)}
                placeholder="Opcional"
                className="min-h-[70px]"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pipeline-color">Cor</Label>
              <Input
                id="pipeline-color"
                type="color"
                value={newPipelineColor}
                onChange={(e) => setNewPipelineColor(e.target.value)}
                className="h-10 w-20 p-1"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewPipelineOpen(false)} disabled={creatingPipeline}>
              Cancelar
            </Button>
            <Button onClick={handleCreatePipeline} disabled={creatingPipeline || !newPipelineName.trim()}>
              {creatingPipeline ? 'Criando...' : 'Criar funil'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* Container do Kanban com scroll horizontal */}
      <DndContext
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <StickyHorizontalScroller
          className="flex-1 flex flex-col min-h-0"
          contentClassName="flex-1 overflow-y-hidden px-4 pb-4"
        >

          {stages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground gap-2">
              <p className="text-sm">Nenhuma etapa configurada neste funil.</p>
              <Button variant="outline" size="sm" onClick={() => navigate('/settings/pipeline')}>
                Gerenciar Funis
              </Button>
            </div>
          ) : (
          <div className="flex gap-4 h-full min-w-max">
            {stages.map((stage) => {
              const stageLeads = pipelineLeads.filter(lead => lead.stage_id === stage.id);
              
              return (
                <DroppableColumn key={stage.id} stage={stage} count={stageLeads.length}>
                  {stageLeads
                    .sort((a, b) => {
                      // Leads com mensagem não lida primeiro
                      if (a.has_unread_message && !b.has_unread_message) return -1;
                      if (!a.has_unread_message && b.has_unread_message) return 1;
                      return 0;
                    })
                    .map((lead) => (
                    <DraggableLeadCard
                      key={lead.id}
                      lead={lead}
                      users={users}
                      followUpCount={followUpCounts[lead.id] || 0}
                      onEdit={(lead) => {
                        markAsRead(lead);
                        setSelectedLead(lead);
                        setDialogOpen(true);
                      }}
                      onOpenNotes={(lead) => {
                        markAsRead(lead);
                        openNotesDialog(lead);
                      }}
                      onTransfer={activePipelines.length > 1 ? openTransferDialog : undefined}
                      onMarkAsRead={onMarkAsRead}
                    />
                  ))}
                </DroppableColumn>
              );
            })}
          </div>
          )}
        </StickyHorizontalScroller>


        <DragOverlay>
          {activeLead && (
            <Card className="cursor-move shadow-lg rotate-3">
              <CardContent className="p-3">
                <h4 className="font-semibold text-sm">{activeLead.nome}</h4>
              </CardContent>
            </Card>
          )}
        </DragOverlay>
      </DndContext>

      <LeadFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        lead={selectedLead}
        onSave={async (data) => {
          if (selectedLead) {
            await onUpdateLead({ ...selectedLead, ...data } as Lead);
          } else {
            await onCreateLead(data);
          }
        }}
      />

      <Dialog open={notesDialogOpen} onOpenChange={setNotesDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Observações - {notesLead?.nome}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {/* Observação legada */}
            {notesLead?.observacoes && (
              <div className="rounded-md border p-3 bg-muted/30 text-sm">
                <p className="text-xs text-muted-foreground mb-1">Observação anterior (legado)</p>
                <p className="whitespace-pre-wrap">{notesLead.observacoes}</p>
              </div>
            )}

            {/* Histórico de observações */}
            <ScrollArea className="max-h-[300px]">
              {obsLoading ? (
                <p className="text-sm text-muted-foreground text-center py-4">Carregando...</p>
              ) : observations.length === 0 && !notesLead?.observacoes ? (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhuma observação registrada</p>
              ) : (
                <div className="space-y-2">
                  {observations.map((obs) => (
                    <div key={obs.id} className="rounded-md border p-3 text-sm">
                      <p className="text-xs text-muted-foreground mb-1">
                        {format(new Date(obs.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })} — {obs.created_by_name || 'Usuário'}
                      </p>
                      <p className="whitespace-pre-wrap">{obs.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>

            {/* Nova observação */}
            <div className="space-y-2">
              <Textarea
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                rows={3}
                placeholder="Adicione uma nova observação..."
              />
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => setNotesDialogOpen(false)}
                >
                  Fechar
                </Button>
                <Button
                  onClick={saveNotes}
                  disabled={!newNote.trim() || savingNote}
                  className="bg-cta hover:bg-cta-hover text-cta-foreground"
                >
                  {savingNote ? 'Salvando...' : 'Adicionar'}
                </Button>

              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Transferir lead para outro funil */}
      <Dialog open={!!transferLead} onOpenChange={(open) => !open && setTransferLead(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Transferir para outro funil</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Lead: <span className="font-medium text-foreground">{transferLead?.nome}</span>
            </p>
            <div className="space-y-2">
              <Label>Funil de destino</Label>
              <Select value={transferPipelineId} onValueChange={setTransferPipelineId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o funil" />
                </SelectTrigger>
                <SelectContent>
                  {activePipelines
                    .filter((p) => p.id !== transferLead?.pipeline_id)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Etapa de destino</Label>
              <Select value={transferStageId} onValueChange={setTransferStageId} disabled={!transferStages.length}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a etapa" />
                </SelectTrigger>
                <SelectContent>
                  {transferStages.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferLead(null)}>Cancelar</Button>
            <Button
              onClick={confirmTransfer}
              disabled={!transferPipelineId || !transferStageId || transferring}
              className="bg-cta hover:bg-cta-hover text-cta-foreground"
            >
              {transferring ? 'Transferindo...' : 'Transferir'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

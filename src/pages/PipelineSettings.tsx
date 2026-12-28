import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { usePipelines } from '@/hooks/usePipelines';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { ArrowLeft, Plus, Pencil, Trash2, GripVertical, LogOut, Star, GitBranch } from 'lucide-react';
import { PipelineStage, Pipeline, StageType } from '@/types/lead';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface SortableStageCardProps {
  stage: PipelineStage;
  onEdit: () => void;
  onDelete: () => void;
}

function SortableStageCard({ stage, onEdit, onDelete }: SortableStageCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: stage.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 1 : 0,
  };

  return (
    <Card ref={setNodeRef} style={style} className={isDragging ? 'shadow-lg' : ''}>
      <CardContent className="flex items-center gap-4 p-4">
        <div 
          {...attributes} 
          {...listeners} 
          className="cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            {stage.color && (
              <div
                className="w-4 h-4 rounded-full"
                style={{ backgroundColor: stage.color }}
              />
            )}
            <span className="font-medium">{stage.name}</span>
            {stage.stage_type && stage.stage_type !== 'normal' && (
              <Badge variant="secondary">{stage.stage_type === 'ganho' ? 'Ganho' : 'Perdido'}</Badge>
            )}
          </div>
          <span className="text-sm text-muted-foreground">
            Ordem: {stage.order_index}
          </span>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={onEdit}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function PipelineSettings() {
  const navigate = useNavigate();
  const { signOut, user } = useAuth();
  const {
    activePipelines,
    selectedPipelineId,
    selectedPipeline,
    selectPipeline,
    createPipeline,
    updatePipeline,
    setDefaultPipeline,
    deletePipeline,
    loading: pipelinesLoading,
  } = usePipelines();
  const { stages, loading, createStage, updateStage, deleteStage, reorderStages } = usePipelineStages(selectedPipelineId);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<PipelineStage | null>(null);
  const [formData, setFormData] = useState<{ name: string; color: string; stage_type: StageType }>({
    name: '',
    color: '',
    stage_type: 'normal',
  });

  // Diálogo de funil
  const [pipelineDialogOpen, setPipelineDialogOpen] = useState(false);
  const [editingPipeline, setEditingPipeline] = useState<Pipeline | null>(null);
  const [pipelineForm, setPipelineForm] = useState({ name: '', description: '', color: '#2563eb' });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleOpenDialog = (stage?: PipelineStage) => {
    if (stage) {
      setEditingStage(stage);
      setFormData({
        name: stage.name,
        color: stage.color || '',
        stage_type: (stage.stage_type as StageType) || 'normal',
      });
    } else {
      setEditingStage(null);
      setFormData({
        name: '',
        color: '',
        stage_type: 'normal',
      });
    }
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name) return;

    try {
      if (editingStage) {
        await updateStage(editingStage.id, formData);
      } else {
        await createStage({ ...formData, pipeline_id: selectedPipelineId });
      }
      setDialogOpen(false);
    } catch (error) {
      console.error('Erro ao salvar etapa:', error);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Tem certeza que deseja deletar esta etapa?')) {
      await deleteStage(id);
    }
  };

  const openPipelineDialog = (pipeline?: Pipeline) => {
    if (pipeline) {
      setEditingPipeline(pipeline);
      setPipelineForm({
        name: pipeline.name,
        description: pipeline.description || '',
        color: pipeline.color || '#2563eb',
      });
    } else {
      setEditingPipeline(null);
      setPipelineForm({ name: '', description: '', color: '#2563eb' });
    }
    setPipelineDialogOpen(true);
  };

  const handleSavePipeline = async () => {
    if (!pipelineForm.name.trim()) return;
    try {
      if (editingPipeline) {
        await updatePipeline(editingPipeline.id, {
          name: pipelineForm.name.trim(),
          description: pipelineForm.description || null,
          color: pipelineForm.color,
        });
      } else {
        await createPipeline(pipelineForm);
      }
      setPipelineDialogOpen(false);
    } catch (error) {
      console.error('Erro ao salvar funil:', error);
    }
  };

  const handleDeletePipeline = async () => {
    if (!selectedPipeline) return;
    if (selectedPipeline.is_default) {
      toast.error('Não é possível excluir o funil padrão');
      return;
    }
    if (confirm(`Excluir o funil "${selectedPipeline.name}" e todas as suas etapas?`)) {
      await deletePipeline(selectedPipeline.id);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = stages.findIndex((s) => s.id === active.id);
      const newIndex = stages.findIndex((s) => s.id === over.id);

      const reordered = arrayMove(stages, oldIndex, newIndex);
      await reorderStages(reordered);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border shadow-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => navigate('/')}>
                <ArrowLeft className="h-5 w-5" />
              </Button>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center">
                  <span className="text-primary-foreground font-bold text-xl">M</span>
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-foreground">Configuração do Funil</h1>
                  <p className="text-sm text-muted-foreground">{user?.email}</p>
                </div>
              </div>
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={signOut}
              className="rounded-full"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>
      <main className="container mx-auto px-4 py-8">
        {/* Gestão de funis */}
        <Card className="mb-6">
          <CardContent className="p-4 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-muted-foreground" />
              <Select value={selectedPipelineId || ''} onValueChange={selectPipeline}>
                <SelectTrigger className="w-[240px]">
                  <SelectValue placeholder="Selecione um funil" />
                </SelectTrigger>
                <SelectContent>
                  {activePipelines.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}{p.is_default ? ' (padrão)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={() => openPipelineDialog()} className="gap-2">
              <Plus className="h-4 w-4" /> Novo Funil
            </Button>
            <Button
              variant="outline"
              onClick={() => selectedPipeline && openPipelineDialog(selectedPipeline)}
              disabled={!selectedPipeline}
              className="gap-2"
            >
              <Pencil className="h-4 w-4" /> Editar Funil
            </Button>
            <Button
              variant="outline"
              onClick={() => selectedPipeline && setDefaultPipeline(selectedPipeline.id)}
              disabled={!selectedPipeline || selectedPipeline.is_default}
              className="gap-2"
            >
              <Star className="h-4 w-4" /> Definir como padrão
            </Button>
            <Button
              variant="outline"
              onClick={handleDeletePipeline}
              disabled={!selectedPipeline || selectedPipeline.is_default}
              className="gap-2 text-destructive"
            >
              <Trash2 className="h-4 w-4" /> Excluir Funil
            </Button>
          </CardContent>
        </Card>

        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">
              Etapas de {selectedPipeline?.name || 'funil'}
            </h2>
            <p className="text-sm text-muted-foreground">Arraste para reordenar as etapas</p>
          </div>
          <Button onClick={() => handleOpenDialog()} disabled={!selectedPipelineId}>
            <Plus className="mr-2 h-4 w-4" />
            Nova Etapa
          </Button>
        </div>

        {loading || pipelinesLoading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={stages.map(s => s.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="grid gap-4">
                {stages.map((stage) => (
                  <SortableStageCard
                    key={stage.id}
                    stage={stage}
                    onEdit={() => handleOpenDialog(stage)}
                    onDelete={() => handleDelete(stage.id)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingStage ? 'Editar Etapa' : 'Nova Etapa'}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nome *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="color">Cor (opcional)</Label>
                <Input
                  id="color"
                  type="color"
                  value={formData.color || '#3b82f6'}
                  onChange={(e) =>
                    setFormData({ ...formData, color: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Tipo da etapa</Label>
                <Select
                  value={formData.stage_type}
                  onValueChange={(value) => setFormData({ ...formData, stage_type: value as StageType })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="ganho">Ganho (fecha o lead)</SelectItem>
                    <SelectItem value="perdido">Perdido (encerra o lead)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={handleSave}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Diálogo de funil */}
        <Dialog open={pipelineDialogOpen} onOpenChange={setPipelineDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editingPipeline ? 'Editar Funil' : 'Novo Funil'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="pipeline-name">Nome *</Label>
                <Input
                  id="pipeline-name"
                  value={pipelineForm.name}
                  onChange={(e) => setPipelineForm({ ...pipelineForm, name: e.target.value })}
                  placeholder="Ex.: Funil de Recuperação"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pipeline-description">Descrição</Label>
                <Textarea
                  id="pipeline-description"
                  value={pipelineForm.description}
                  onChange={(e) => setPipelineForm({ ...pipelineForm, description: e.target.value })}
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pipeline-color">Cor</Label>
                <Input
                  id="pipeline-color"
                  type="color"
                  value={pipelineForm.color}
                  onChange={(e) => setPipelineForm({ ...pipelineForm, color: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPipelineDialogOpen(false)}>Cancelar</Button>
              <Button onClick={handleSavePipeline} disabled={!pipelineForm.name.trim()}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}

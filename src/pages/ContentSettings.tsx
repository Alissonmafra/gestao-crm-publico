import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Plus, Pencil, ArrowLeft, Loader2 } from 'lucide-react';
import { useContentChannels, ContentOption } from '@/hooks/useContentChannels';
import { useContentFormats } from '@/hooks/useContentFormats';
import { useContentTypes } from '@/hooks/useContentTypes';
import { useContentRetina } from '@/hooks/useContentRetina';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';

interface OptionListProps {
  title: string;
  description: string;
  options: ContentOption[];
  loading: boolean;
  canEdit: boolean;
  onAdd: (option: { name: string; order_index?: number }) => Promise<ContentOption | null>;
  onUpdate: (id: string, updates: Partial<ContentOption>) => Promise<boolean>;
  onToggle: (id: string) => Promise<boolean>;
}

function OptionList({
  title,
  description,
  options,
  loading,
  canEdit,
  onAdd,
  onUpdate,
  onToggle,
}: OptionListProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<ContentOption | null>(null);
  const [formName, setFormName] = useState('');
  const [formOrder, setFormOrder] = useState(0);
  const [saving, setSaving] = useState(false);

  const handleOpenAdd = () => {
    setEditingOption(null);
    setFormName('');
    setFormOrder(options.length);
    setDialogOpen(true);
  };

  const handleOpenEdit = (option: ContentOption) => {
    setEditingOption(option);
    setFormName(option.name);
    setFormOrder(option.order_index);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) return;

    setSaving(true);
    if (editingOption) {
      await onUpdate(editingOption.id, {
        name: formName.trim(),
        order_index: formOrder,
      });
    } else {
      await onAdd({ name: formName.trim(), order_index: formOrder });
    }
    setSaving(false);
    setDialogOpen(false);
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {canEdit && (
            <Button onClick={handleOpenAdd} size="sm">
              <Plus className="h-4 w-4 mr-2" />
              Adicionar
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {options.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-4">
              Nenhuma opção configurada
            </p>
          ) : (
            <div className="space-y-2">
              {options.map((option) => (
                <div
                  key={option.id}
                  className="flex items-center justify-between p-3 rounded-lg border bg-card"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground w-6">
                      #{option.order_index}
                    </span>
                    <span className={option.is_active ? '' : 'text-muted-foreground line-through'}>
                      {option.name}
                    </span>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2">
                        <Label htmlFor={`active-${option.id}`} className="text-xs text-muted-foreground">
                          Ativo
                        </Label>
                        <Switch
                          id={`active-${option.id}`}
                          checked={option.is_active}
                          onCheckedChange={() => onToggle(option.id)}
                        />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenEdit(option)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>
              {editingOption ? `Editar ${title.slice(0, -1)}` : `Adicionar ${title.slice(0, -1)}`}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="option-name">Nome</Label>
              <Input
                id="option-name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Digite o nome..."
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="option-order">Ordem</Label>
              <Input
                id="option-order"
                type="number"
                value={formOrder}
                onChange={(e) => setFormOrder(parseInt(e.target.value) || 0)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={!formName.trim() || saving}>
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function ContentSettings() {
  const navigate = useNavigate();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { permissions, loading: permissionsLoading } = useStaffPermissions();

  const channels = useContentChannels();
  const formats = useContentFormats();
  const types = useContentTypes();
  const retina = useContentRetina();

  const canEdit = isAdmin || permissions.isAgencyStaff;
  const isLoading = adminLoading || permissionsLoading;

  if (isLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Configurações de Conteúdo</h1>
            <p className="text-muted-foreground">
              Gerencie as opções de canais, formatos, tipos e categorias RETINA
            </p>
          </div>
        </div>

        <Tabs defaultValue="channels" className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="channels">Canais</TabsTrigger>
            <TabsTrigger value="formats">Formatos</TabsTrigger>
            <TabsTrigger value="types">Tipos</TabsTrigger>
            <TabsTrigger value="retina">RETINA</TabsTrigger>
          </TabsList>

          <TabsContent value="channels" className="mt-6">
            <OptionList
              title="Canais"
              description="Canais de publicação (Instagram, Facebook, etc.)"
              options={channels.allOptions}
              loading={channels.loading}
              canEdit={canEdit}
              onAdd={channels.createOption}
              onUpdate={channels.updateOption}
              onToggle={channels.toggleActive}
            />
          </TabsContent>

          <TabsContent value="formats" className="mt-6">
            <OptionList
              title="Formatos"
              description="Formatos de publicação (Reels, Story, Carrossel, etc.)"
              options={formats.allOptions}
              loading={formats.loading}
              canEdit={canEdit}
              onAdd={formats.createOption}
              onUpdate={formats.updateOption}
              onToggle={formats.toggleActive}
            />
          </TabsContent>

          <TabsContent value="types" className="mt-6">
            <OptionList
              title="Tipos de Conteúdo"
              description="Tipos de conteúdo (Vídeo, Imagem, Texto, etc.)"
              options={types.allOptions}
              loading={types.loading}
              canEdit={canEdit}
              onAdd={types.createOption}
              onUpdate={types.updateOption}
              onToggle={types.toggleActive}
            />
          </TabsContent>

          <TabsContent value="retina" className="mt-6">
            <OptionList
              title="Categorias RETINA"
              description="Categorias do método RETINA (Relacionamento, Engajamento, etc.)"
              options={retina.allOptions}
              loading={retina.loading}
              canEdit={canEdit}
              onAdd={retina.createOption}
              onUpdate={retina.updateOption}
              onToggle={retina.toggleActive}
            />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}

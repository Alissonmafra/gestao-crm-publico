import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useReferenceLibrary, ReferenceItem, ReferenceKind } from '@/hooks/useReferenceLibrary';
import { useCanEditStrategy } from '@/hooks/useCanEditStrategy';
import { ArrowLeft, Plus, Pencil, Trash2, BookOpen, ExternalLink, GraduationCap, Lightbulb } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

export default function BibliotecaPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get('view') === 'estudos' ? 'estudos' : 'referencias';
  const kind: ReferenceKind = view === 'estudos' ? 'estudo' : 'referencia';

  const { items, loading, createItem, updateItem, deleteItem } = useReferenceLibrary(kind);
  const { canEdit, isReadOnly, loading: permLoading } = useCanEditStrategy();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ReferenceItem | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    url: '',
    image_url: '',
    tags: '',
  });

  const handleTabChange = (value: string) => {
    setSearchParams({ view: value });
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormData({ title: '', description: '', url: '', image_url: '', tags: '' });
    setDialogOpen(true);
  };

  const handleOpenEdit = (item: ReferenceItem) => {
    setEditingItem(item);
    setFormData({
      title: item.title,
      description: item.description || '',
      url: item.url || '',
      image_url: item.image_url || '',
      tags: item.tags?.join(', ') || '',
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.title.trim()) return;

    const data = {
      title: formData.title,
      description: formData.description || undefined,
      url: formData.url || undefined,
      image_url: formData.image_url || undefined,
      tags: formData.tags ? formData.tags.split(',').map(t => t.trim()).filter(Boolean) : undefined,
    };

    if (editingItem) {
      await updateItem(editingItem.id, data);
    } else {
      await createItem(data);
    }
    setDialogOpen(false);
  };

  const handleDelete = async (id: string) => {
    await deleteItem(id);
  };

  if (loading || permLoading) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-6 max-w-6xl">
          <Skeleton className="h-8 w-64 mb-6" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <Skeleton key={i} className="h-48 w-full" />
            ))}
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6 max-w-6xl">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" onClick={() => navigate('/social-calendar')}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
                <BookOpen className="h-8 w-8" />
                Biblioteca
              </h1>
              <p className="text-muted-foreground mt-1">
                {isReadOnly ? 'Visualização da biblioteca' : 'Gerencie estudos e referências'}
              </p>
            </div>
          </div>

          {canEdit && (
            <Button onClick={handleOpenCreate} className="gap-2">
              <Plus className="h-4 w-4" />
              {kind === 'estudo' ? 'Novo Estudo' : 'Nova Referência'}
            </Button>
          )}
        </div>

        {/* Tabs */}
        <Tabs value={view} onValueChange={handleTabChange} className="mb-6">
          <TabsList>
            <TabsTrigger value="estudos" className="gap-2">
              <GraduationCap className="h-4 w-4" />
              Estudos
            </TabsTrigger>
            <TabsTrigger value="referencias" className="gap-2">
              <Lightbulb className="h-4 w-4" />
              Referências
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Cards */}
        {items.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            {kind === 'estudo' ? (
              <GraduationCap className="h-12 w-12 mx-auto mb-4 opacity-50" />
            ) : (
              <Lightbulb className="h-12 w-12 mx-auto mb-4 opacity-50" />
            )}
            <p>Nenhum {kind === 'estudo' ? 'estudo' : 'referência'} cadastrado ainda.</p>
            {canEdit && (
              <p className="text-sm mt-2">
                Clique em "{kind === 'estudo' ? 'Novo Estudo' : 'Nova Referência'}" para começar.
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map(item => (
              <Card key={item.id} className="relative group overflow-hidden">
                {canEdit && (
                  <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                    <Button variant="secondary" size="icon" onClick={() => handleOpenEdit(item)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="secondary" size="icon" className="text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir item?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Esta ação não pode ser desfeita.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(item.id)}>
                            Excluir
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                )}
                {item.image_url && item.image_url.startsWith('http') && (
                  <div className="h-32 overflow-hidden">
                    <img 
                      src={item.image_url} 
                      alt={item.title}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.currentTarget.parentElement as HTMLElement).style.display = 'none';
                      }}
                    />
                  </div>
                )}
                <CardHeader className={item.image_url ? 'pt-3' : ''}>
                  <CardTitle className="text-lg line-clamp-2">{item.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {item.description && (
                    <p className="text-sm text-muted-foreground line-clamp-3">
                      {item.description}
                    </p>
                  )}
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {item.tags.slice(0, 3).map(tag => (
                        <Badge key={tag} variant="secondary" className="text-xs">
                          {tag}
                        </Badge>
                      ))}
                      {item.tags.length > 3 && (
                        <Badge variant="outline" className="text-xs">
                          +{item.tags.length - 3}
                        </Badge>
                      )}
                    </div>
                  )}
                  {item.url && item.url.startsWith('http') && (
                    <a 
                      href={item.url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Abrir link
                    </a>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Dialog de Edição */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {editingItem 
                  ? `Editar ${kind === 'estudo' ? 'Estudo' : 'Referência'}`
                  : `${kind === 'estudo' ? 'Novo Estudo' : 'Nova Referência'}`
                }
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="title">Título</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Título do item"
                />
              </div>
              <div>
                <Label htmlFor="description">Descrição</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Breve descrição..."
                />
              </div>
              <div>
                <Label htmlFor="url">URL</Label>
                <Input
                  id="url"
                  value={formData.url}
                  onChange={(e) => setFormData(prev => ({ ...prev, url: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
              <div>
                <Label htmlFor="image_url">URL da Imagem</Label>
                <Input
                  id="image_url"
                  value={formData.image_url}
                  onChange={(e) => setFormData(prev => ({ ...prev, image_url: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
              <div>
                <Label htmlFor="tags">Tags (separadas por vírgula)</Label>
                <Input
                  id="tags"
                  value={formData.tags}
                  onChange={(e) => setFormData(prev => ({ ...prev, tags: e.target.value }))}
                  placeholder="marketing, estratégia, branding"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={handleSave} disabled={!formData.title.trim()}>
                Salvar
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {isReadOnly && (
          <div className="mt-6 p-4 bg-muted rounded-lg text-center text-sm text-muted-foreground">
            Você está visualizando este documento em modo somente leitura.
          </div>
        )}
      </div>
    </MainLayout>
  );
}

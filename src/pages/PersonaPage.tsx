import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useStrategyDocuments, StrategyDocument } from '@/hooks/useStrategyDocuments';
import { useCanEditStrategy } from '@/hooks/useCanEditStrategy';
import { ArrowLeft, Plus, Pencil, Trash2, UserCircle, Briefcase, Target, Heart } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

interface PersonaContent {
  foto?: string;
  cargo?: string;
  idade?: string;
  formacao?: string;
  objetivos?: string;
  desafios?: string;
  motivacoes?: string;
  frustrações?: string;
  canais_preferidos?: string;
  citacao?: string;
}

export default function PersonaPage() {
  const navigate = useNavigate();
  const { documents, loading, createDocument, updateDocument, deleteDocument } = useStrategyDocuments('persona');
  const { canEdit, isReadOnly, loading: permLoading } = useCanEditStrategy();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<StrategyDocument | null>(null);
  const [formData, setFormData] = useState({ title: '', content: {} as PersonaContent });

  const handleOpenCreate = () => {
    setEditingDoc(null);
    setFormData({ title: '', content: {} });
    setDialogOpen(true);
  };

  const handleOpenEdit = (doc: StrategyDocument) => {
    setEditingDoc(doc);
    setFormData({ title: doc.title, content: doc.content as PersonaContent });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.title.trim()) return;

    if (editingDoc) {
      await updateDocument(editingDoc.id, { title: formData.title, content: formData.content });
    } else {
      await createDocument(formData.title, formData.content);
    }
    setDialogOpen(false);
  };

  const handleDelete = async (id: string) => {
    await deleteDocument(id);
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  if (loading || permLoading) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-6 max-w-6xl">
          <Skeleton className="h-8 w-64 mb-6" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-80 w-full" />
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
                <UserCircle className="h-8 w-8" />
                Personas
              </h1>
              <p className="text-muted-foreground mt-1">
                {isReadOnly ? 'Visualização das personas' : 'Defina as personas do seu público-alvo'}
              </p>
            </div>
          </div>

          {canEdit && (
            <Button onClick={handleOpenCreate} className="gap-2">
              <Plus className="h-4 w-4" />
              Nova Persona
            </Button>
          )}
        </div>

        {/* Cards de Persona */}
        {documents.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <UserCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>Nenhuma persona cadastrada ainda.</p>
            {canEdit && <p className="text-sm mt-2">Clique em "Nova Persona" para começar.</p>}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {documents.map(doc => {
              const content = doc.content as PersonaContent;
              return (
                <Card key={doc.id} className="relative group">
                  {canEdit && (
                    <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                      <Button variant="ghost" size="icon" onClick={() => handleOpenEdit(doc)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Excluir Persona?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Esta ação não pode ser desfeita.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(doc.id)}>
                              Excluir
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  )}
                  <CardHeader className="text-center pb-2">
                    <Avatar className="h-20 w-20 mx-auto mb-3">
                      <AvatarImage src={content.foto} />
                      <AvatarFallback className="text-lg bg-primary/10">
                        {getInitials(doc.title)}
                      </AvatarFallback>
                    </Avatar>
                    <CardTitle className="text-xl">{doc.title}</CardTitle>
                    {content.cargo && (
                      <p className="text-sm text-muted-foreground flex items-center justify-center gap-1">
                        <Briefcase className="h-3 w-3" />
                        {content.cargo}
                      </p>
                    )}
                    {content.idade && (
                      <p className="text-xs text-muted-foreground">{content.idade} anos</p>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    {content.citacao && (
                      <blockquote className="italic text-muted-foreground border-l-2 border-primary pl-3">
                        "{content.citacao}"
                      </blockquote>
                    )}
                    {content.objetivos && (
                      <div className="flex items-start gap-2">
                        <Target className="h-4 w-4 mt-0.5 text-green-500" />
                        <div>
                          <span className="font-medium">Objetivos:</span>
                          <p className="text-muted-foreground">{content.objetivos}</p>
                        </div>
                      </div>
                    )}
                    {content.desafios && (
                      <div className="flex items-start gap-2">
                        <Heart className="h-4 w-4 mt-0.5 text-red-500" />
                        <div>
                          <span className="font-medium">Desafios:</span>
                          <p className="text-muted-foreground">{content.desafios}</p>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Dialog de Edição */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingDoc ? 'Editar Persona' : 'Nova Persona'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="title">Nome da Persona</Label>
                  <Input
                    id="title"
                    value={formData.title}
                    onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="Ex: Maria, a Gerente de Marketing"
                  />
                </div>
                <div>
                  <Label htmlFor="foto">URL da Foto</Label>
                  <Input
                    id="foto"
                    value={formData.content.foto || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, foto: e.target.value }
                    }))}
                    placeholder="https://..."
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="cargo">Cargo</Label>
                  <Input
                    id="cargo"
                    value={formData.content.cargo || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, cargo: e.target.value }
                    }))}
                    placeholder="Ex: Gerente de Marketing"
                  />
                </div>
                <div>
                  <Label htmlFor="idade">Idade</Label>
                  <Input
                    id="idade"
                    value={formData.content.idade || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, idade: e.target.value }
                    }))}
                    placeholder="Ex: 35"
                  />
                </div>
                <div>
                  <Label htmlFor="formacao">Formação</Label>
                  <Input
                    id="formacao"
                    value={formData.content.formacao || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, formacao: e.target.value }
                    }))}
                    placeholder="Ex: MBA em Marketing"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="citacao">Citação</Label>
                <Input
                  id="citacao"
                  value={formData.content.citacao || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, citacao: e.target.value }
                  }))}
                  placeholder="Uma frase que representa esta persona"
                />
              </div>
              <div>
                <Label htmlFor="objetivos">Objetivos</Label>
                <Textarea
                  id="objetivos"
                  value={formData.content.objetivos || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, objetivos: e.target.value }
                  }))}
                  placeholder="Quais são os objetivos desta persona?"
                />
              </div>
              <div>
                <Label htmlFor="desafios">Desafios</Label>
                <Textarea
                  id="desafios"
                  value={formData.content.desafios || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, desafios: e.target.value }
                  }))}
                  placeholder="Quais são os desafios e dores?"
                />
              </div>
              <div>
                <Label htmlFor="motivacoes">Motivações</Label>
                <Textarea
                  id="motivacoes"
                  value={formData.content.motivacoes || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, motivacoes: e.target.value }
                  }))}
                  placeholder="O que motiva esta persona?"
                />
              </div>
              <div>
                <Label htmlFor="canais_preferidos">Canais Preferidos</Label>
                <Input
                  id="canais_preferidos"
                  value={formData.content.canais_preferidos || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, canais_preferidos: e.target.value }
                  }))}
                  placeholder="Ex: LinkedIn, Instagram, Email"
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

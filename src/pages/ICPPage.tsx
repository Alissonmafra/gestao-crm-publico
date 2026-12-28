import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useStrategyDocuments, StrategyDocument } from '@/hooks/useStrategyDocuments';
import { useCanEditStrategy } from '@/hooks/useCanEditStrategy';
import { ArrowLeft, Plus, Pencil, Trash2, Target, Building, Users, TrendingUp } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';

interface ICPContent {
  segmento?: string;
  porte?: string;
  faturamento?: string;
  localizacao?: string;
  desafios?: string;
  decisores?: string;
  ciclo_compra?: string;
}

export default function ICPPage() {
  const navigate = useNavigate();
  const { documents, loading, createDocument, updateDocument, deleteDocument } = useStrategyDocuments('icp');
  const { canEdit, isReadOnly, loading: permLoading } = useCanEditStrategy();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<StrategyDocument | null>(null);
  const [formData, setFormData] = useState({ title: '', content: {} as ICPContent });

  const handleOpenCreate = () => {
    setEditingDoc(null);
    setFormData({ title: '', content: {} });
    setDialogOpen(true);
  };

  const handleOpenEdit = (doc: StrategyDocument) => {
    setEditingDoc(doc);
    setFormData({ title: doc.title, content: doc.content as ICPContent });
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

  if (loading || permLoading) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-6 max-w-6xl">
          <Skeleton className="h-8 w-64 mb-6" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-64 w-full" />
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
                <Target className="h-8 w-8" />
                ICP - Perfil de Cliente Ideal
              </h1>
              <p className="text-muted-foreground mt-1">
                {isReadOnly ? 'Visualização dos ICPs' : 'Defina seus perfis de cliente ideal'}
              </p>
            </div>
          </div>

          {canEdit && (
            <Button onClick={handleOpenCreate} className="gap-2">
              <Plus className="h-4 w-4" />
              Novo ICP
            </Button>
          )}
        </div>

        {/* Cards de ICP */}
        {documents.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <Target className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>Nenhum ICP cadastrado ainda.</p>
            {canEdit && <p className="text-sm mt-2">Clique em "Novo ICP" para começar.</p>}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {documents.map(doc => {
              const content = doc.content as ICPContent;
              return (
                <Card key={doc.id} className="relative group">
                  {canEdit && (
                    <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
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
                            <AlertDialogTitle>Excluir ICP?</AlertDialogTitle>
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
                  <CardHeader>
                    <CardTitle className="text-lg">{doc.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    {content.segmento && (
                      <div className="flex items-start gap-2">
                        <Building className="h-4 w-4 mt-0.5 text-muted-foreground" />
                        <div>
                          <span className="font-medium">Segmento:</span> {content.segmento}
                        </div>
                      </div>
                    )}
                    {content.porte && (
                      <div className="flex items-start gap-2">
                        <Users className="h-4 w-4 mt-0.5 text-muted-foreground" />
                        <div>
                          <span className="font-medium">Porte:</span> {content.porte}
                        </div>
                      </div>
                    )}
                    {content.faturamento && (
                      <div className="flex items-start gap-2">
                        <TrendingUp className="h-4 w-4 mt-0.5 text-muted-foreground" />
                        <div>
                          <span className="font-medium">Faturamento:</span> {content.faturamento}
                        </div>
                      </div>
                    )}
                    {content.desafios && (
                      <div className="pt-2 border-t">
                        <span className="font-medium">Desafios:</span>
                        <p className="text-muted-foreground mt-1">{content.desafios}</p>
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
              <DialogTitle>{editingDoc ? 'Editar ICP' : 'Novo ICP'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="title">Nome do ICP</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Ex: Empresas de Tecnologia B2B"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="segmento">Segmento</Label>
                  <Input
                    id="segmento"
                    value={formData.content.segmento || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, segmento: e.target.value }
                    }))}
                    placeholder="Ex: Tecnologia, SaaS"
                  />
                </div>
                <div>
                  <Label htmlFor="porte">Porte</Label>
                  <Input
                    id="porte"
                    value={formData.content.porte || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, porte: e.target.value }
                    }))}
                    placeholder="Ex: 50-200 funcionários"
                  />
                </div>
                <div>
                  <Label htmlFor="faturamento">Faturamento</Label>
                  <Input
                    id="faturamento"
                    value={formData.content.faturamento || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, faturamento: e.target.value }
                    }))}
                    placeholder="Ex: R$ 5M - R$ 50M/ano"
                  />
                </div>
                <div>
                  <Label htmlFor="localizacao">Localização</Label>
                  <Input
                    id="localizacao"
                    value={formData.content.localizacao || ''}
                    onChange={(e) => setFormData(prev => ({ 
                      ...prev, 
                      content: { ...prev.content, localizacao: e.target.value }
                    }))}
                    placeholder="Ex: Brasil, São Paulo"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="decisores">Decisores</Label>
                <Textarea
                  id="decisores"
                  value={formData.content.decisores || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, decisores: e.target.value }
                  }))}
                  placeholder="Quem são os decisores? Ex: CEO, CMO, Head de Marketing"
                />
              </div>
              <div>
                <Label htmlFor="desafios">Desafios e Dores</Label>
                <Textarea
                  id="desafios"
                  value={formData.content.desafios || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, desafios: e.target.value }
                  }))}
                  placeholder="Quais são os principais desafios deste ICP?"
                />
              </div>
              <div>
                <Label htmlFor="ciclo_compra">Ciclo de Compra</Label>
                <Textarea
                  id="ciclo_compra"
                  value={formData.content.ciclo_compra || ''}
                  onChange={(e) => setFormData(prev => ({ 
                    ...prev, 
                    content: { ...prev.content, ciclo_compra: e.target.value }
                  }))}
                  placeholder="Como é o processo de decisão de compra?"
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

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useStrategyDocuments } from '@/hooks/useStrategyDocuments';
import { useCanEditStrategy } from '@/hooks/useCanEditStrategy';
import { ArrowLeft, Save, FileText, Palette, Type, Plus, X } from 'lucide-react';

const DEFAULT_SECTIONS = [
  { key: 'objetivo', title: 'Objetivo do Trabalho', placeholder: 'Descreva o objetivo principal do trabalho...' },
  { key: 'mercado', title: 'Mercado de Atuação', placeholder: 'Descreva o mercado de atuação...' },
  { key: 'proposta_valor', title: 'Proposta de Valor', placeholder: 'Qual a proposta de valor única...' },
  { key: 'diferenciais', title: 'Diferenciais Competitivos', placeholder: 'Liste os diferenciais...' },
  { key: 'tom_voz', title: 'Tom de Voz', placeholder: 'Descreva o tom de voz da comunicação...' },
  { key: 'pilares_conteudo', title: 'Pilares de Conteúdo', placeholder: 'Quais são os pilares de conteúdo...' },
];

interface ColorItem {
  name: string;
  hex: string;
}

interface TypographyData {
  fonte_principal: string;
  fonte_secundaria: string;
  fonte_destaque: string;
  observacoes: string;
}

export default function EscopoTrabalho() {
  const navigate = useNavigate();
  const { documents, loading, createDocument, updateDocument } = useStrategyDocuments('escopo');
  const { canEdit, isReadOnly, loading: permLoading } = useCanEditStrategy();
  const [content, setContent] = useState<Record<string, string>>({});
  const [paletaCores, setPaletaCores] = useState<ColorItem[]>([]);
  const [tipografia, setTipografia] = useState<TypographyData>({
    fonte_principal: '',
    fonte_secundaria: '',
    fonte_destaque: '',
    observacoes: ''
  });
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#3b82f6');
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // Carregar conteúdo existente
  useEffect(() => {
    if (documents.length > 0) {
      const doc = documents[0];
      const docContent = doc.content as Record<string, any> || {};
      
      // Carregar campos de texto
      const textContent: Record<string, string> = {};
      DEFAULT_SECTIONS.forEach(section => {
        if (docContent[section.key]) {
          textContent[section.key] = docContent[section.key];
        }
      });
      setContent(textContent);
      
      // Carregar paleta de cores
      if (Array.isArray(docContent.paleta_cores)) {
        setPaletaCores(docContent.paleta_cores);
      }
      
      // Carregar tipografia
      if (docContent.tipografia) {
        setTipografia({
          fonte_principal: docContent.tipografia.fonte_principal || '',
          fonte_secundaria: docContent.tipografia.fonte_secundaria || '',
          fonte_destaque: docContent.tipografia.fonte_destaque || '',
          observacoes: docContent.tipografia.observacoes || ''
        });
      }
    }
  }, [documents]);

  const handleChange = (key: string, value: string) => {
    setContent(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleTypographyChange = (key: keyof TypographyData, value: string) => {
    setTipografia(prev => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleAddColor = () => {
    if (!newColorName.trim()) return;
    setPaletaCores(prev => [...prev, { name: newColorName.trim(), hex: newColorHex }]);
    setNewColorName('');
    setNewColorHex('#3b82f6');
    setHasChanges(true);
  };

  const handleRemoveColor = (index: number) => {
    setPaletaCores(prev => prev.filter((_, i) => i !== index));
    setHasChanges(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const fullContent = {
        ...content,
        paleta_cores: paletaCores,
        tipografia
      };
      
      if (documents.length > 0) {
        await updateDocument(documents[0].id, { content: fullContent });
      } else {
        await createDocument('Escopo do Trabalho', fullContent);
      }
      setHasChanges(false);
    } finally {
      setSaving(false);
    }
  };

  if (loading || permLoading) {
    return (
      <MainLayout>
        <div className="container mx-auto px-4 py-6 max-w-4xl">
          <Skeleton className="h-8 w-64 mb-6" />
          <div className="space-y-6">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6 max-w-4xl">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" onClick={() => navigate('/social-calendar')}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
                <FileText className="h-8 w-8" />
                Escopo do Trabalho
              </h1>
              <p className="text-muted-foreground mt-1">
                {isReadOnly ? 'Visualização do escopo de trabalho' : 'Defina o escopo estratégico do projeto'}
              </p>
            </div>
          </div>

          {canEdit && (
            <Button 
              onClick={handleSave} 
              disabled={saving || !hasChanges}
              className="gap-2"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Salvando...' : 'Salvar'}
            </Button>
          )}
        </div>

        {/* Seções */}
        <div className="space-y-6">
          {/* Paleta de Cores */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Palette className="h-5 w-5" />
                Paleta de Cores
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-4 mb-4">
                {paletaCores.map((cor, index) => (
                  <div key={index} className="flex flex-col items-center gap-2 group relative">
                    <div 
                      className="w-16 h-16 rounded-lg border shadow-sm"
                      style={{ backgroundColor: cor.hex }}
                    />
                    <span className="text-sm font-medium text-center max-w-[80px] truncate">{cor.name}</span>
                    <span className="text-xs text-muted-foreground uppercase">{cor.hex}</span>
                    {canEdit && (
                      <button
                        onClick={() => handleRemoveColor(index)}
                        className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              
              {canEdit && (
                <div className="flex flex-wrap items-end gap-3 pt-4 border-t">
                  <div className="flex-1 min-w-[150px]">
                    <Label htmlFor="colorName">Nome da Cor</Label>
                    <Input
                      id="colorName"
                      placeholder="Ex: Primária"
                      value={newColorName}
                      onChange={(e) => setNewColorName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="colorPicker">Cor</Label>
                    <div className="flex items-center gap-2">
                      <input
                        id="colorPicker"
                        type="color"
                        value={newColorHex}
                        onChange={(e) => setNewColorHex(e.target.value)}
                        className="w-10 h-10 rounded cursor-pointer border"
                      />
                      <Input
                        value={newColorHex}
                        onChange={(e) => setNewColorHex(e.target.value)}
                        className="w-24 uppercase"
                        maxLength={7}
                      />
                    </div>
                  </div>
                  <Button onClick={handleAddColor} disabled={!newColorName.trim()} size="sm" className="gap-1">
                    <Plus className="h-4 w-4" />
                    Adicionar
                  </Button>
                </div>
              )}
              
              {paletaCores.length === 0 && isReadOnly && (
                <p className="text-muted-foreground text-sm">Nenhuma cor definida.</p>
              )}
            </CardContent>
          </Card>

          {/* Tipografia */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Type className="h-5 w-5" />
                Tipografia
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="fontePrincipal">Fonte Principal (Títulos)</Label>
                  <Input
                    id="fontePrincipal"
                    placeholder="Ex: Montserrat"
                    value={tipografia.fonte_principal}
                    onChange={(e) => handleTypographyChange('fonte_principal', e.target.value)}
                    readOnly={isReadOnly}
                    disabled={isReadOnly}
                  />
                </div>
                <div>
                  <Label htmlFor="fonteSecundaria">Fonte Secundária (Corpo)</Label>
                  <Input
                    id="fonteSecundaria"
                    placeholder="Ex: Open Sans"
                    value={tipografia.fonte_secundaria}
                    onChange={(e) => handleTypographyChange('fonte_secundaria', e.target.value)}
                    readOnly={isReadOnly}
                    disabled={isReadOnly}
                  />
                </div>
                <div>
                  <Label htmlFor="fonteDestaque">Fonte de Destaque</Label>
                  <Input
                    id="fonteDestaque"
                    placeholder="Ex: Playfair Display"
                    value={tipografia.fonte_destaque}
                    onChange={(e) => handleTypographyChange('fonte_destaque', e.target.value)}
                    readOnly={isReadOnly}
                    disabled={isReadOnly}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="tipografiaObs">Observações sobre Uso</Label>
                <Textarea
                  id="tipografiaObs"
                  placeholder="Notas sobre aplicação das fontes..."
                  value={tipografia.observacoes}
                  onChange={(e) => handleTypographyChange('observacoes', e.target.value)}
                  readOnly={isReadOnly}
                  disabled={isReadOnly}
                  className="min-h-[80px]"
                />
              </div>
            </CardContent>
          </Card>

          {/* Seções de texto existentes */}
          {DEFAULT_SECTIONS.map(section => (
            <Card key={section.key}>
              <CardHeader>
                <CardTitle className="text-lg">{section.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  placeholder={section.placeholder}
                  value={content[section.key] || ''}
                  onChange={(e) => handleChange(section.key, e.target.value)}
                  readOnly={isReadOnly}
                  disabled={isReadOnly}
                  className="min-h-[120px] resize-y"
                />
              </CardContent>
            </Card>
          ))}
        </div>

        {isReadOnly && (
          <div className="mt-6 p-4 bg-muted rounded-lg text-center text-sm text-muted-foreground">
            Você está visualizando este documento em modo somente leitura.
          </div>
        )}
      </div>
    </MainLayout>
  );
}

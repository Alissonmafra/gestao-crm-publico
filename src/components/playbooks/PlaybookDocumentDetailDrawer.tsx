import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ExternalLink, Copy, Calendar, FolderOpen, Tag } from 'lucide-react';
import {
  PlaybookDocument,
  DOCUMENT_TYPE_LABELS,
  STATUS_LABELS,
} from '@/hooks/usePlaybookDocuments';
import { usePlaybookFolders } from '@/hooks/usePlaybookFolders';
import { TASK_AREA_LABELS } from '@/types/agency-task';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  document: PlaybookDocument | null;
}

export function PlaybookDocumentDetailDrawer({ open, onOpenChange, document }: Props) {
  const { data: folders = [] } = usePlaybookFolders();
  if (!document) return null;
  const folder = folders.find((f) => f.id === document.folder_id);

  function copyLink() {
    navigator.clipboard.writeText(document!.drive_url);
    toast.success('Link copiado');
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-left">{document.title}</SheetTitle>
        </SheetHeader>
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap gap-2">
            <Badge>{DOCUMENT_TYPE_LABELS[document.document_type]}</Badge>
            <Badge variant="outline">{STATUS_LABELS[document.status]}</Badge>
            {document.responsible_area && (
              <Badge variant="secondary">
                {TASK_AREA_LABELS[document.responsible_area as keyof typeof TASK_AREA_LABELS] ||
                  document.responsible_area}
              </Badge>
            )}
          </div>

          {document.description && (
            <div>
              <h4 className="text-sm font-semibold mb-1">Descrição</h4>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">{document.description}</p>
            </div>
          )}

          <div className="space-y-2 text-sm">
            {folder && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <FolderOpen className="h-4 w-4" />
                <span>Pasta: <span className="text-foreground">{folder.name}</span></span>
              </div>
            )}
            <div className="flex items-center gap-2 text-muted-foreground">
              <Calendar className="h-4 w-4" />
              <span>Atualizado em {new Date(document.updated_at).toLocaleString('pt-BR')}</span>
            </div>
            {document.tags && document.tags.length > 0 && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <Tag className="h-4 w-4 mt-0.5" />
                <div className="flex flex-wrap gap-1">
                  {document.tags.map((t) => (
                    <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <Button onClick={() => window.open(document.drive_url, '_blank', 'noopener,noreferrer')}>
              <ExternalLink className="h-4 w-4 mr-2" />
              Abrir documento no Google Drive
            </Button>
            <Button variant="outline" onClick={copyLink}>
              <Copy className="h-4 w-4 mr-2" />
              Copiar link
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

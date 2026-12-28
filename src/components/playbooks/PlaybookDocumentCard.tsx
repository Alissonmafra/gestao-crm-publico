import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  PlaybookDocument,
  DOCUMENT_TYPE_LABELS,
  STATUS_LABELS,
} from '@/hooks/usePlaybookDocuments';
import { ExternalLink, Copy, Pencil, Archive, ArchiveRestore, Trash2, FileText, BookOpen, ListChecks, GraduationCap, FileCode2, Bookmark } from 'lucide-react';
import { TASK_AREA_LABELS } from '@/types/agency-task';
import { toast } from 'sonner';

const TYPE_ICONS: Record<string, any> = {
  playbook: BookOpen,
  procedimento: FileText,
  checklist: ListChecks,
  treinamento: GraduationCap,
  modelo: FileCode2,
  referencia: Bookmark,
};

interface Props {
  document: PlaybookDocument;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onArchiveToggle: () => void;
  onClick: () => void;
}

export function PlaybookDocumentCard({
  document,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onArchiveToggle,
  onClick,
}: Props) {
  const Icon = TYPE_ICONS[document.document_type] || FileText;
  const archived = document.status === 'arquivado';

  function copyLink(e: React.MouseEvent) {
    e.stopPropagation();
    navigator.clipboard.writeText(document.drive_url);
    toast.success('Link copiado');
  }

  function openDrive(e: React.MouseEvent) {
    e.stopPropagation();
    window.open(document.drive_url, '_blank', 'noopener,noreferrer');
  }

  return (
    <Card
      className="p-4 hover:shadow-md transition-all cursor-pointer group"
      onClick={onClick}
    >
      <div className="flex items-start gap-3">
        <div className="rounded-md bg-primary/10 p-2 text-primary shrink-0">
          <Icon className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-sm truncate">{document.title}</h3>
            <Badge variant="outline" className="text-[10px] shrink-0">
              {DOCUMENT_TYPE_LABELS[document.document_type]}
            </Badge>
          </div>
          {document.description && (
            <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{document.description}</p>
          )}
          <div className="flex flex-wrap gap-1 mt-2">
            {document.responsible_area && (
              <Badge variant="secondary" className="text-[10px]">
                {TASK_AREA_LABELS[document.responsible_area as keyof typeof TASK_AREA_LABELS] || document.responsible_area}
              </Badge>
            )}
            {archived && (
              <Badge variant="destructive" className="text-[10px]">{STATUS_LABELS.arquivado}</Badge>
            )}
            {document.status === 'rascunho' && (
              <Badge className="text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30">
                {STATUS_LABELS.rascunho}
              </Badge>
            )}
            {(document.tags || []).slice(0, 3).map((t) => (
              <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>
            ))}
          </div>
          <div className="flex items-center gap-1 mt-3 flex-wrap">
            <Button size="sm" variant="default" onClick={openDrive} className="h-7 text-xs">
              <ExternalLink className="h-3 w-3 mr-1" /> Abrir
            </Button>
            <Button size="sm" variant="ghost" onClick={copyLink} className="h-7 text-xs">
              <Copy className="h-3 w-3" />
            </Button>
            {canEdit && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={(e) => { e.stopPropagation(); onEdit(); }}
                  className="h-7 text-xs"
                >
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={(e) => { e.stopPropagation(); onArchiveToggle(); }}
                  className="h-7 text-xs"
                  title={archived ? 'Restaurar' : 'Arquivar'}
                >
                  {archived ? <ArchiveRestore className="h-3 w-3" /> : <Archive className="h-3 w-3" />}
                </Button>
              </>
            )}
            {canDelete && (
              <Button
                size="sm"
                variant="ghost"
                onClick={(e) => { e.stopPropagation(); onDelete(); }}
                className="h-7 text-xs text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

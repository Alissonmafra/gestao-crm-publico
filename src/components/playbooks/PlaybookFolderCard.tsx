import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import * as Icons from 'lucide-react';
import { Pencil, Trash2, FileText } from 'lucide-react';
import { PlaybookFolder } from '@/hooks/usePlaybookFolders';

interface Props {
  folder: PlaybookFolder;
  canEdit: boolean;
  canDelete: boolean;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function PlaybookFolderCard({ folder, canEdit, canDelete, onClick, onEdit, onDelete }: Props) {
  const Icon = (Icons as any)[folder.icon || 'Folder'] || Icons.Folder;
  const color = folder.color || '#6366f1';

  return (
    <Card
      className="group relative p-5 hover:shadow-lg transition-all cursor-pointer overflow-hidden"
      onClick={onClick}
    >
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{ backgroundColor: color }}
      />
      <div className="flex items-start gap-4">
        <div
          className="rounded-xl p-3 shrink-0"
          style={{ backgroundColor: `${color}20`, color }}
        >
          <Icon className="h-6 w-6" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold truncate">{folder.name}</h3>
          {folder.description && (
            <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{folder.description}</p>
          )}
          <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <FileText className="h-3 w-3" />
              {folder.document_count ?? 0} {(folder.document_count ?? 0) === 1 ? 'documento' : 'documentos'}
            </span>
            {folder.last_document_update && (
              <span>
                Atualizado {new Date(folder.last_document_update).toLocaleDateString('pt-BR')}
              </span>
            )}
          </div>
        </div>
      </div>
      {(canEdit || canDelete) && (
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
          {canEdit && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7"
              onClick={(e) => { e.stopPropagation(); onEdit(); }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          {canDelete && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-destructive hover:text-destructive"
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

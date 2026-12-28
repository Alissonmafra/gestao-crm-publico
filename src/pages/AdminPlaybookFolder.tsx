import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import * as Icons from 'lucide-react';
import {
  usePlaybookDocuments,
  useDeleteDocument,
  useUpdateDocument,
  DOCUMENT_TYPE_LABELS,
  STATUS_LABELS,
  PlaybookDocument,
} from '@/hooks/usePlaybookDocuments';
import { usePlaybookFolders } from '@/hooks/usePlaybookFolders';
import { usePlaybookAccess } from '@/hooks/usePlaybookAccess';
import { PlaybookDocumentCard } from '@/components/playbooks/PlaybookDocumentCard';
import { PlaybookDocumentFormDialog } from '@/components/playbooks/PlaybookDocumentFormDialog';
import { PlaybookDocumentDetailDrawer } from '@/components/playbooks/PlaybookDocumentDetailDrawer';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function AdminPlaybookFolder() {
  const { folderId } = useParams<{ folderId: string }>();
  const navigate = useNavigate();
  const access = usePlaybookAccess();
  const { data: folders = [] } = usePlaybookFolders();
  const folder = useMemo(() => folders.find((f) => f.id === folderId), [folders, folderId]);
  const Icon = (Icons as any)[folder?.icon || 'Folder'] || Icons.Folder;
  const color = folder?.color || '#6366f1';

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const { data: docs = [], isLoading } = usePlaybookDocuments({
    folderId,
    search,
    type: typeFilter as any,
    status: statusFilter as any,
  });

  const [showDoc, setShowDoc] = useState(false);
  const [editDoc, setEditDoc] = useState<PlaybookDocument | null>(null);
  const [detailDoc, setDetailDoc] = useState<PlaybookDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlaybookDocument | null>(null);

  const delDoc = useDeleteDocument();
  const updDoc = useUpdateDocument();

  return (
    <AdminLayout>
      <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin/playbooks')}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
        </Button>

        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3">
            <div
              className="rounded-xl p-3"
              style={{ backgroundColor: `${color}20`, color }}
            >
              <Icon className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                {folder?.name || 'Pasta'}
              </h1>
              {folder?.description && (
                <p className="text-sm text-muted-foreground">{folder.description}</p>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                {docs.length} {docs.length === 1 ? 'documento' : 'documentos'}
              </p>
            </div>
          </div>
          {access.canCreate && (
            <Button onClick={() => { setEditDoc(null); setShowDoc(true); }}>
              <Plus className="h-4 w-4 mr-1" /> Novo documento
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Buscar nesta pasta..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[170px]"><SelectValue placeholder="Tipo" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os tipos</SelectItem>
              {Object.entries(DOCUMENT_TYPE_LABELS).map(([v, l]) => (
                <SelectItem key={v} value={v}>{l}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos status</SelectItem>
              {Object.entries(STATUS_LABELS).map(([v, l]) => (
                <SelectItem key={v} value={v}>{l}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : docs.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-12">
            Nenhum documento nesta pasta ainda.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {docs.map((d) => (
              <PlaybookDocumentCard
                key={d.id}
                document={d}
                canEdit={access.canEdit}
                canDelete={access.canDelete}
                onClick={() => setDetailDoc(d)}
                onEdit={() => { setEditDoc(d); setShowDoc(true); }}
                onDelete={() => setDeleteTarget(d)}
                onArchiveToggle={() =>
                  updDoc.mutate({ id: d.id, status: d.status === 'arquivado' ? 'ativo' : 'arquivado' })
                }
              />
            ))}
          </div>
        )}
      </div>

      <PlaybookDocumentFormDialog
        open={showDoc}
        onOpenChange={setShowDoc}
        document={editDoc}
        defaultFolderId={folderId}
      />
      <PlaybookDocumentDetailDrawer
        open={!!detailDoc}
        onOpenChange={(v) => !v && setDetailDoc(null)}
        document={detailDoc}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir documento?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleteTarget?.title}" será removido permanentemente. Considere arquivar em vez de excluir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) delDoc.mutate(deleteTarget.id);
                setDeleteTarget(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

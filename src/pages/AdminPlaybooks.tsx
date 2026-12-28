import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Search, FolderPlus, ShieldCheck, BookOpen } from 'lucide-react';
import { usePlaybookFolders, useDeleteFolder, PlaybookFolder } from '@/hooks/usePlaybookFolders';
import { usePlaybookDocuments, DOCUMENT_TYPE_LABELS, STATUS_LABELS, PlaybookDocument } from '@/hooks/usePlaybookDocuments';
import { usePlaybookAccess } from '@/hooks/usePlaybookAccess';
import { TASK_AREA_LABELS } from '@/types/agency-task';
import { PlaybookFolderCard } from '@/components/playbooks/PlaybookFolderCard';
import { PlaybookDocumentCard } from '@/components/playbooks/PlaybookDocumentCard';
import { PlaybookFolderFormDialog } from '@/components/playbooks/PlaybookFolderFormDialog';
import { PlaybookDocumentFormDialog } from '@/components/playbooks/PlaybookDocumentFormDialog';
import { PlaybookDocumentDetailDrawer } from '@/components/playbooks/PlaybookDocumentDetailDrawer';
import { PlaybookPermissionsDialog } from '@/components/playbooks/PlaybookPermissionsDialog';
import { useDeleteDocument, useUpdateDocument } from '@/hooks/usePlaybookDocuments';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function AdminPlaybooks() {
  const navigate = useNavigate();
  const access = usePlaybookAccess();
  const { data: folders = [], isLoading: foldersLoading } = usePlaybookFolders();
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const isSearching = search.trim().length > 0 || areaFilter !== 'all' || typeFilter !== 'all' || statusFilter !== 'all';

  const { data: docs = [] } = usePlaybookDocuments({
    search,
    area: areaFilter as any,
    type: typeFilter as any,
    status: statusFilter as any,
  });

  const [showFolder, setShowFolder] = useState(false);
  const [editFolder, setEditFolder] = useState<PlaybookFolder | null>(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState<PlaybookFolder | null>(null);
  const [showDoc, setShowDoc] = useState(false);
  const [editDoc, setEditDoc] = useState<PlaybookDocument | null>(null);
  const [detailDoc, setDetailDoc] = useState<PlaybookDocument | null>(null);
  const [deleteDocTarget, setDeleteDocTarget] = useState<PlaybookDocument | null>(null);
  const [showPerms, setShowPerms] = useState(false);

  const delFolder = useDeleteFolder();
  const delDoc = useDeleteDocument();
  const updDoc = useUpdateDocument();

  const filteredFolders = useMemo(() => {
    if (!search.trim()) return folders;
    const s = search.toLowerCase();
    return folders.filter((f) =>
      f.name.toLowerCase().includes(s) || (f.description || '').toLowerCase().includes(s),
    );
  }, [folders, search]);

  return (
    <AdminLayout>
      <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 text-primary p-3">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
                Playbooks e Procedimentos
              </h1>
              <p className="text-sm text-muted-foreground">
                Central de documentos internos da equipe
              </p>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            {access.isAdmin && (
              <Button variant="outline" size="sm" onClick={() => setShowPerms(true)}>
                <ShieldCheck className="h-4 w-4 mr-1" /> Permissões
              </Button>
            )}
            {access.canCreate && (
              <>
                <Button variant="outline" size="sm" onClick={() => { setEditFolder(null); setShowFolder(true); }}>
                  <FolderPlus className="h-4 w-4 mr-1" /> Nova pasta
                </Button>
                <Button size="sm" onClick={() => { setEditDoc(null); setShowDoc(true); }}>
                  <Plus className="h-4 w-4 mr-1" /> Novo documento
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Filtros */}
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Buscar por título, descrição ou tag..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={areaFilter} onValueChange={setAreaFilter}>
            <SelectTrigger className="w-[170px]"><SelectValue placeholder="Área" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as áreas</SelectItem>
              {Object.entries(TASK_AREA_LABELS).map(([v, l]) => (
                <SelectItem key={v} value={v}>{l}</SelectItem>
              ))}
            </SelectContent>
          </Select>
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

        {/* Conteúdo */}
        {isSearching ? (
          <section>
            <h2 className="text-sm font-semibold text-muted-foreground mb-3">
              {docs.length} {docs.length === 1 ? 'documento encontrado' : 'documentos encontrados'}
            </h2>
            {docs.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-12">
                Nenhum documento encontrado com os filtros aplicados.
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
                    onDelete={() => setDeleteDocTarget(d)}
                    onArchiveToggle={() =>
                      updDoc.mutate({ id: d.id, status: d.status === 'arquivado' ? 'ativo' : 'arquivado' })
                    }
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <section>
            {foldersLoading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : filteredFolders.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-12">
                Nenhuma pasta criada ainda.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredFolders.map((f) => (
                  <PlaybookFolderCard
                    key={f.id}
                    folder={f}
                    canEdit={access.canEdit}
                    canDelete={access.canDelete}
                    onClick={() => navigate(`/admin/playbooks/${f.id}`)}
                    onEdit={() => { setEditFolder(f); setShowFolder(true); }}
                    onDelete={() => setDeleteFolderTarget(f)}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <PlaybookFolderFormDialog open={showFolder} onOpenChange={setShowFolder} folder={editFolder} />
      <PlaybookDocumentFormDialog open={showDoc} onOpenChange={setShowDoc} document={editDoc} />
      <PlaybookDocumentDetailDrawer
        open={!!detailDoc}
        onOpenChange={(v) => !v && setDetailDoc(null)}
        document={detailDoc}
      />
      <PlaybookPermissionsDialog open={showPerms} onOpenChange={setShowPerms} />

      <AlertDialog open={!!deleteFolderTarget} onOpenChange={(v) => !v && setDeleteFolderTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir pasta?</AlertDialogTitle>
            <AlertDialogDescription>
              A pasta "{deleteFolderTarget?.name}" será excluída. Os documentos não serão deletados,
              ficarão sem pasta vinculada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteFolderTarget) delFolder.mutate(deleteFolderTarget.id);
                setDeleteFolderTarget(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteDocTarget} onOpenChange={(v) => !v && setDeleteDocTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir documento?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleteDocTarget?.title}" será removido permanentemente. Considere arquivar em vez de excluir.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteDocTarget) delDoc.mutate(deleteDocTarget.id);
                setDeleteDocTarget(null);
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

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  useCreateDocument,
  useUpdateDocument,
  PlaybookDocument,
  PlaybookDocumentType,
  PlaybookStatus,
  DOCUMENT_TYPE_LABELS,
  STATUS_LABELS,
} from '@/hooks/usePlaybookDocuments';
import { usePlaybookFolders } from '@/hooks/usePlaybookFolders';
import { TASK_AREA_LABELS, TaskArea } from '@/types/agency-task';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  document?: PlaybookDocument | null;
  defaultFolderId?: string | null;
}

export function PlaybookDocumentFormDialog({ open, onOpenChange, document, defaultFolderId }: Props) {
  const create = useCreateDocument();
  const update = useUpdateDocument();
  const { data: folders = [] } = usePlaybookFolders();

  const [form, setForm] = useState({
    folder_id: document?.folder_id || defaultFolderId || '',
    title: document?.title || '',
    description: document?.description || '',
    drive_url: document?.drive_url || '',
    document_type: (document?.document_type || 'playbook') as PlaybookDocumentType,
    responsible_area: (document?.responsible_area || '') as string,
    tags: (document?.tags || []).join(', '),
    status: (document?.status || 'ativo') as PlaybookStatus,
  });

  useEffect(() => {
    if (open) {
      setForm({
        folder_id: document?.folder_id || defaultFolderId || '',
        title: document?.title || '',
        description: document?.description || '',
        drive_url: document?.drive_url || '',
        document_type: (document?.document_type || 'playbook') as PlaybookDocumentType,
        responsible_area: (document?.responsible_area || '') as string,
        tags: (document?.tags || []).join(', '),
        status: (document?.status || 'ativo') as PlaybookStatus,
      });
    }
  }, [open, document, defaultFolderId]);

  const isEdit = !!document;

  async function handleSubmit() {
    if (!form.title.trim()) {
      toast.error('Informe o título');
      return;
    }
    if (!form.drive_url.trim().startsWith('https://')) {
      toast.error('O link deve começar com https://');
      return;
    }
    const payload: any = {
      folder_id: form.folder_id || null,
      title: form.title.trim(),
      description: form.description.trim() || null,
      drive_url: form.drive_url.trim(),
      document_type: form.document_type,
      responsible_area: form.responsible_area || null,
      tags: form.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      status: form.status,
    };
    if (isEdit) {
      await update.mutateAsync({ id: document!.id, ...payload });
    } else {
      await create.mutateAsync(payload);
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar documento' : 'Novo documento'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Título *</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <Label>Descrição</Label>
            <Textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <Label>Link do Google Drive *</Label>
            <Input
              placeholder="https://drive.google.com/..."
              value={form.drive_url}
              onChange={(e) => setForm({ ...form, drive_url: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Pasta</Label>
              <Select
                value={form.folder_id || 'none'}
                onValueChange={(v) => setForm({ ...form, folder_id: v === 'none' ? '' : v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem pasta</SelectItem>
                  {folders.map((f) => (
                    <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Tipo</Label>
              <Select
                value={form.document_type}
                onValueChange={(v) => setForm({ ...form, document_type: v as PlaybookDocumentType })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(DOCUMENT_TYPE_LABELS).map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Área responsável</Label>
              <Select
                value={form.responsible_area || 'none'}
                onValueChange={(v) => setForm({ ...form, responsible_area: v === 'none' ? '' : v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {Object.entries(TASK_AREA_LABELS).map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm({ ...form, status: v as PlaybookStatus })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_LABELS).map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Tags (separadas por vírgula)</Label>
            <Input
              value={form.tags}
              onChange={(e) => setForm({ ...form, tags: e.target.value })}
              placeholder="onboarding, treinamento, q4..."
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={create.isPending || update.isPending}>
            {isEdit ? 'Salvar' : 'Criar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

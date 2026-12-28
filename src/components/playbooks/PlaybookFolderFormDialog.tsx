import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useCreateFolder, useUpdateFolder, PlaybookFolder } from '@/hooks/usePlaybookFolders';
import * as Icons from 'lucide-react';
import { cn } from '@/lib/utils';

const ICON_OPTIONS = [
  'Folder', 'BookOpen', 'Megaphone', 'TrendingUp', 'Video', 'Palette',
  'Heart', 'Briefcase', 'Rocket', 'DollarSign', 'Settings', 'FileText',
  'Users', 'Target', 'Zap', 'Award',
];
const COLOR_OPTIONS = [
  '#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#84cc16',
  '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#a855f7',
];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  folder?: PlaybookFolder | null;
}

export function PlaybookFolderFormDialog({ open, onOpenChange, folder }: Props) {
  const create = useCreateFolder();
  const update = useUpdateFolder();
  const [form, setForm] = useState({
    name: folder?.name || '',
    description: folder?.description || '',
    icon: folder?.icon || 'Folder',
    color: folder?.color || '#6366f1',
  });

  const isEdit = !!folder;

  async function handleSubmit() {
    if (!form.name.trim()) return;
    if (isEdit) {
      await update.mutateAsync({ id: folder!.id, ...form });
    } else {
      await create.mutateAsync(form);
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar pasta' : 'Nova pasta'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>Nome *</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label>Descrição</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={2}
            />
          </div>
          <div>
            <Label>Ícone</Label>
            <div className="grid grid-cols-8 gap-2 mt-1">
              {ICON_OPTIONS.map((n) => {
                const Ico = (Icons as any)[n] || Icons.Folder;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setForm({ ...form, icon: n })}
                    className={cn(
                      'p-2 rounded-md border flex items-center justify-center transition-colors',
                      form.icon === n ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted',
                    )}
                  >
                    <Ico className="h-4 w-4" />
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <Label>Cor</Label>
            <div className="flex flex-wrap gap-2 mt-1">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm({ ...form, color: c })}
                  className={cn(
                    'h-7 w-7 rounded-full border-2 transition-transform',
                    form.color === c ? 'border-foreground scale-110' : 'border-transparent',
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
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

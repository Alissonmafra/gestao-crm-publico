import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';

import { Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { VideoEditWithAccount } from '@/hooks/useAllAccountsVideoEdits';

interface VideoEditFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log?: VideoEditWithAccount | null;
  accounts: { id: string; name: string }[];
  defaultAccountId?: string;
  defaultDate?: string; // YYYY-MM-DD
  onSaved: () => void;
}

export function VideoEditFormDialog({
  open,
  onOpenChange,
  log,
  accounts,
  defaultAccountId,
  defaultDate,
  onSaved,
}: VideoEditFormDialogProps) {
  const isEditing = !!log;

  const [accountId, setAccountId] = useState('');
  const [data, setData] = useState('');
  const [quantidade, setQuantidade] = useState(0);
  const [retrabalho, setRetrabalho] = useState(false);
  const [observacoes, setObservacoes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (log) {
      setAccountId(log.account_id);
      setData(log.data);
      setQuantidade(log.quantidade);
      setRetrabalho(!!log.retrabalho);
      setObservacoes(log.observacoes || '');
    } else {
      setAccountId(defaultAccountId && defaultAccountId !== 'all' ? defaultAccountId : '');
      setData(defaultDate || new Date().toISOString().slice(0, 10));
      setQuantidade(0);
      setRetrabalho(false);
      setObservacoes('');
    }
  }, [open, log, defaultAccountId, defaultDate]);


  const handleSave = async () => {
    if (!accountId) {
      toast.error('Selecione o cliente');
      return;
    }
    if (!data) {
      toast.error('Selecione a data');
      return;
    }
    if (!quantidade || quantidade <= 0) {
      toast.error('Informe a quantidade de edições');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        account_id: accountId,
        data,
        quantidade,
        retrabalho,
        observacoes: observacoes.trim() || null,
      };


      if (isEditing && log) {
        const { error } = await supabase.from('video_edit_logs').update(payload).eq('id', log.id);
        if (error) throw error;
        toast.success('Registro atualizado!');
      } else {
        const { data: userData } = await supabase.auth.getUser();
        const { error } = await supabase
          .from('video_edit_logs')
          .insert({ ...payload, created_by: userData.user?.id || null });
        if (error) throw error;
        toast.success('Registro criado!');
      }

      onSaved();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Erro ao salvar registro de edição:', error);
      toast.error(error?.message || 'Erro ao salvar registro');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!log) return;
    if (!confirm('Tem certeza que deseja excluir este registro?')) return;

    setDeleting(true);
    try {
      const { error } = await supabase.from('video_edit_logs').delete().eq('id', log.id);
      if (error) throw error;
      toast.success('Registro excluído');
      onSaved();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Erro ao excluir registro de edição:', error);
      toast.error(error?.message || 'Erro ao excluir registro');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar Registro de Edição' : 'Novo Registro de Edição'}</DialogTitle>
          <DialogDescription>Quantidade de vídeos editados no dia, por cliente.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="edit-account">Cliente *</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger id="edit-account">
                <SelectValue placeholder="Selecione o cliente" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id}>
                    {acc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-data">Data *</Label>
              <Input id="edit-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-quantidade">Qtd. editada *</Label>
              <Input
                id="edit-quantidade"
                type="number"
                min="0"
                value={quantidade}
                onChange={(e) => setQuantidade(parseInt(e.target.value, 10) || 0)}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="edit-retrabalho">É retrabalho (refação)</Label>
              <p className="text-xs text-muted-foreground">
                Marque quando estas edições foram refeitas.
              </p>
            </div>
            <Switch id="edit-retrabalho" checked={retrabalho} onCheckedChange={setRetrabalho} />
          </div>

          <div className="space-y-2">

            <Label htmlFor="edit-observacoes">Observações (opcional)</Label>
            <Textarea
              id="edit-observacoes"
              placeholder="Alguma observação sobre as edições do dia..."
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="flex justify-between sm:justify-between">
          {isEditing ? (
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={deleting || saving}>
              {deleting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
              Excluir
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={handleSave} disabled={saving || deleting}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Salvar
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

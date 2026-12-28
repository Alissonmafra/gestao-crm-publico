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
import { Plus, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { VideoShootItem } from '@/types/videoShoot';
import type { VideoShootWithAccount } from '@/hooks/useAllAccountsVideoShoots';

interface VideoShootFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schedule?: VideoShootWithAccount | null;
  accounts: { id: string; name: string }[];
  defaultAccountId?: string;
  defaultDate?: string; // YYYY-MM-DD
  onSaved: () => void;
}

const emptyItem = (): VideoShootItem => ({ tema: '', script: '', quantidade: 0 });

export function VideoShootFormDialog({
  open,
  onOpenChange,
  schedule,
  accounts,
  defaultAccountId,
  defaultDate,
  onSaved,
}: VideoShootFormDialogProps) {
  const isEditing = !!schedule;

  const [accountId, setAccountId] = useState('');
  const [data, setData] = useState('');
  const [horarioInicio, setHorarioInicio] = useState('');
  const [horarioFim, setHorarioFim] = useState('');
  const [items, setItems] = useState<VideoShootItem[]>([emptyItem()]);
  const [observacoes, setObservacoes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (schedule) {
      setAccountId(schedule.account_id);
      setData(schedule.data);
      setHorarioInicio(schedule.horario_inicio ? schedule.horario_inicio.slice(0, 5) : '');
      setHorarioFim(schedule.horario_fim ? schedule.horario_fim.slice(0, 5) : '');
      setItems(schedule.items.length > 0 ? schedule.items : [emptyItem()]);
      setObservacoes(schedule.observacoes || '');
    } else {
      setAccountId(defaultAccountId && defaultAccountId !== 'all' ? defaultAccountId : '');
      setData(defaultDate || new Date().toISOString().slice(0, 10));
      setHorarioInicio('');
      setHorarioFim('');
      setItems([emptyItem()]);
      setObservacoes('');
    }
  }, [open, schedule, defaultAccountId, defaultDate]);

  const totalVideos = items.reduce((sum, i) => sum + (Number(i.quantidade) || 0), 0);

  const updateItem = (index: number, patch: Partial<VideoShootItem>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const addItem = () => setItems((prev) => [...prev, emptyItem()]);

  const removeItem = (index: number) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const handleSave = async () => {
    if (!accountId) {
      toast.error('Selecione o cliente');
      return;
    }
    if (!data) {
      toast.error('Selecione a data da captação');
      return;
    }
    if (horarioInicio && horarioFim && horarioFim <= horarioInicio) {
      toast.error('O horário de fim deve ser depois do horário de início');
      return;
    }
    const cleanItems = items
      .map((i) => ({ tema: i.tema.trim(), script: i.script.trim(), quantidade: Number(i.quantidade) || 0 }))
      .filter((i) => i.tema || i.script || i.quantidade > 0);

    if (cleanItems.length === 0) {
      toast.error('Adicione ao menos um tema');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        account_id: accountId,
        data,
        horario_inicio: horarioInicio || null,
        horario_fim: horarioFim || null,
        items: cleanItems,
        observacoes: observacoes.trim() || null,
      };

      if (isEditing && schedule) {
        const { error } = await supabase
          .from('video_shoot_schedules')
          .update(payload)
          .eq('id', schedule.id);
        if (error) throw error;
        toast.success('Agendamento atualizado!');
      } else {
        const { data: userData } = await supabase.auth.getUser();
        const { error } = await supabase
          .from('video_shoot_schedules')
          .insert({ ...payload, created_by: userData.user?.id || null });
        if (error) throw error;
        toast.success('Agendamento criado!');
      }

      onSaved();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Erro ao salvar agendamento de vídeo:', error);
      toast.error(error?.message || 'Erro ao salvar agendamento');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!schedule) return;
    if (!confirm('Tem certeza que deseja excluir este agendamento?')) return;

    setDeleting(true);
    try {
      const { error } = await supabase.from('video_shoot_schedules').delete().eq('id', schedule.id);
      if (error) throw error;
      toast.success('Agendamento excluído');
      onSaved();
      onOpenChange(false);
    } catch (error: any) {
      console.error('Erro ao excluir agendamento de vídeo:', error);
      toast.error(error?.message || 'Erro ao excluir agendamento');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar Agendamento' : 'Novo Agendamento de Captação'}</DialogTitle>
          <DialogDescription>
            Data da captação, temas, scripts e quantidade de vídeos captados de cada tema.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="account">Cliente *</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger id="account">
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

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="data">Data da captação *</Label>
              <Input id="data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="horario-inicio">Início</Label>
              <Input
                id="horario-inicio"
                type="time"
                value={horarioInicio}
                onChange={(e) => setHorarioInicio(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="horario-fim">Fim</Label>
              <Input
                id="horario-fim"
                type="time"
                value={horarioFim}
                onChange={(e) => setHorarioFim(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Temas desta captação</Label>
              <span className="text-sm text-muted-foreground">Total captado: {totalVideos}</span>
            </div>

            {items.map((item, index) => (
              <div key={index} className="rounded-lg border p-3 space-y-2">
                <div className="flex items-start gap-2">
                  <div className="flex-1 space-y-2">
                    <Input
                      placeholder="Tema"
                      value={item.tema}
                      onChange={(e) => updateItem(index, { tema: e.target.value })}
                    />
                    <Textarea
                      placeholder="Script"
                      rows={3}
                      value={item.script}
                      onChange={(e) => updateItem(index, { script: e.target.value })}
                    />
                    <div className="flex items-center gap-2">
                      <Label className="text-xs whitespace-nowrap">Qtd. captada:</Label>
                      <Input
                        type="number"
                        min="0"
                        className="w-24"
                        value={item.quantidade}
                        onChange={(e) => updateItem(index, { quantidade: parseInt(e.target.value, 10) || 0 })}
                      />
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeItem(index)}
                    disabled={items.length === 1}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}

            <Button type="button" variant="outline" size="sm" onClick={addItem}>
              <Plus className="w-4 h-4 mr-2" />
              Adicionar tema
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacoes">Observações (opcional)</Label>
            <Textarea
              id="observacoes"
              placeholder="Alguma observação sobre esta captação..."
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

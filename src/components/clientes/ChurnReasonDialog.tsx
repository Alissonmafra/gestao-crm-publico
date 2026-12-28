import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { CHURN_REASONS, monthStart, monthsBetween, useCsChurn, type ChurnReason } from '@/hooks/useCsChurn';
import { toast } from 'sonner';

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  clientId: string | null;
  accountId: string | null;
  clientName: string;
  startDate: string | null;
  monthlyValue: number | null;
  onConfirmed: () => void;
};

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function ChurnReasonDialog({
  open,
  onOpenChange,
  clientId,
  accountId,
  clientName,
  startDate,
  monthlyValue,
  onConfirmed,
}: Props) {
  const { createRecord } = useCsChurn();
  const [reason, setReason] = useState<ChurnReason | ''>('');
  const [detail, setDetail] = useState('');
  const [churnDate, setChurnDate] = useState(todayISO());
  const [entryMonth, setEntryMonth] = useState('');
  const [retention, setRetention] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason('');
    setDetail('');
    setChurnDate(todayISO());
    setEntryMonth(startDate ? startDate.slice(0, 7) : '');
    setRetention(false);
    setNotes('');
  }, [open, startDate]);

  const entryMonthDate = entryMonth ? `${entryMonth}-01` : null;
  const months = monthsBetween(entryMonthDate, monthStart(churnDate));

  const submit = async () => {
    if (!reason) {
      toast.error('Selecione o motivo da saída');
      return;
    }
    if (reason === 'outro' && !detail.trim()) {
      toast.error('Descreva o motivo da saída');
      return;
    }
    setSaving(true);
    try {
      await createRecord.mutateAsync({
        client_id: clientId,
        account_id: accountId,
        client_name: clientName,
        reason,
        reason_detail: detail.trim() || null,
        entry_month: entryMonthDate,
        churn_date: churnDate,
        churn_month: monthStart(churnDate),
        months_active: months,
        monthly_value: monthlyValue,
        retention_attempted: retention,
        notes: notes.trim() || null,
      });
      onOpenChange(false);
      onConfirmed();
    } catch {
      // erro já exibido pelo hook
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Motivo da saída — {clientName}</DialogTitle>
          <DialogDescription>
            Para cancelar este cliente é preciso registrar o motivo da saída. Esses dados alimentam o painel de CS.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Motivo da saída *</Label>
            <Select value={reason} onValueChange={(v) => setReason(v as ChurnReason)}>
              <SelectTrigger><SelectValue placeholder="Selecione o motivo" /></SelectTrigger>
              <SelectContent>
                {CHURN_REASONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Detalhe do motivo {reason === 'outro' ? '*' : '(opcional)'}</Label>
            <Input value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Ex.: reduziu o orçamento de marketing" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Data da saída</Label>
              <Input type="date" value={churnDate} onChange={(e) => setChurnDate(e.target.value)} />
            </div>
            <div>
              <Label>Mês de entrada</Label>
              <Input type="month" value={entryMonth} onChange={(e) => setEntryMonth(e.target.value)} />
            </div>
          </div>

          <div className="text-sm text-muted-foreground">
            Meses vigentes: <strong>{months != null ? months : '—'}</strong>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox checked={retention} onCheckedChange={(v) => setRetention(!!v)} id="retention" />
            <Label htmlFor="retention" className="font-normal">Houve tentativa de retenção</Label>
          </div>

          <div>
            <Label>Observações do CS</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Salvando...' : 'Registrar e cancelar cliente'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

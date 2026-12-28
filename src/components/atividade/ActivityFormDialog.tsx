import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ACTIVITY_KINDS, ACTIVITY_LABELS, ActivityKind, CommercialActivity, useCreateActivity, useUpdateActivity, useActivityNameHistory } from '@/hooks/useCommercialActivities';
import { AgencyStaff } from '@/hooks/useAgencyStaff';
import { NameCombobox } from './NameCombobox';

export interface ActivityPrefill {
  kind?: ActivityKind;
  client_name?: string | null;
  referrer_name?: string | null;
  referred_name?: string | null;
  staff_id?: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  staff: AgencyStaff[];
  initial?: CommercialActivity | null;
  prefill?: ActivityPrefill | null;
}

export function ActivityFormDialog({ open, onOpenChange, staff, initial, prefill }: Props) {
  const create = useCreateActivity();
  const update = useUpdateActivity();
  const { data: nameHistory } = useActivityNameHistory();
  const today = new Date().toISOString().slice(0, 10);

  const [kind, setKind] = useState<ActivityKind>('follow_up');
  const [date, setDate] = useState(today);
  const [staffId, setStaffId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [referrer, setReferrer] = useState('');
  const [referred, setReferred] = useState('');
  const [clientName, setClientName] = useState('');
  const [contractValue, setContractValue] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (initial) {
      setKind(initial.kind);
      setDate(initial.activity_date);
      setStaffId(initial.staff_id || '');
      setQuantity(initial.quantity);
      setReferrer(initial.referrer_name || '');
      setReferred(initial.referred_name || '');
      setClientName(initial.client_name || '');
      setContractValue(initial.contract_value ? String(initial.contract_value) : '');
      setNotes(initial.notes || '');
    } else if (prefill) {
      setKind(prefill.kind || 'reuniao_agendada');
      setDate(today);
      setStaffId(prefill.staff_id || staff[0]?.id || '');
      setQuantity(1);
      setReferrer(prefill.referrer_name || '');
      setReferred(prefill.referred_name || '');
      setClientName(prefill.client_name || '');
      setContractValue('');
      setNotes('');
    } else {
      setKind('follow_up');
      setDate(today);
      setStaffId(staff[0]?.id || '');
      setQuantity(1);
      setReferrer(''); setReferred(''); setClientName(''); setContractValue(''); setNotes('');
    }
  }, [initial, prefill, open, staff, today]);


  const isIndicacao = kind === 'indicacao_recebida' || kind === 'contrato_fechado_indicacao';
  const isContrato = kind === 'contrato_fechado_indicacao';
  const isReuniaoOuLead = kind !== 'follow_up' && kind !== 'social_selling';

  const handleSubmit = async () => {
    const payload = {
      kind,
      activity_date: date,
      staff_id: staffId || null,
      quantity: Number(quantity) || 1,
      referrer_name: isIndicacao ? referrer.trim() || null : null,
      referred_name: kind === 'indicacao_recebida' ? referred.trim() || null : null,
      client_name: isContrato || isReuniaoOuLead ? clientName.trim() || null : null,
      contract_value: isContrato && contractValue ? Number(contractValue) : null,
      notes: notes.trim() || null,
    };
    if (initial) await update.mutateAsync({ id: initial.id, ...payload });
    else await create.mutateAsync(payload);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? 'Editar lançamento' : 'Novo lançamento'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Tipo</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as ActivityKind)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ACTIVITY_KINDS.map((k) => <SelectItem key={k} value={k}>{ACTIVITY_LABELS[k]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Data</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label>Quantidade</Label>
              <Input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <Label>Responsável</Label>
            <Select value={staffId} onValueChange={setStaffId}>
              <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {staff.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {isIndicacao && (
            <div>
              <Label>Quem indicou</Label>
              <NameCombobox
                value={referrer}
                onChange={setReferrer}
                options={nameHistory?.referrers || []}
                placeholder="Nome do indicador"
              />
            </div>
          )}
          {kind === 'indicacao_recebida' && (
            <div>
              <Label>Indicado</Label>
              <NameCombobox
                value={referred}
                onChange={setReferred}
                options={nameHistory?.clients || []}
                placeholder="Nome do indicado"
              />
            </div>
          )}
          {(isContrato || isReuniaoOuLead) && (
            <div>
              <Label>{isContrato ? 'Cliente fechado' : 'Cliente / Lead'}</Label>
              <NameCombobox
                value={clientName}
                onChange={setClientName}
                options={nameHistory?.clients || []}
                placeholder="Nome do cliente / lead"
              />
            </div>
          )}

          {isContrato && (
            <div>
              <Label>Valor do contrato (R$)</Label>
              <Input type="number" step="0.01" value={contractValue} onChange={(e) => setContractValue(e.target.value)} />
            </div>
          )}
          <div>
            <Label>Observações</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={create.isPending || update.isPending}>
            {initial ? 'Salvar' : 'Registrar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Download, Upload, FileSpreadsheet, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { useUsers } from '@/hooks/useUsers';
import { downloadLeadsTemplate, normalizePhone } from '@/lib/leadsCsvTemplate';
import { LEAD_SOURCES } from '@/lib/leadSourceMapper';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

interface ParsedRow {
  line: number;
  nome: string;
  telefone: string;
  email?: string;
  cidade?: string;
  uf?: string;
  interesse?: string;
  nicho?: string;
  valor?: number | null;
  observacoes?: string;
  lead_source?: string;
  etapaPlanilha?: string;
  error?: string;
}

function pick(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    const found = Object.keys(row).find((x) => x.toLowerCase().trim() === k.toLowerCase());
    if (found && row[found] != null && String(row[found]).trim() !== '') {
      return String(row[found]).trim();
    }
  }
  return '';
}

function normalizeStageName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // remove acentos
    .toLowerCase()
    .trim();
}

export function LeadsImportDialog({ open, onOpenChange, onImported }: Props) {
  const { currentAccountId } = useCurrentAccount();
  const { stages } = usePipelineStages();
  const { users } = useUsers();
  const inputRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [stageId, setStageId] = useState<string>('');
  const [assignedTo, setAssignedTo] = useState<string>('none');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number; errors: number; errorList: string[] } | null>(null);

  const defaultStageId = useMemo(() => stages[0]?.id ?? '', [stages]);
  const activeStageId = stageId || defaultStageId;

  const validRows = rows.filter((r) => !r.error);

  const reset = () => {
    setFileName(null);
    setRows([]);
    setStageId('');
    setAssignedTo('none');
    setResult(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    setFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      delimiter: '',
      complete: (results) => {
        const data = results.data as Record<string, string>[];
        const parsed: ParsedRow[] = data.map((raw, idx) => {
          const nome = pick(raw, ['nome', 'name']);
          const telefoneRaw = pick(raw, ['telefone', 'phone', 'celular', 'whatsapp']);
          const telefone = normalizePhone(telefoneRaw);
          const valorRaw = pick(raw, ['valor', 'value']);
          const valorNum = valorRaw ? Number(valorRaw.replace(/\./g, '').replace(',', '.')) : null;

          let error: string | undefined;
          if (!nome) error = 'nome vazio';
          else if (!telefone) error = 'telefone inválido';
          else if (telefone.length < 8) error = 'telefone muito curto';

          return {
            line: idx + 2,
            nome,
            telefone,
            email: pick(raw, ['email', 'e-mail']) || undefined,
            cidade: pick(raw, ['cidade', 'city']) || undefined,
            uf: (pick(raw, ['uf', 'estado', 'state']) || '').toUpperCase().slice(0, 2) || undefined,
            interesse: pick(raw, ['interesse', 'interest']) || undefined,
            nicho: pick(raw, ['nicho', 'niche', 'segmento']) || undefined,
            valor: valorNum != null && !isNaN(valorNum) ? valorNum : null,
            observacoes: pick(raw, ['observacoes', 'observações', 'obs', 'notes']) || undefined,
            lead_source: pick(raw, ['lead_source', 'origem', 'source']) || undefined,
            etapaPlanilha: pick(raw, ['etapa', 'stage', 'etapa_funil', 'fase', 'status']) || undefined,
            error,
          };
        });
        setRows(parsed);
      },
      error: (err) => {
        toast.error(`Erro ao ler CSV: ${err.message}`);
      },
    });
  };

  const handleImport = async () => {
    if (!currentAccountId) {
      toast.error('Nenhum cliente selecionado');
      return;
    }
    if (!activeStageId) {
      toast.error('Nenhuma etapa padrão disponível — crie ao menos uma etapa no funil antes de importar');
      return;
    }
    if (validRows.length === 0) {
      toast.error('Nenhuma linha válida para importar');
      return;
    }

    setImporting(true);
    try {
      // Buscar política de duplicados da conta
      const { data: acc } = await supabase
        .from('accounts')
        .select('lead_duplicate_policy, lead_duplicate_days')
        .eq('id', currentAccountId)
        .maybeSingle();
      const policy = (acc as any)?.lead_duplicate_policy || 'single';
      const days = (acc as any)?.lead_duplicate_days || 30;

      // Buscar telefones existentes
      const phones = Array.from(new Set(validRows.map((r) => r.telefone)));
      let existing: { telefone: string; data_criacao: string }[] = [];
      if (policy !== 'always') {
        const { data: existingData } = await supabase
          .from('leads')
          .select('telefone, data_criacao')
          .eq('account_id', currentAccountId)
          .in('telefone', phones);
        existing = (existingData || []) as any;
      }

      const now = Date.now();
      const windowMs = days * 24 * 60 * 60 * 1000;
      const skippedList: ParsedRow[] = [];
      const toInsert: any[] = [];

      const selectedStage = stages.find((s) => s.id === activeStageId);
      const validEtapas = ['Novo Lead', 'Em atendimento', 'Em Agendamento', 'Reunião Agendada', 'Proposta Enviada', 'Ganho', 'Perdido', 'Sem interesse', 'Ghost', 'Nutrir'];
      const assigned = assignedTo === 'none' ? null : assignedTo;

      // Mapa etapa normalizada -> objeto da etapa, pra resolver a coluna "etapa" de cada linha da
      // planilha contra as etapas reais do funil dessa conta (sem exigir escolher etapa no diálogo).
      const stageByNormalizedName = new Map(stages.map((s) => [normalizeStageName(s.name), s]));

      // Resolve a etapa de cada linha: usa a etapa da própria planilha quando ela bate com uma
      // etapa existente no funil; senão cai pra etapa escolhida no diálogo (ou a primeira etapa,
      // por padrão) — pedido do Alisson: a planilha manda, o seletor aqui é só o fallback.
      const resolveStageForRow = (row: ParsedRow) => {
        if (row.etapaPlanilha) {
          const match = stageByNormalizedName.get(normalizeStageName(row.etapaPlanilha));
          if (match) return match;
        }
        return selectedStage ?? stages[0];
      };

      for (const row of validRows) {
        if (policy === 'single') {
          if (existing.some((e) => e.telefone === row.telefone)) {
            skippedList.push(row);
            continue;
          }
        } else if (policy === 'time_window') {
          const recent = existing.find(
            (e) => e.telefone === row.telefone && now - new Date(e.data_criacao).getTime() < windowMs,
          );
          if (recent) {
            skippedList.push(row);
            continue;
          }
        }

        const rowStage = resolveStageForRow(row);
        toInsert.push({
          account_id: currentAccountId,
          nome: row.nome,
          telefone: row.telefone,
          email: row.email || null,
          cidade: row.cidade || null,
          uf: row.uf || null,
          interesse: row.interesse || null,
          nicho: row.nicho || null,
          valor: row.valor,
          observacoes: row.observacoes || null,
          lead_source: row.lead_source || 'manual_import',
          stage_id: rowStage.id,
          etapa_funil: validEtapas.includes(rowStage.name) ? rowStage.name : 'Novo Lead',
          assigned_to: assigned,
        });
      }

      let imported = 0;
      const errorList: string[] = [];
      // Inserir em lotes de 200
      for (let i = 0; i < toInsert.length; i += 200) {
        const batch = toInsert.slice(i, i + 200);
        const { error, count } = await supabase.from('leads').insert(batch, { count: 'exact' });
        if (error) {
          errorList.push(`Lote ${Math.floor(i / 200) + 1}: ${error.message}`);
        } else {
          imported += count || batch.length;
        }
      }

      const errorRows = rows.filter((r) => r.error);
      errorRows.forEach((r) => errorList.push(`Linha ${r.line}: ${r.error}`));

      setResult({
        imported,
        skipped: skippedList.length,
        errors: errorRows.length + (errorList.length - errorRows.length),
        errorList: errorList.slice(0, 20),
      });

      if (imported > 0) {
        toast.success(`${imported} lead(s) importado(s) com sucesso`);
        onImported();
      } else if (skippedList.length > 0) {
        toast.warning('Nenhum lead novo — todos ignorados pela política de duplicados');
      }
    } catch (err: any) {
      console.error('Erro ao importar leads:', err);
      toast.error(`Erro ao importar: ${err?.message || 'desconhecido'}`);
    } finally {
      setImporting(false);
    }
  };

  const handleClose = (o: boolean) => {
    if (!o) reset();
    onOpenChange(o);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar Leads via Planilha</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
            <div className="text-sm">
              <p className="font-medium">Planilha modelo</p>
              <p className="text-xs text-muted-foreground">Baixe o CSV modelo, preencha e envie abaixo.</p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={downloadLeadsTemplate}>
              <Download className="w-4 h-4 mr-2" />
              Baixar modelo
            </Button>
          </div>

          {!fileName ? (
            <div className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary/50 transition-colors">
              <Input ref={inputRef} type="file" accept=".csv" onChange={handleFile} className="hidden" id="leads-csv-upload" />
              <label htmlFor="leads-csv-upload" className="cursor-pointer">
                <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <p className="text-sm font-medium">Clique para selecionar um arquivo CSV</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Colunas: nome, telefone (obrigatórios) + email, cidade, uf, interesse, nicho, valor, observacoes, lead_source, etapa
                </p>
              </label>
            </div>
          ) : (
            <div className="border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-primary" />
                  <span className="text-sm font-medium">{fileName}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={reset}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div className="p-2 rounded bg-green-50 dark:bg-green-950/30 text-center">
                  <div className="text-xs text-muted-foreground">Válidos</div>
                  <div className="font-semibold text-green-600">{validRows.length}</div>
                </div>
                <div className="p-2 rounded bg-orange-50 dark:bg-orange-950/30 text-center">
                  <div className="text-xs text-muted-foreground">Com erro</div>
                  <div className="font-semibold text-orange-600">{rows.length - validRows.length}</div>
                </div>
                <div className="p-2 rounded bg-muted text-center">
                  <div className="text-xs text-muted-foreground">Total</div>
                  <div className="font-semibold">{rows.length}</div>
                </div>
              </div>

              {validRows.length > 0 && (
                <div className="border rounded-md overflow-hidden">
                  <div className="text-xs font-medium bg-muted px-3 py-2">Pré-visualização (5 primeiras)</div>
                  <div className="divide-y">
                    {validRows.slice(0, 5).map((r) => (
                      <div key={r.line} className="px-3 py-2 text-xs flex gap-3">
                        <span className="text-muted-foreground w-10">L{r.line}</span>
                        <span className="font-medium flex-1 truncate">{r.nome}</span>
                        <span className="text-muted-foreground">{r.telefone}</span>
                        {r.etapaPlanilha && (
                          <span className="text-muted-foreground italic truncate max-w-28" title={`Etapa da planilha: ${r.etapaPlanilha}`}>
                            {r.etapaPlanilha}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Etapa padrão (fallback)</Label>
              <Select value={activeStageId} onValueChange={setStageId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a etapa" />
                </SelectTrigger>
                <SelectContent>
                  {stages.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Usada só pra linhas sem a coluna "etapa" na planilha, ou com um valor que não bate com nenhuma etapa do funil.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Responsável (opcional)</Label>
              <Select value={assignedTo} onValueChange={setAssignedTo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.full_name || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {result && (
            <div className="border rounded-md p-3 space-y-2 text-sm">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 text-green-600" />
                Resultado da importação
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-xs text-muted-foreground">Importados</div>
                  <div className="font-semibold text-green-600">{result.imported}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Ignorados (duplicados)</div>
                  <div className="font-semibold text-orange-600">{result.skipped}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Com erro</div>
                  <div className="font-semibold text-red-600">{result.errors}</div>
                </div>
              </div>
              {result.errorList.length > 0 && (
                <div className="mt-2 space-y-1">
                  <div className="text-xs font-medium flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Detalhes:
                  </div>
                  <ul className="text-xs text-muted-foreground list-disc pl-4 max-h-32 overflow-y-auto">
                    {result.errorList.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleClose(false)} disabled={importing}>
            {result ? 'Fechar' : 'Cancelar'}
          </Button>
          {!result && (
            <Button onClick={handleImport} disabled={importing || validRows.length === 0 || !activeStageId}>
              {importing ? 'Importando...' : `Importar ${validRows.length} lead(s)`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

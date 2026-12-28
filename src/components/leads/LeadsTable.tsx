import { useState } from 'react';
import { Lead } from '@/types/lead';
import { LEAD_SOURCES } from '@/lib/leadSourceMapper';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { LeadFormDialog } from './LeadFormDialog';
import { LeadsImportDialog } from './LeadsImportDialog';
import { LeadSourceBadge } from './LeadSourceBadge';
import { StickyHorizontalScroller } from '@/components/ui/sticky-horizontal-scroller';
import { Edit, Trash2, Download, Phone, Plus, AlertCircle, Clock, CheckCircle, Settings, Tag, MessageSquare, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

import { toast } from 'sonner';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { usePipelines } from '@/hooks/usePipelines';
import { useUsers } from '@/hooks/useUsers';
import { useAgencyAdminAccess } from '@/hooks/useAgencyAdminAccess';
import { getFollowUpStatus } from '@/lib/utils';

interface LeadsTableProps {
  leads: Lead[];
  onUpdateLead: (lead: Lead) => Promise<void>;
  onDeleteLead: (id: string) => Promise<void>;
  onCreateLead: (lead: Partial<Lead>) => Promise<void>;
  onBulkDeleteLeads: (ids: string[]) => Promise<void>;
}

export function LeadsTable({ leads, onUpdateLead, onDeleteLead, onCreateLead, onBulkDeleteLeads }: LeadsTableProps) {
  const navigate = useNavigate();
  const { stages } = usePipelineStages();
  const { pipelines } = usePipelines();
  const { users } = useUsers();
  // Exclusão em massa é restrita a administrador do CRM (agency_staff owner/admin) ou adm geral
  // (user_roles admin) — pedido explícito do Alisson, mesmo controle de acesso já usado no Painel Admin.
  const { canManage: canBulkDelete } = useAgencyAdminAccess();
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [filterStageId, setFilterStageId] = useState<string>('');
  const [filterPipelineId, setFilterPipelineId] = useState<string>('');
  const [filterCidade, setFilterCidade] = useState('');
  const [filterUf, setFilterUf] = useState('');
  const [filterLeadSource, setFilterLeadSource] = useState<string>('');
  const [filterInteractions, setFilterInteractions] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'data' | 'valor'>('data');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const formatPhone = (phone: string) => {
    // Remove tudo que não for número
    const cleaned = phone.replace(/\D/g, '');
    
    // Se já começa com 55 (código do Brasil), usa direto
    // Se não, adiciona o 55
    const phoneWithCountry = cleaned.startsWith('55') ? cleaned : `55${cleaned}`;
    
    return `https://web.whatsapp.com/send?phone=${phoneWithCountry}`;
  };

  const handleExportCSV = () => {
    const headers = [
      "Funil",
      "Etapa do Funil",
      "Data de Criação",
      "Nome",
      "Email",
      "Telefone",
      "Interesse",
      "Observações",
      "Valor",
      "Cidade",
      "UF",
      "Responsável",
      "Follow-up",
      "Origem",
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_content",
      "utm_term"
    ];

    // Ordem dos funis: padrão primeiro, depois alfabética
    const pipelineOrder = new Map<string, number>();
    [...pipelines]
      .sort((a, b) => {
        if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      })
      .forEach((p, i) => pipelineOrder.set(p.id, i));

    const pipelineNameById = new Map(pipelines.map((p) => [p.id, p.name]));
    const stageById = new Map(stages.map((s) => [s.id, s]));

    const resolvePipelineId = (lead: Lead) =>
      lead.pipeline_id || stageById.get(lead.stage_id || '')?.pipeline_id || null;

    const sortedForExport = [...filteredAndSortedLeads].sort((a, b) => {
      const pa = resolvePipelineId(a);
      const pb = resolvePipelineId(b);
      const oa = pa ? pipelineOrder.get(pa) ?? 9998 : 9999;
      const ob = pb ? pipelineOrder.get(pb) ?? 9998 : 9999;
      if (oa !== ob) return oa - ob;

      const sa = stageById.get(a.stage_id || '')?.order_index ?? 9999;
      const sb = stageById.get(b.stage_id || '')?.order_index ?? 9999;
      if (sa !== sb) return sa - sb;

      return new Date(b.data_criacao).getTime() - new Date(a.data_criacao).getTime();
    });

    const rows = sortedForExport.map((lead) => {
      const stage = stageById.get(lead.stage_id || '');
      const pipelineId = resolvePipelineId(lead);
      const pipelineName = (pipelineId && pipelineNameById.get(pipelineId)) || 'Sem funil';
      const assignedUser = users.find(u => u.id === lead.assigned_to);
      
      // Limpar telefone de sufixos indesejados
      const telefoneLimpo = (lead.telefone || "")
        .toString()
        .replace("@lid", "")
        .replace("@s.whatsapp.net", "");

      return [
        pipelineName,
        stage?.name || lead.etapa_funil || "Novo Lead",
        lead.data_criacao ? format(new Date(lead.data_criacao), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "",
        lead.nome || "",
        lead.email || "",
        telefoneLimpo,
        lead.interesse || "",
        lead.observacoes || "",
        lead.valor != null ? String(lead.valor).replace(".", ",") : "",
        lead.cidade || "",
        lead.uf || "",
        assignedUser?.full_name || assignedUser?.email || "",
        lead.follow_up_date ? format(new Date(lead.follow_up_date), "dd/MM/yyyy", { locale: ptBR }) : "",
        lead.lead_source || "",
        lead.utm_source || "",
        lead.utm_medium || "",
        lead.utm_campaign || "",
        lead.utm_content || "",
        lead.utm_term || ""
      ];
    });

    // Gerar CSV com ; (padrão do Excel em PT-BR) e BOM para acentos
    const delimiter = ";";
    const csvContent =
      "\uFEFF" + // BOM para Excel reconhecer UTF-8 e acentos
      [headers, ...rows]
        .map((row) =>
          row
            .map((field) => `"${String(field ?? "").replace(/"/g, '""')}"`)
            .join(delimiter)
        )
        .join("\r\n");

    // Baixar arquivo
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `leads_${format(new Date(), "yyyy-MM-dd_HH-mm")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("CSV exportado com sucesso!");
  };

  const stagesById = new Map(stages.map((s) => [s.id, s]));
  const visibleStages = filterPipelineId
    ? stages.filter((s) => s.pipeline_id === filterPipelineId)
    : stages;
  const activePipelines = pipelines.filter((p) => p.is_active);

  const filteredAndSortedLeads = leads
    .filter(lead => {
      if (filterPipelineId) {
        const leadPipelineId = lead.pipeline_id || stagesById.get(lead.stage_id || '')?.pipeline_id || null;
        if (leadPipelineId !== filterPipelineId) return false;
      }
      if (filterStageId && lead.stage_id !== filterStageId) return false;
      if (filterCidade && !lead.cidade?.toLowerCase().includes(filterCidade.toLowerCase())) return false;
      if (filterUf && lead.uf?.toLowerCase() !== filterUf.toLowerCase()) return false;
      if (filterLeadSource && lead.lead_source !== filterLeadSource) return false;
      // Filtro de múltiplas interações e mensagens não lidas
      if (filterInteractions === 'multiple' && (lead.interaction_count || 0) < 1) return false;
      if (filterInteractions === 'single' && (lead.interaction_count || 0) >= 1) return false;
      if (filterInteractions === 'unread' && !lead.has_unread_message) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'data') {
        const dateA = new Date(a.data_criacao).getTime();
        const dateB = new Date(b.data_criacao).getTime();
        return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
      } else {
        const valA = a.valor || 0;
        const valB = b.valor || 0;
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }
    });

  // Limpa a seleção quando a lista filtrada muda (evita manter marcado um id que saiu do filtro).
  const allVisibleIds = filteredAndSortedLeads.map((l) => l.id);
  const allVisibleSelected = allVisibleIds.length > 0 && allVisibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = allVisibleIds.some((id) => selectedIds.has(id));

  const toggleSelectAll = () => {
    setSelectedIds((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        allVisibleIds.forEach((id) => next.delete(id));
        return next;
      }
      return new Set([...prev, ...allVisibleIds]);
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmBulkDelete = async () => {
    setBulkDeleting(true);
    try {
      await onBulkDeleteLeads(Array.from(selectedIds));
      setSelectedIds(new Set());
      setBulkDeleteOpen(false);
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row gap-4 items-start md:items-end justify-between">
        <div className="flex flex-wrap gap-4">
          <div className="space-y-2">
            <Label>Funil</Label>
            <Select
              value={filterPipelineId || 'all'}
              onValueChange={(v) => {
                setFilterPipelineId(v === 'all' ? '' : v);
                setFilterStageId('');
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Todos os funis" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os funis</SelectItem>
                {activePipelines.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Etapa do Funil</Label>
            <Select value={filterStageId || 'all'} onValueChange={(v) => setFilterStageId(v === 'all' ? '' : v)}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {visibleStages.map((stage) => (
                  <SelectItem key={stage.id} value={stage.id}>
                    {stage.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Cidade</Label>
            <Input
              placeholder="Filtrar por cidade"
              value={filterCidade}
              onChange={(e) => setFilterCidade(e.target.value)}
              className="w-[200px]"
            />
          </div>
          <div className="space-y-2">
            <Label>UF</Label>
            <Input
              placeholder="SP"
              value={filterUf}
              onChange={(e) => setFilterUf(e.target.value.toUpperCase())}
              maxLength={2}
              className="w-[80px]"
            />
          </div>
          <div className="space-y-2">
            <Label>Origem</Label>
            <Select value={filterLeadSource || 'all'} onValueChange={(v) => setFilterLeadSource(v === 'all' ? '' : v)}>
              <SelectTrigger className="w-[160px]">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as origens</SelectItem>
                {LEAD_SOURCES.map((source) => (
                  <SelectItem key={source} value={source}>
                    {source}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Contatos</Label>
            <Select value={filterInteractions} onValueChange={setFilterInteractions}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os leads</SelectItem>
                <SelectItem value="unread">Com mensagem não lida</SelectItem>
                <SelectItem value="multiple">Com múltiplas interações</SelectItem>
                <SelectItem value="single">Apenas primeira interação</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Ordenar por</Label>
            <div className="flex gap-2">
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="data">Data</SelectItem>
                  <SelectItem value="valor">Valor</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              >
                {sortOrder === 'asc' ? '↑' : '↓'}
              </Button>
            </div>
          </div>
        </div>
        <div className="flex gap-2 items-center shrink-0">
          <Button
            variant="outline"
            onClick={() => navigate('/settings/pipeline')}
            className="gap-2"
          >
            <Settings className="h-4 w-4" />
            Configurar Etapas
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate('/settings/interests')}
            className="gap-2"
          >
            <Tag className="h-4 w-4" />
            Configurar Interesses
          </Button>
          <Button
            onClick={handleExportCSV}
            variant="outline"
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
          <Button
            onClick={() => setImportOpen(true)}
            variant="outline"
            className="gap-2"
          >
            <Upload className="h-4 w-4" />
            Importar Leads
          </Button>
          <Button
            onClick={() => {
              setSelectedLead(null);
              setDialogOpen(true);
            }}
            className="bg-cta hover:bg-cta-hover text-cta-foreground gap-2"
          >
            <Plus className="h-4 w-4" />
            Novo Lead
          </Button>
        </div>
      </div>

      {canBulkDelete && someVisibleSelected && (
        <div className="flex items-center justify-between rounded-lg border bg-muted/50 px-4 py-2">
          <span className="text-sm font-medium">{selectedIds.size} lead(s) selecionado(s)</span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
              Limpar seleção
            </Button>
            <Button variant="destructive" size="sm" className="gap-2" onClick={() => setBulkDeleteOpen(true)}>
              <Trash2 className="h-4 w-4" />
              Excluir selecionados
            </Button>
          </div>
        </div>
      )}

      <div className="border rounded-lg overflow-hidden">
        <StickyHorizontalScroller>
          <Table>
            <TableHeader>
              <TableRow className="bg-primary/5">
                {canBulkDelete && (
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allVisibleSelected}
                      onCheckedChange={toggleSelectAll}
                      aria-label="Selecionar todos os leads visíveis"
                    />
                  </TableHead>
                )}
                <TableHead>Data</TableHead>
                <TableHead>Nome</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>Interesse</TableHead>
                <TableHead>Valor</TableHead>
                <TableHead>Cidade/UF</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Contatos</TableHead>
                <TableHead>Etapa</TableHead>
                <TableHead>Responsável</TableHead>
                <TableHead>Follow-up</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSortedLeads.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={canBulkDelete ? 14 : 13} className="text-center py-8 text-muted-foreground">
                    Nenhum lead encontrado
                  </TableCell>
                </TableRow>
              ) : (
                filteredAndSortedLeads.map((lead) => (
                  <TableRow key={lead.id} data-state={selectedIds.has(lead.id) ? 'selected' : undefined}>
                    {canBulkDelete && (
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.has(lead.id)}
                          onCheckedChange={() => toggleSelectOne(lead.id)}
                          aria-label={`Selecionar lead ${lead.nome}`}
                        />
                      </TableCell>
                    )}
                    <TableCell className="whitespace-nowrap">
                      {format(new Date(lead.data_criacao), 'dd/MM/yy', { locale: ptBR })}
                    </TableCell>
                    <TableCell className="font-medium">{lead.nome}</TableCell>
                    <TableCell>{lead.email || '-'}</TableCell>
                    <TableCell>
                      <a
                        href={formatPhone(lead.telefone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-primary hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {lead.telefone}
                      </a>
                    </TableCell>
                    <TableCell>{lead.interesse || '-'}</TableCell>
                    <TableCell>
                      {lead.valor ? `R$ ${lead.valor.toFixed(2)}` : '-'}
                    </TableCell>
                    <TableCell>
                      {lead.cidade && lead.uf ? `${lead.cidade}/${lead.uf}` : lead.cidade || lead.uf || '-'}
                    </TableCell>
                    <TableCell>
                      <LeadSourceBadge source={lead.lead_source} />
                    </TableCell>
                    <TableCell>
                      {(lead.interaction_count || 0) > 0 ? (
                        <span className="inline-flex items-center gap-1 text-primary font-medium">
                          <MessageSquare className="h-3 w-3" />
                          {(lead.interaction_count || 0) + 1}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">1</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center rounded-full px-2 py-1 text-xs font-medium bg-primary/10 text-primary">
                        {stages.find(s => s.id === lead.stage_id)?.name || lead.etapa_funil}
                      </span>
                    </TableCell>
                    <TableCell>
                      {lead.assigned_to
                        ? users.find((u) => u.id === lead.assigned_to)?.full_name ||
                          users.find((u) => u.id === lead.assigned_to)?.email ||
                          '-'
                        : '-'}
                    </TableCell>
                    <TableCell>
                      {lead.follow_up_date ? (
                        (() => {
                          const status = getFollowUpStatus(lead.follow_up_date);
                          if (status === 'overdue') {
                            return (
                              <span className="flex items-center gap-1 text-destructive font-medium">
                                <AlertCircle className="h-4 w-4" />
                                {format(new Date(lead.follow_up_date), 'dd/MM/yy', { locale: ptBR })}
                              </span>
                            );
                          } else if (status === 'today') {
                            return (
                              <span className="flex items-center gap-1 text-orange-600 font-medium">
                                <Clock className="h-4 w-4" />
                                {format(new Date(lead.follow_up_date), 'dd/MM/yy', { locale: ptBR })}
                              </span>
                            );
                          } else {
                            return (
                              <span className="flex items-center gap-1 text-green-600">
                                <CheckCircle className="h-4 w-4" />
                                {format(new Date(lead.follow_up_date), 'dd/MM/yy', { locale: ptBR })}
                              </span>
                            );
                          }
                        })()
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex gap-1 justify-end">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setSelectedLead(lead);
                            setDialogOpen(true);
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (confirm('Tem certeza que deseja excluir este lead?')) {
                              onDeleteLead(lead.id);
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </StickyHorizontalScroller>

      </div>

      <LeadFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        lead={selectedLead}
        onSave={async (data) => {
          if (selectedLead) {
            await onUpdateLead({ ...selectedLead, ...data } as Lead);
          } else {
            await onCreateLead(data);
          }
        }}
      />
      <LeadsImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={() => { /* realtime subscription em Leads.tsx recarrega automaticamente */ }}
      />
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {selectedIds.size} lead(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa ação não pode ser desfeita. Os leads selecionados e todo o histórico de interações vinculado a eles serão excluídos
              permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmBulkDelete}
              disabled={bulkDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {bulkDeleting ? 'Excluindo...' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

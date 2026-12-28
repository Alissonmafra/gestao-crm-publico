import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { useAgencyClients } from '@/hooks/useAgencyClients';
import { useAgencyStaff } from '@/hooks/useAgencyStaff';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell, TableFooter } from '@/components/ui/table';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Pencil, Trash2, ExternalLink, RefreshCw, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { useAgencyAdminAccess } from '@/hooks/useAgencyAdminAccess';
import { useAuth } from '@/hooks/useAuth';
import { useMonthlyPostCounts } from '@/hooks/useMonthlyPostCounts';
import { novoTokenDeBriefing } from '@/lib/comercial/fechamento';
import type { AgencyClient, AgencyClientContract } from '@/types/agency-client';
import { ChurnReasonDialog } from '@/components/clientes/ChurnReasonDialog';
import { CardapioOnboardingReviewDialog } from '@/components/clientes/CardapioOnboardingReviewDialog';
import { clientEntryDate } from '@/lib/clientEntryDate';
import { toast } from 'sonner';

const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'ativo', label: 'Ativo' },
  { value: 'pausado', label: 'Pausado' },
  { value: 'cancelado', label: 'Cancelado' },
  { value: 'prospecto', label: 'Prospecto' },
];

const statusColors: Record<string, string> = {
  ativo: 'bg-green-100 text-green-800',
  pausado: 'bg-yellow-100 text-yellow-800',
  cancelado: 'bg-red-100 text-red-800',
  prospecto: 'bg-blue-100 text-blue-800',
};

const formatCurrency = (v: number | null) =>
  v != null ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—';

const formatLegalAddress = (li: Record<string, any>) => {
  const parts = [
    li.address_street,
    li.address_number,
    li.address_complement,
    li.address_neighborhood,
    li.address_city && li.address_state ? `${li.address_city}/${li.address_state}` : (li.address_city || li.address_state),
    li.address_zip,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : '—';
};

const calcMonths = (start: string | null, end: string | null): number | null => {
  if (!start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  const months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  return Math.max(0, months);
};

const contractMonths = (c: { start_date: string | null; end_date: string | null; contract_months: number | null }): number =>
  calcMonths(c.start_date, c.end_date) ?? c.contract_months ?? 0;

const contractLtv = (c: { start_date: string | null; end_date: string | null; contract_months: number | null; monthly_value: number | null }): number =>
  (c.monthly_value || 0) * contractMonths(c);

// Total months across full contract history (fallback to client headline if no contracts loaded)
const getClientTotalMonths = (c: AgencyClient): number => {
  if (c.contracts && c.contracts.length > 0) {
    return c.contracts.reduce((s, k) => s + contractMonths(k), 0);
  }
  return contractMonths(c);
};

// Total LTV across full contract history (fallback to client headline if no contracts loaded)
const getClientTotalLtv = (c: AgencyClient): number => {
  if (c.contracts && c.contracts.length > 0) {
    return c.contracts.reduce((s, k) => s + contractLtv(k), 0);
  }
  return contractLtv(c);
};

// Pega o contrato vigente (is_current) mais recente; fallback para o mais novo
const getCurrentContract = (c: AgencyClient): AgencyClientContract | null => {
  if (!c.contracts || c.contracts.length === 0) return null;
  const current = c.contracts.filter(k => k.is_current);
  const pool = current.length > 0 ? current : c.contracts;
  return [...pool].sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''))[0] || null;
};

const getClientCurrentMonthly = (c: AgencyClient): number => {
  const cur = getCurrentContract(c);
  return (cur?.monthly_value ?? c.monthly_value) || 0;
};
const getClientCurrentMonthlyTp = (c: AgencyClient): number => {
  const cur = getCurrentContract(c);
  return (cur?.monthly_value_tp ?? c.monthly_value_tp) || 0;
};
const getClientCurrentMonthlySm = (c: AgencyClient): number => {
  const cur = getCurrentContract(c);
  return (cur?.monthly_value_sm ?? c.monthly_value_sm) || 0;
};

const sortContracts = (list: AgencyClientContract[]): AgencyClientContract[] =>
  [...list].sort((a, b) => {
    if (a.is_current && !b.is_current) return -1;
    if (!a.is_current && b.is_current) return 1;
    return (b.start_date || '').localeCompare(a.start_date || '');
  });

const getContractStatus = (endDate: string | null): { label: string; className: string } => {
  if (!endDate) return { label: '—', className: '' };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: 'Vencido', className: 'bg-red-100 text-red-800' };
  if (diffDays <= 30) return { label: 'Vencendo', className: 'bg-yellow-100 text-yellow-800' };
  return { label: 'Em dia', className: 'bg-green-100 text-green-800' };
};

/**
 * Uma única barra de rolagem horizontal, de verdade fixa no rodapé da tela
 * (não "sticky" dentro de cada tabela) — aparece quando alguma tabela larga
 * da página está estourando a largura, e rola todas elas (ativos+cancelados)
 * juntas, sincronizada nos dois sentidos.
 */
function BarraRolagemFixaGlobal() {
  const barraRef = useRef<HTMLDivElement>(null);
  const preenchimentoRef = useRef<HTMLDivElement>(null);
  const [visivel, setVisivel] = useState(false);
  const sincronizando = useRef(false);
  const tabelasQueRolamRef = useRef<HTMLDivElement[]>([]);

  useEffect(() => {
    const sincDeUmaTabela = (e: Event) => {
      if (sincronizando.current) return;
      sincronizando.current = true;
      const x = (e.currentTarget as HTMLDivElement).scrollLeft;
      if (barraRef.current) barraRef.current.scrollLeft = x;
      for (const d of tabelasQueRolamRef.current) if (d !== e.currentTarget) d.scrollLeft = x;
      sincronizando.current = false;
    };

    let agendado = false;
    const reconectar = () => {
      agendado = false;
      for (const d of tabelasQueRolamRef.current) d.removeEventListener('scroll', sincDeUmaTabela);
      const divs = Array.from(document.querySelectorAll('table'))
        .map(t => t.parentElement as HTMLDivElement | null)
        .filter((el): el is HTMLDivElement => !!el && el.scrollWidth > el.clientWidth + 1);
      tabelasQueRolamRef.current = divs;
      const largura = divs.reduce((m, d) => Math.max(m, d.scrollWidth), 0);
      if (preenchimentoRef.current) preenchimentoRef.current.style.width = `${largura}px`;
      setVisivel(divs.length > 0);
      for (const d of divs) d.addEventListener('scroll', sincDeUmaTabela);
    };
    const agendarReconexao = () => {
      if (agendado) return;
      agendado = true;
      requestAnimationFrame(reconectar);
    };

    reconectar();
    window.addEventListener('resize', agendarReconexao);
    const mo = new MutationObserver(agendarReconexao);
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      for (const d of tabelasQueRolamRef.current) d.removeEventListener('scroll', sincDeUmaTabela);
      window.removeEventListener('resize', agendarReconexao);
      mo.disconnect();
    };
  }, []);

  const sincDaBarra = (e: React.UIEvent<HTMLDivElement>) => {
    if (sincronizando.current) return;
    sincronizando.current = true;
    const x = e.currentTarget.scrollLeft;
    for (const d of tabelasQueRolamRef.current) d.scrollLeft = x;
    sincronizando.current = false;
  };

  if (!visivel) return null;
  return (
    <div ref={barraRef} onScroll={sincDaBarra}
      className="fixed bottom-0 left-0 right-0 z-40 overflow-x-auto overflow-y-hidden h-3 bg-background border-t">
      <div ref={preenchimentoRef} className="h-px" />
    </div>
  );
}

const emptyForm = (): Record<string, unknown> => ({
  name: '',
  status: 'ativo',
  obs: '',
  niche: 'none',
  lead_source: 'none',
  start_date: '',
  end_date: '',
  contract_months: '',
  monthly_value: '',
  monthly_value_tp: '',
  monthly_value_sm: '',
  due_day: '',
  use_conta_azul: false,
  has_contract: false,
  has_social_media: false,
  has_video_maker: false,
  has_traffic_paid: false,
  has_google_meu_negocio: false,
  is_food_client: false,
  has_marketplace_management: false,
  has_own_menu_management: false,
  has_ifood: false,
  has_99food: false,
  has_keeta: false,
  has_own_menu_channel: false,
  posts_per_month: '',
  creatives_per_month: '',
  videos_per_month: '',

  sm_responsible_id: 'none',
  vm_responsible_id: 'none',
  tp_responsible_id: 'none',
  cs_responsible_id: 'none',
  pm_responsible_id: 'none',
  cardapio_responsible_id: 'none',
  instagram_url: '',
  meta_business: '',
  meta_ads_account: '',
  google_ads_account: '',
  drive_folder_url: '',
  meta_investment: '',
  google_investment: '',
  cpa_meta: '',
  cpa_google: '',
});

export default function AdminClientes() {
  const queryClient = useQueryClient();
  const { clients, isLoading, createClient, updateClient, deleteClient, renewContract, updateContract, deleteContract } = useAgencyClients();
  const { staff } = useAgencyStaff();
  const { canManage } = useAgencyAdminAccess();
  const { user } = useAuth();
  const [gerandoBriefing, setGerandoBriefing] = useState(false);

  const gerarLinkBriefing = async (client: AgencyClient) => {
    if (gerandoBriefing) return;
    setGerandoBriefing(true);
    try {
      const token = novoTokenDeBriefing(client.name);
      const { error } = await (supabase as any).from('client_form_links').insert({
        agency_client_id: client.id,
        form_type: 'briefing',
        token,
        niche_snapshot: client.niche,
        created_by: user?.id ?? null,
      });
      if (error) throw error;
      const url = `${window.location.origin}/briefing/${token}`;
      try { await navigator.clipboard.writeText(url); } catch { /* o link aparece no toast */ }
      toast.success('Link de briefing gerado e copiado', { description: url });
    } catch {
      toast.error('Não deu para gerar o link de briefing');
    } finally {
      setGerandoBriefing(false);
    }
  };
  const now = new Date();
  const [postsYear, setPostsYear] = useState(now.getFullYear());
  const [postsMonth, setPostsMonth] = useState(now.getMonth());
  const { getCounts } = useMonthlyPostCounts(postsYear, postsMonth);
  const postsMonthLabel = new Date(postsYear, postsMonth, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const changePostsMonth = (dir: 'prev' | 'next') => {
    setPostsMonth(m => {
      const next = dir === 'prev' ? m - 1 : m + 1;
      if (next < 0) { setPostsYear(y => y - 1); return 11; }
      if (next > 11) { setPostsYear(y => y + 1); return 0; }
      return next;
    });
  };
  const [statusFilter, setStatusFilter] = useState('all');
  const [responsibleFilter, setResponsibleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<AgencyClient | null>(null);
  const [legalInfo, setLegalInfo] = useState<Record<string, any> | null>(null);
  const [legalInfoLoading, setLegalInfoLoading] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [churnOpen, setChurnOpen] = useState(false);
  const [onboardingReviewOpen, setOnboardingReviewOpen] = useState(false);
  const [form, setForm] = useState<Record<string, unknown>>(emptyForm());
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewForm, setRenewForm] = useState<Record<string, string>>({
    start_date: '',
    end_date: '',
    contract_months: '',
    monthly_value: '',
    monthly_value_tp: '',
    monthly_value_sm: '',
    notes: '',
  });
  const [deleteContractId, setDeleteContractId] = useState<string | null>(null);
  const [editContractId, setEditContractId] = useState<string | null>(null);
  const [editContractIsCurrent, setEditContractIsCurrent] = useState(false);
  const [editContractForm, setEditContractForm] = useState<Record<string, string>>({
    start_date: '',
    end_date: '',
    contract_months: '',
    monthly_value: '',
    monthly_value_tp: '',
    monthly_value_sm: '',
    notes: '',
  });

  const openEditContract = (k: AgencyClientContract) => {
    setEditContractId(k.id);
    setEditContractIsCurrent(!!k.is_current);
    setEditContractForm({
      start_date: k.start_date || '',
      end_date: k.end_date || '',
      contract_months: k.contract_months != null ? String(k.contract_months) : '',
      monthly_value: k.monthly_value != null ? String(k.monthly_value) : '',
      monthly_value_tp: k.monthly_value_tp != null ? String(k.monthly_value_tp) : '',
      monthly_value_sm: k.monthly_value_sm != null ? String(k.monthly_value_sm) : '',
      notes: k.notes || '',
    });
  };

  // Keep editingClient reference fresh after refetch (so contracts list updates after renewal)
  const currentEditing = editingClient ? clients.find(c => c.id === editingClient.id) || editingClient : null;

  const filtered = clients.filter(c => {
    const statusOk = statusFilter === 'all' || c.status === statusFilter;
    const respOk = responsibleFilter === 'all'
      || c.sm_responsible_id === responsibleFilter
      || c.vm_responsible_id === responsibleFilter
      || c.tp_responsible_id === responsibleFilter;
    const searchOk = !search.trim() || c.name.toLowerCase().includes(search.trim().toLowerCase());
    return statusOk && respOk && searchOk;
  });
  const showSplit = statusFilter === 'all';
  const activeClients = showSplit ? filtered.filter(c => c.status !== 'cancelado') : filtered;
  const cancelledClients = showSplit ? filtered.filter(c => c.status === 'cancelado') : [];
  const metricsBase = showSplit ? activeClients : filtered;

  const vencidoClients = activeClients.filter(c => getContractStatus(c.end_date).label === 'Vencido');
  const vencendoClients = activeClients.filter(c => getContractStatus(c.end_date).label === 'Vencendo');
  const vencidoTotal = vencidoClients.reduce((s, c) => s + getClientCurrentMonthly(c), 0);
  const vencendoTotal = vencendoClients.reduce((s, c) => s + getClientCurrentMonthly(c), 0);

  const openNew = () => {
    setEditingClient(null);
    setForm(emptyForm());
    setLegalInfo(null);
    setDialogOpen(true);
  };

  const openEdit = (c: AgencyClient) => {
    setEditingClient(c);
    setLegalInfo(null);
    setLegalInfoLoading(true);
    (supabase as any)
      .from('agency_client_legal_info')
      .select('*')
      .eq('agency_client_id', c.id)
      .maybeSingle()
      .then(({ data }: { data: Record<string, any> | null }) => {
        setLegalInfo(data || null);
        setLegalInfoLoading(false);
      });
    setForm({
      name: c.name,
      status: c.status,
      obs: c.obs || '',
      niche: c.niche || 'none',
      lead_source: c.lead_source || 'none',
      start_date: c.start_date || '',
      end_date: c.end_date || '',
      contract_months: c.contract_months ?? '',
      monthly_value: c.monthly_value ?? '',
      monthly_value_tp: c.monthly_value_tp ?? '',
      monthly_value_sm: c.monthly_value_sm ?? '',
      due_day: c.due_day ?? '',
      use_conta_azul: c.use_conta_azul,
      has_contract: c.has_contract,
      has_social_media: c.has_social_media,
      has_video_maker: c.has_video_maker,
      has_traffic_paid: c.has_traffic_paid,
      has_google_meu_negocio: c.has_google_meu_negocio,
      is_food_client: c.is_food_client,
      has_marketplace_management: c.has_marketplace_management,
      has_own_menu_management: c.has_own_menu_management,
      has_ifood: c.has_ifood,
      has_99food: c.has_99food,
      has_keeta: c.has_keeta,
      has_own_menu_channel: c.has_own_menu_channel,
      posts_per_month: c.posts_per_month ?? '',
      creatives_per_month: c.creatives_per_month ?? '',
      videos_per_month: c.videos_per_month ?? '',

      sm_responsible_id: c.sm_responsible_id || 'none',
      vm_responsible_id: c.vm_responsible_id || 'none',
      tp_responsible_id: c.tp_responsible_id || 'none',
      cs_responsible_id: c.cs_responsible_id || 'none',
      pm_responsible_id: c.pm_responsible_id || 'none',
      cardapio_responsible_id: c.cardapio_responsible_id || 'none',
      instagram_url: c.instagram_url || '',
      meta_business: c.meta_business || '',
      meta_ads_account: c.meta_ads_account || '',
      google_ads_account: c.google_ads_account || '',
      drive_folder_url: c.drive_folder_url || '',
      meta_investment: c.meta_investment ?? '',
      google_investment: c.google_investment ?? '',
      cpa_meta: c.cpa_meta ?? '',
      cpa_google: c.cpa_google ?? '',
    });
    setDialogOpen(true);
  };

  const handleSave = (skipChurnCheck = false) => {
    // Cancelamento exige registro do motivo de saída (painel de CS)
    if (
      !skipChurnCheck &&
      editingClient &&
      form.status === 'cancelado' &&
      editingClient.status !== 'cancelado'
    ) {
      setChurnOpen(true);
      return;
    }

    const payload: Record<string, unknown> = {};
    payload.name = form.name;
    payload.status = form.status;
    payload.obs = (form.obs as string) || null;
    payload.niche = (form.niche as string) !== 'none' ? (form.niche as string) || null : null;
    payload.lead_source = (form.lead_source as string) !== 'none' ? (form.lead_source as string) || null : null;
    payload.start_date = (form.start_date as string) || null;
    payload.end_date = (form.end_date as string) || null;
    payload.contract_months = form.contract_months !== '' ? Number(form.contract_months) : null;
    payload.monthly_value = form.monthly_value !== '' ? Number(form.monthly_value) : null;
    payload.monthly_value_tp = form.monthly_value_tp !== '' ? Number(form.monthly_value_tp) : null;
    payload.monthly_value_sm = form.monthly_value_sm !== '' ? Number(form.monthly_value_sm) : null;
    payload.due_day = form.due_day !== '' ? Number(form.due_day) : null;
    payload.use_conta_azul = form.use_conta_azul;
    payload.has_contract = form.has_contract;
    payload.has_social_media = form.has_social_media;
    payload.has_video_maker = form.has_video_maker;
    payload.has_traffic_paid = form.has_traffic_paid;
    payload.has_google_meu_negocio = form.has_google_meu_negocio;
    payload.is_food_client = form.is_food_client;
    payload.has_marketplace_management = form.has_marketplace_management;
    payload.has_own_menu_management = form.has_own_menu_management;
    payload.has_ifood = form.has_ifood;
    payload.has_99food = form.has_99food;
    payload.has_keeta = form.has_keeta;
    payload.has_own_menu_channel = form.has_own_menu_channel;
    payload.posts_per_month = form.posts_per_month !== '' ? Number(form.posts_per_month) : null;
    payload.creatives_per_month = form.creatives_per_month !== '' ? Number(form.creatives_per_month) : null;
    payload.videos_per_month = form.videos_per_month !== '' ? Number(form.videos_per_month) : null;

    payload.sm_responsible_id = (form.sm_responsible_id as string) !== 'none' ? (form.sm_responsible_id as string) || null : null;
    payload.vm_responsible_id = (form.vm_responsible_id as string) !== 'none' ? (form.vm_responsible_id as string) || null : null;
    payload.tp_responsible_id = (form.tp_responsible_id as string) !== 'none' ? (form.tp_responsible_id as string) || null : null;
    payload.cs_responsible_id = (form.cs_responsible_id as string) !== 'none' ? (form.cs_responsible_id as string) || null : null;
    payload.pm_responsible_id = (form.pm_responsible_id as string) !== 'none' ? (form.pm_responsible_id as string) || null : null;
    payload.cardapio_responsible_id = (form.cardapio_responsible_id as string) !== 'none' ? (form.cardapio_responsible_id as string) || null : null;
    payload.instagram_url = (form.instagram_url as string) || null;
    payload.meta_business = (form.meta_business as string) || null;
    payload.meta_ads_account = (form.meta_ads_account as string) || null;
    payload.google_ads_account = (form.google_ads_account as string) || null;
    payload.drive_folder_url = (form.drive_folder_url as string) || null;
    payload.meta_investment = form.meta_investment !== '' ? Number(form.meta_investment) : null;
    payload.google_investment = form.google_investment !== '' ? Number(form.google_investment) : null;
    payload.cpa_meta = form.cpa_meta !== '' ? Number(form.cpa_meta) : null;
    payload.cpa_google = form.cpa_google !== '' ? Number(form.cpa_google) : null;

    const syncCurrentContract = async () => {
      if (!editingClient) return;
      const current = (editingClient.contracts || []).find((k) => k.is_current);
      const contractPayload = {
        start_date: payload.start_date as string | null,
        end_date: payload.end_date as string | null,
        contract_months: payload.contract_months as number | null,
        monthly_value: payload.monthly_value as number | null,
        monthly_value_tp: payload.monthly_value_tp as number | null,
        monthly_value_sm: payload.monthly_value_sm as number | null,
      };
      try {
        if (current) {
          await supabase
            .from('agency_client_contracts')
            .update(contractPayload)
            .eq('id', current.id);
        } else if (contractPayload.start_date || contractPayload.end_date || contractPayload.monthly_value) {
          await supabase.from('agency_client_contracts').insert({
            ...contractPayload,
            client_id: editingClient.id,
            account_id: editingClient.account_id,
            is_current: true,
          } as any);
        }
        queryClient.invalidateQueries({ queryKey: ['agency-clients'] });
      } catch (e) {
        console.error('Failed to sync current contract:', e);
      }
    };

    const isCancelling = !!editingClient && form.status === 'cancelado' && editingClient.status !== 'cancelado';
    const accountIdToClose = editingClient?.account_id ?? null;

    const closeTasksForCancelledClient = async () => {
      if (!isCancelling || !accountIdToClose) return;
      try {
        const { data, error } = await supabase.functions.invoke('close-client-tasks', {
          body: { account_id: accountIdToClose },
        });
        if (error) throw error;
        const closed = (data as { closed?: number } | null)?.closed ?? 0;
        toast.success(
          closed > 0
            ? `${closed} ${closed === 1 ? 'cartão' : 'cartões'} da Gestão de Tarefas ${closed === 1 ? 'foi' : 'foram'} concluído${closed === 1 ? '' : 's'}.`
            : 'Nenhum cartão em aberto na Gestão de Tarefas.',
        );
        queryClient.invalidateQueries({ queryKey: ['agency-tasks'] });
        queryClient.invalidateQueries({ queryKey: ['agency-task-series'] });
      } catch (e: any) {
        console.error('close-client-tasks failed:', e);
        toast.error('Cliente cancelado, mas não foi possível concluir os cartões de tarefas.');
      }
    };

    const activateGeneralSetupIfNeeded = async (accountId: string | null) => {
      if (!accountId) return;
      try {
        const { data, error } = await supabase.rpc('ensure_client_task_setup' as any, { p_account_id: accountId });
        if (error) throw error;
        const row = Array.isArray(data) ? data[0] : data;
        const onboardingCreated = row?.onboarding_created || 0;
        const seriesCreated = row?.series_created || 0;
        if (onboardingCreated > 0 || seriesCreated > 0) {
          toast.success(`Onboarding: ${onboardingCreated} card(s) + ${seriesCreated} recorrência(s) criada(s).`);
        }
        queryClient.invalidateQueries({ queryKey: ['agency-tasks'] });
        queryClient.invalidateQueries({ queryKey: ['agency-task-series'] });
      } catch (e: any) {
        console.error('ensure_client_task_setup failed:', e);
        toast.error('Não foi possível gerar as tarefas de onboarding automaticamente.');
      }
    };

    const activateCardapioIfNeeded = async (accountId: string | null) => {
      if (!accountId) return;
      const eligible = !!(form.has_marketplace_management || form.has_own_menu_management);
      if (!eligible) return;
      try {
        const { data, error } = await supabase.rpc('ensure_cardapio_setup' as any, { p_account_id: accountId });
        if (error) throw error;
        const row = Array.isArray(data) ? data[0] : data;
        const onboardingCreated = row?.onboarding_created || 0;
        const seriesCreated = row?.series_created || 0;

        const CHANNEL_FIELDS: Record<string, string> = {
          has_ifood: 'iFood', has_99food: '99Food', has_keeta: 'Keeta', has_own_menu_channel: 'Cardápio Próprio',
        };
        for (const [field, label] of Object.entries(CHANNEL_FIELDS)) {
          const wasOn = editingClient ? (editingClient as any)[field] : false;
          if (!wasOn && form[field]) {
            await supabase.rpc('add_channel_to_open_cardapio_checklists' as any, { p_account_id: accountId, p_channel: label });
          }
        }

        // Preenche a Otimização Semanal (auto_distribute) desta semana, se faltar.
        supabase.functions.invoke('agency-task-recurrence').catch(() => {});

        if (onboardingCreated > 0 || seriesCreated > 0) {
          toast.success(`Cardápio Digital: ${onboardingCreated} card(s) de onboarding + ${seriesCreated} recorrência(s) criada(s).`);
        }
        queryClient.invalidateQueries({ queryKey: ['agency-tasks'] });
        queryClient.invalidateQueries({ queryKey: ['agency-task-series'] });
      } catch (e: any) {
        console.error('ensure_cardapio_setup failed:', e);
        toast.error('Não foi possível gerar as tarefas do Cardápio Digital automaticamente.');
      }
    };

    if (editingClient) {
      updateClient.mutate({ id: editingClient.id, ...payload }, {
        onSuccess: async () => {
          await syncCurrentContract();
          await closeTasksForCancelledClient();
          await activateGeneralSetupIfNeeded(editingClient.account_id);
          await activateCardapioIfNeeded(editingClient.account_id);
          setDialogOpen(false);
        },
      });
    } else {
      createClient.mutate(payload, {
        onSuccess: async (created: any) => {
          await activateGeneralSetupIfNeeded(created?.account_id ?? null);
          await activateCardapioIfNeeded(created?.account_id ?? null);
          setDialogOpen(false);
        },
      });
    }
  };

  const set = (key: string, value: unknown) => setForm(f => ({ ...f, [key]: value }));

  const StatusBadge = ({ status }: { status: string }) => (
    <Badge className={statusColors[status] || ''}>{status}</Badge>
  );

  const ActionButtons = ({ client }: { client: AgencyClient }) => {
    if (!canManage) return null;
    return (
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" onClick={() => openEdit(client)}><Pencil className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" onClick={() => setDeleteId(client.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
      </div>
    );
  };

  const LinkCell = ({ url }: { url: string | null }) =>
    url ? (
      <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline inline-flex items-center gap-1">
        Abrir <ExternalLink className="h-3 w-3" />
      </a>
    ) : <span className="text-muted-foreground">—</span>;

  const activeStaff = staff?.filter(s => s.is_active) || [];

  return (
    <AdminLayout>
      <BarraRolagemFixaGlobal />
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Clientes da Agência</h1>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar cliente..."
                className="w-56 pl-8"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={responsibleFilter} onValueChange={setResponsibleFilter}>
              <SelectTrigger className="w-56"><SelectValue placeholder="Responsável" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os responsáveis</SelectItem>
                {activeStaff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {canManage && (
              <Button onClick={openNew}><Plus className="h-4 w-4 mr-2" />Novo Cliente</Button>
            )}
          </div>
        </div>

        {isLoading ? (
          <p className="text-muted-foreground">Carregando...</p>
        ) : (
          <Tabs defaultValue={canManage ? 'contrato' : 'operacao'}>
            <TabsList>
              {canManage && <TabsTrigger value="contrato">Contrato & Financeiro</TabsTrigger>}
              <TabsTrigger value="operacao">Operação</TabsTrigger>
              <TabsTrigger value="midia">Mídia & Acessos</TabsTrigger>
            </TabsList>

            {canManage && (
            <TabsContent value="contrato">
              <div className="grid gap-4 sm:grid-cols-2 mb-4">
                <Card>
                  <CardContent className="py-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Contratos vencidos</p>
                      <p className="text-2xl font-bold text-red-700">{vencidoClients.length}</p>
                    </div>
                    <p className="text-lg font-semibold text-red-700">{formatCurrency(vencidoTotal)}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="py-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground">Vencendo nos próximos 30 dias</p>
                      <p className="text-2xl font-bold text-yellow-700">{vencendoClients.length}</p>
                    </div>
                    <p className="text-lg font-semibold text-yellow-700">{formatCurrency(vencendoTotal)}</p>
                  </CardContent>
                </Card>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Data Inicial</TableHead>
                    <TableHead>Data Final</TableHead>
                    <TableHead>Meses</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead>Valor Mensal</TableHead>
                    <TableHead>Valor TP</TableHead>
                    <TableHead>Valor SM</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Conta e boleto no Asaas</TableHead>
                    <TableHead>Contrato</TableHead>
                    <TableHead>LTV</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeClients.map(c => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell><StatusBadge status={c.status} /></TableCell>
                      <TableCell>{c.start_date ? c.start_date.split('-').reverse().join('/') : '—'}</TableCell>
                      <TableCell>{c.end_date ? c.end_date.split('-').reverse().join('/') : '—'}</TableCell>
                      <TableCell>{getClientTotalMonths(c) || '—'}</TableCell>
                      <TableCell>
                        {(() => {
                          const s = getContractStatus(c.end_date);
                          return s.label === '—' ? '—' : <Badge className={s.className}>{s.label}</Badge>;
                        })()}
                      </TableCell>
                      <TableCell>{formatCurrency(getClientCurrentMonthly(c))}</TableCell>
                      <TableCell>{formatCurrency(getClientCurrentMonthlyTp(c))}</TableCell>
                      <TableCell>{formatCurrency(getClientCurrentMonthlySm(c))}</TableCell>
                      <TableCell>{c.due_day ? `Dia ${c.due_day}` : '—'}</TableCell>
                      <TableCell>{c.use_conta_azul ? '✅' : '—'}</TableCell>
                      <TableCell>{c.has_contract ? '✅' : '—'}</TableCell>
                      <TableCell>{formatCurrency(getClientTotalLtv(c))}</TableCell>
                      <TableCell><ActionButtons client={c} /></TableCell>
                    </TableRow>
                  ))}
              </TableBody>
              {(() => {
                const base = metricsBase;
                const totalMensal = base.reduce((s, c) => s + getClientCurrentMonthly(c), 0);
                const totalTP = base.reduce((s, c) => s + getClientCurrentMonthlyTp(c), 0);
                const totalSM = base.reduce((s, c) => s + getClientCurrentMonthlySm(c), 0);
                const count = base.length || 1;
                const ticketMedio = totalMensal / count;
                const ltMonths = base.reduce((s, c) => s + getClientTotalMonths(c), 0) / count;
                const totalLtv = base.reduce((s, c) => s + getClientTotalLtv(c), 0);
                return (
                  <TableFooter>
                    <TableRow className="font-bold">
                      <TableCell colSpan={6}>Total</TableCell>
                      <TableCell>{formatCurrency(totalMensal)}</TableCell>
                      <TableCell>{formatCurrency(totalTP)}</TableCell>
                      <TableCell>{formatCurrency(totalSM)}</TableCell>
                      <TableCell colSpan={4}></TableCell>
                      <TableCell>{formatCurrency(totalLtv)}</TableCell>
                    </TableRow>
                    <TableRow className="font-bold">
                      <TableCell colSpan={6}>Ticket Médio</TableCell>
                      <TableCell>{formatCurrency(ticketMedio)}</TableCell>
                      <TableCell colSpan={7}></TableCell>
                    </TableRow>
                    <TableRow className="font-bold">
                      <TableCell colSpan={4}>LT (Lifetime Médio)</TableCell>
                      <TableCell colSpan={2}>{ltMonths.toFixed(1)} meses</TableCell>
                      <TableCell colSpan={8}></TableCell>
                    </TableRow>
                    <TableRow className="font-bold">
                      <TableCell colSpan={6}>LTV Médio</TableCell>
                      <TableCell colSpan={6}></TableCell>
                      <TableCell>{formatCurrency(totalLtv / count)}</TableCell>
                      <TableCell></TableCell>
                    </TableRow>
                    <TableRow className="text-xs text-muted-foreground">
                      <TableCell colSpan={14}>
                        Clientes Ativos: {activeClients.length} &nbsp;|&nbsp; Cancelados: {cancelledClients.length} &nbsp;|&nbsp; Total: {clients.length}
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                );
              })()}
              </Table>

              {cancelledClients.length > 0 && (
                <>
                  <div className="mt-6 mb-2">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Clientes Cancelados</h3>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Data Inicial</TableHead>
                        <TableHead>Data Final</TableHead>
                        <TableHead>Meses</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead>Valor Mensal</TableHead>
                        <TableHead>Valor TP</TableHead>
                        <TableHead>Valor SM</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead>Conta e boleto no Asaas</TableHead>
                        <TableHead>Contrato</TableHead>
                        <TableHead>LTV</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cancelledClients.map(c => (
                        <TableRow key={c.id} className="opacity-60">
                          <TableCell className="font-medium">{c.name}</TableCell>
                          <TableCell><StatusBadge status={c.status} /></TableCell>
                          <TableCell>{c.start_date ? c.start_date.split('-').reverse().join('/') : '—'}</TableCell>
                          <TableCell>{c.end_date ? c.end_date.split('-').reverse().join('/') : '—'}</TableCell>
                          <TableCell>{getClientTotalMonths(c) || '—'}</TableCell>
                          <TableCell>
                            {(() => {
                              const s = getContractStatus(c.end_date);
                              return s.label === '—' ? '—' : <Badge className={s.className}>{s.label}</Badge>;
                            })()}
                          </TableCell>
                          <TableCell>{formatCurrency(getClientCurrentMonthly(c))}</TableCell>
                          <TableCell>{formatCurrency(getClientCurrentMonthlyTp(c))}</TableCell>
                          <TableCell>{formatCurrency(getClientCurrentMonthlySm(c))}</TableCell>
                          <TableCell>{c.due_day ? `Dia ${c.due_day}` : '—'}</TableCell>
                          <TableCell>{c.use_conta_azul ? '✅' : '—'}</TableCell>
                          <TableCell>{c.has_contract ? '✅' : '—'}</TableCell>
                          <TableCell>{formatCurrency(getClientTotalLtv(c))}</TableCell>
                          <TableCell><ActionButtons client={c} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </TabsContent>
            )}

            <TabsContent value="operacao">
              <div className="flex items-center justify-end gap-2 mb-3">
                <span className="text-sm text-muted-foreground">Posts do mês:</span>
                <Button variant="outline" size="icon" onClick={() => changePostsMonth('prev')}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="min-w-[150px] text-center text-sm font-medium capitalize">{postsMonthLabel}</span>
                <Button variant="outline" size="icon" onClick={() => changePostsMonth('next')}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Social Media</TableHead>
                    <TableHead>Video Maker</TableHead>
                    <TableHead>Tráfego Pago</TableHead>
                    <TableHead>Google Meu Negócio</TableHead>
                    <TableHead>Posts/mês</TableHead>
                    <TableHead>Posts no mês</TableHead>
                    <TableHead>Criativos/mês</TableHead>
                    <TableHead>Vídeos/mês</TableHead>

                    <TableHead>Resp. SM</TableHead>
                    <TableHead>Resp. VM</TableHead>
                    <TableHead>Resp. TP</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeClients.map(c => {
                    const pc = getCounts(c.account_id);
                    return (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell><StatusBadge status={c.status} /></TableCell>
                      <TableCell>{c.has_social_media ? '✅' : '—'}</TableCell>
                      <TableCell>{c.has_video_maker ? '✅' : '—'}</TableCell>
                      <TableCell>{c.has_traffic_paid ? '✅' : '—'}</TableCell>
                      <TableCell>{c.has_google_meu_negocio ? '✅' : '—'}</TableCell>
                      <TableCell>{c.posts_per_month ?? '—'}</TableCell>
                      <TableCell>{pc.total || '—'}</TableCell>
                      <TableCell>{c.creatives_per_month ?? '—'}</TableCell>
                      <TableCell>{c.videos_per_month ?? '—'}</TableCell>
                      <TableCell>{c.sm_responsible?.name || '—'}</TableCell>
                      <TableCell>{c.vm_responsible?.name || '—'}</TableCell>
                      <TableCell>{c.tp_responsible?.name || '—'}</TableCell>
                      <TableCell><ActionButtons client={c} /></TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
                <TableFooter>
                  <TableRow className="font-bold">
                    <TableCell colSpan={5}>Total</TableCell>
                    <TableCell>{activeClients.reduce((sum, c) => sum + (c.posts_per_month ?? 0), 0)}</TableCell>
                    <TableCell>{activeClients.reduce((sum, c) => sum + getCounts(c.account_id).total, 0)}</TableCell>
                    <TableCell>{activeClients.reduce((sum, c) => sum + (c.creatives_per_month ?? 0), 0)}</TableCell>
                    <TableCell>{activeClients.reduce((sum, c) => sum + (c.videos_per_month ?? 0), 0)}</TableCell>
                    <TableCell colSpan={4}></TableCell>
                  </TableRow>
                </TableFooter>

              </Table>

              {cancelledClients.length > 0 && (
                <>
                  <div className="mt-6 mb-2">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Clientes Cancelados</h3>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Social Media</TableHead>
                        <TableHead>Video Maker</TableHead>
                        <TableHead>Tráfego Pago</TableHead>
                        <TableHead>Google Meu Negócio</TableHead>
                        <TableHead>Posts/mês</TableHead>
                        <TableHead>Posts no mês</TableHead>
                        <TableHead>Criativos/mês</TableHead>
                        <TableHead>Vídeos/mês</TableHead>

                        <TableHead>Resp. SM</TableHead>
                        <TableHead>Resp. VM</TableHead>
                        <TableHead>Resp. TP</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cancelledClients.map(c => {
                        const pc = getCounts(c.account_id);
                        return (
                        <TableRow key={c.id} className="opacity-60">
                          <TableCell className="font-medium">{c.name}</TableCell>
                          <TableCell><StatusBadge status={c.status} /></TableCell>
                          <TableCell>{c.has_social_media ? '✅' : '—'}</TableCell>
                          <TableCell>{c.has_video_maker ? '✅' : '—'}</TableCell>
                          <TableCell>{c.has_traffic_paid ? '✅' : '—'}</TableCell>
                          <TableCell>{c.has_google_meu_negocio ? '✅' : '—'}</TableCell>
                          <TableCell>{c.posts_per_month ?? '—'}</TableCell>
                          <TableCell>{pc.total || '—'}</TableCell>
                          <TableCell>{c.creatives_per_month ?? '—'}</TableCell>
                          <TableCell>{c.videos_per_month ?? '—'}</TableCell>

                          <TableCell>{c.sm_responsible?.name || '—'}</TableCell>
                          <TableCell>{c.vm_responsible?.name || '—'}</TableCell>
                          <TableCell>{c.tp_responsible?.name || '—'}</TableCell>
                          <TableCell><ActionButtons client={c} /></TableCell>
                        </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </>
              )}
            </TabsContent>

            <TabsContent value="midia">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Resp. SM</TableHead>
                    <TableHead>Instagram</TableHead>

                    <TableHead>Meta Business</TableHead>
                    <TableHead>Meta Ads</TableHead>
                    <TableHead>Google Ads</TableHead>
                    <TableHead>Pasta Drive</TableHead>
                    <TableHead>Invest. Meta</TableHead>
                    <TableHead>Invest. Google</TableHead>
                    <TableHead>CPA Meta</TableHead>
                    <TableHead>CPA Google</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeClients.map(c => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell>{c.sm_responsible?.name || '—'}</TableCell>
                      <TableCell><LinkCell url={c.instagram_url} /></TableCell>

                      <TableCell><LinkCell url={c.meta_business} /></TableCell>
                      <TableCell><LinkCell url={c.meta_ads_account} /></TableCell>
                      <TableCell><LinkCell url={c.google_ads_account} /></TableCell>
                      <TableCell><LinkCell url={c.drive_folder_url} /></TableCell>
                      <TableCell>{formatCurrency(c.meta_investment)}</TableCell>
                      <TableCell>{formatCurrency(c.google_investment)}</TableCell>
                      <TableCell>{formatCurrency(c.cpa_meta)}</TableCell>
                      <TableCell>{formatCurrency(c.cpa_google)}</TableCell>
                      <TableCell><ActionButtons client={c} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow className="font-bold">
                    <TableCell colSpan={7}>Total</TableCell>

                    <TableCell>{formatCurrency(metricsBase.reduce((s, c) => s + (c.meta_investment || 0), 0))}</TableCell>
                    <TableCell>{formatCurrency(metricsBase.reduce((s, c) => s + (c.google_investment || 0), 0))}</TableCell>
                    <TableCell colSpan={3}></TableCell>
                  </TableRow>
                </TableFooter>
              </Table>

              {cancelledClients.length > 0 && (
                <>
                  <div className="mt-6 mb-2">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Clientes Cancelados</h3>
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Nome</TableHead>
                        <TableHead>Resp. SM</TableHead>
                        <TableHead>Instagram</TableHead>

                        <TableHead>Meta Business</TableHead>
                        <TableHead>Meta Ads</TableHead>
                        <TableHead>Google Ads</TableHead>
                        <TableHead>Pasta Drive</TableHead>
                        <TableHead>Invest. Meta</TableHead>
                        <TableHead>Invest. Google</TableHead>
                        <TableHead>CPA Meta</TableHead>
                        <TableHead>CPA Google</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cancelledClients.map(c => (
                        <TableRow key={c.id} className="opacity-60">
                          <TableCell className="font-medium">{c.name}</TableCell>
                          <TableCell>{c.sm_responsible?.name || '—'}</TableCell>
                          <TableCell><LinkCell url={c.instagram_url} /></TableCell>

                          <TableCell><LinkCell url={c.meta_business} /></TableCell>
                          <TableCell><LinkCell url={c.meta_ads_account} /></TableCell>
                          <TableCell><LinkCell url={c.google_ads_account} /></TableCell>
                          <TableCell><LinkCell url={c.drive_folder_url} /></TableCell>
                          <TableCell>{formatCurrency(c.meta_investment)}</TableCell>
                          <TableCell>{formatCurrency(c.google_investment)}</TableCell>
                          <TableCell>{formatCurrency(c.cpa_meta)}</TableCell>
                          <TableCell>{formatCurrency(c.cpa_google)}</TableCell>
                          <TableCell><ActionButtons client={c} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </TabsContent>
          </Tabs>
        )}

        {/* Form Dialog */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0">
            <DialogHeader className="px-6 pt-6 pb-2">
              <DialogTitle>{editingClient ? 'Editar Cliente' : 'Novo Cliente'}</DialogTitle>
              <DialogDescription>Preencha os dados do cliente da agência.</DialogDescription>
            </DialogHeader>

            <div className="flex-1 overflow-y-auto px-6 space-y-4">
            <Tabs defaultValue="dados" className="w-full">
              <TabsList className="mb-2">
                <TabsTrigger value="dados">Dados do Cliente</TabsTrigger>
                {editingClient && <TabsTrigger value="juridico">Dados Jurídicos</TabsTrigger>}
              </TabsList>
              <TabsContent value="dados" className="space-y-4 mt-0">

            {editingClient && currentEditing && (
              <div className="border rounded-md p-3 space-y-3 bg-muted/30">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="text-sm font-semibold">Histórico de Contratos</div>
                    <div className="text-xs text-muted-foreground">
                      LTV total: {formatCurrency(getClientTotalLtv(currentEditing))} • {getClientTotalMonths(currentEditing)} meses no total
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const last = (currentEditing.contracts || []).find(k => k.is_current) || currentEditing;
                      let suggestedStart = '';
                      if (last.end_date) {
                        const d = new Date(last.end_date);
                        d.setDate(d.getDate() + 1);
                        suggestedStart = d.toISOString().slice(0, 10);
                      } else {
                        suggestedStart = new Date().toISOString().slice(0, 10);
                      }
                      setRenewForm({
                        start_date: suggestedStart,
                        end_date: '',
                        contract_months: String(last.contract_months ?? ''),
                        monthly_value: String(last.monthly_value ?? ''),
                        monthly_value_tp: String(last.monthly_value_tp ?? ''),
                        monthly_value_sm: String(last.monthly_value_sm ?? ''),
                        notes: '',
                      });
                      setRenewOpen(true);
                    }}
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />Renovar Contrato
                  </Button>
                </div>

                {(currentEditing.contracts && currentEditing.contracts.length > 0) ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Período</TableHead>
                          <TableHead>Meses</TableHead>
                          <TableHead>Valor</TableHead>
                          <TableHead>TP</TableHead>
                          <TableHead>SM</TableHead>
                          <TableHead>LTV</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortContracts(currentEditing.contracts).map(k => (
                          <TableRow key={k.id}>
                            <TableCell className="text-xs">
                              {k.start_date ? k.start_date.split('-').reverse().join('/') : '—'}
                              {' → '}
                              {k.end_date ? k.end_date.split('-').reverse().join('/') : '—'}
                              {k.notes ? <div className="text-muted-foreground">{k.notes}</div> : null}
                            </TableCell>
                            <TableCell>{contractMonths(k) || '—'}</TableCell>
                            <TableCell>{formatCurrency(k.monthly_value)}</TableCell>
                            <TableCell>{formatCurrency(k.monthly_value_tp)}</TableCell>
                            <TableCell>{formatCurrency(k.monthly_value_sm)}</TableCell>
                            <TableCell>{formatCurrency(contractLtv(k))}</TableCell>
                            <TableCell>
                              {k.is_current
                                ? <Badge className="bg-green-100 text-green-800">Vigente</Badge>
                                : <Badge variant="secondary">Encerrado</Badge>}
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openEditContract(k)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                {!k.is_current && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setDeleteContractId(k.id)}
                                  >
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground">Nenhum contrato registrado ainda.</div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              {/* Identificação */}
              <div className="col-span-2">
                <Label>Nome *</Label>
                <Input value={form.name as string} onChange={e => set('name', e.target.value)} />
              </div>
              <div>
                <Label>Status</Label>
                <Select value={form.status as string} onValueChange={v => set('status', v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ativo">Ativo</SelectItem>
                    <SelectItem value="pausado">Pausado</SelectItem>
                    <SelectItem value="cancelado">Cancelado</SelectItem>
                    <SelectItem value="prospecto">Prospecto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <Label>Observações</Label>
                <Textarea value={form.obs as string} onChange={e => set('obs', e.target.value)} />
              </div>

              <div>
                <Label>Nicho</Label>
                <Select value={form.niche as string} onValueChange={v => set('niche', v)}>
                  <SelectTrigger><SelectValue placeholder="Escolha o nicho" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    <SelectItem value="comercio_local">Comércio local</SelectItem>
                    <SelectItem value="food">Food</SelectItem>
                    <SelectItem value="saude">Saúde</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">Define as perguntas do Briefing que o cliente vai ver.</p>
              </div>
              <div>
                <Label>Origem do lead</Label>
                <Select value={form.lead_source as string} onValueChange={v => set('lead_source', v)}>
                  <SelectTrigger><SelectValue placeholder="Como o cliente chegou" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    <SelectItem value="indicacao">Indicação</SelectItem>
                    <SelectItem value="social_selling">Social selling</SelectItem>
                    <SelectItem value="anuncio">Anúncio</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {editingClient && (
                <div className="flex items-end">
                  <Button type="button" variant="outline" size="sm" disabled={gerandoBriefing}
                    onClick={() => gerarLinkBriefing(editingClient)}>
                    {gerandoBriefing ? 'Gerando…' : 'Gerar link de briefing'}
                  </Button>
                </div>
              )}

              {/* Contrato */}
              <div><Label>Data Inicial</Label><Input type="date" value={form.start_date as string} onChange={e => set('start_date', e.target.value)} /></div>
              <div><Label>Data Final</Label><Input type="date" value={form.end_date as string} onChange={e => set('end_date', e.target.value)} /></div>
              <div><Label>Meses Contrato</Label><Input type="number" value={form.contract_months as string} onChange={e => set('contract_months', e.target.value)} /></div>
              <div><Label>Valor Mensal</Label><Input type="number" step="0.01" value={form.monthly_value as string} onChange={e => set('monthly_value', e.target.value)} /></div>
              <div><Label>Valor TP / mês</Label><Input type="number" step="0.01" value={form.monthly_value_tp as string} onChange={e => set('monthly_value_tp', e.target.value)} /></div>
              <div><Label>Valor SM / mês</Label><Input type="number" step="0.01" value={form.monthly_value_sm as string} onChange={e => set('monthly_value_sm', e.target.value)} /></div>
              <div><Label>Dia Vencimento</Label><Input type="number" min={1} max={31} value={form.due_day as string} onChange={e => set('due_day', e.target.value)} /></div>
              <div className="flex items-center gap-4 col-span-2">
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.use_conta_azul as boolean} onCheckedChange={v => set('use_conta_azul', v)} />
                  <Label>Conta e boleto no Asaas</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.has_contract as boolean} onCheckedChange={v => set('has_contract', v)} />
                  <Label>Tem Contrato</Label>
                </div>
              </div>

              {/* Operação */}
              <div className="flex items-center gap-4 col-span-2">
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.has_social_media as boolean} onCheckedChange={v => set('has_social_media', v)} />
                  <Label>Social Media</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.has_video_maker as boolean} onCheckedChange={v => set('has_video_maker', v)} />
                  <Label>Video Maker</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.has_traffic_paid as boolean} onCheckedChange={v => set('has_traffic_paid', v)} />
                  <Label>Tráfego Pago</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.has_google_meu_negocio as boolean} onCheckedChange={v => set('has_google_meu_negocio', v)} />
                  <Label>Google Meu Negócio</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.is_food_client as boolean} onCheckedChange={v => set('is_food_client', v)} />
                  <Label>Cliente Food</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.has_marketplace_management as boolean} onCheckedChange={v => set('has_marketplace_management', v)} />
                  <Label>Gestão de Marketplace</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox checked={form.has_own_menu_management as boolean} onCheckedChange={v => set('has_own_menu_management', v)} />
                  <Label>Gestão de Cardápio Próprio</Label>
                </div>
              </div>
              {((form.has_marketplace_management as boolean) || (form.has_own_menu_management as boolean)) && (
                <div className="flex items-center gap-4 col-span-2 pl-4 border-l-2">
                  <span className="text-xs text-muted-foreground">Canais:</span>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={form.has_ifood as boolean} onCheckedChange={v => set('has_ifood', v)} />
                    <Label>iFood</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={form.has_99food as boolean} onCheckedChange={v => set('has_99food', v)} />
                    <Label>99Food</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={form.has_keeta as boolean} onCheckedChange={v => set('has_keeta', v)} />
                    <Label>Keeta</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Checkbox checked={form.has_own_menu_channel as boolean} onCheckedChange={v => set('has_own_menu_channel', v)} />
                    <Label>Cardápio próprio</Label>
                  </div>
                </div>
              )}
              <div><Label>Posts / mês</Label><Input type="number" value={form.posts_per_month as string} onChange={e => set('posts_per_month', e.target.value)} /></div>
              <div><Label>Criativos (artes/carrossel) / mês</Label><Input type="number" value={form.creatives_per_month as string} onChange={e => set('creatives_per_month', e.target.value)} /></div>
              <div><Label>Vídeos / mês</Label><Input type="number" value={form.videos_per_month as string} onChange={e => set('videos_per_month', e.target.value)} /></div>


              {/* Responsáveis */}
              <div>
                <Label>Resp. Social Media</Label>
                <Select value={form.sm_responsible_id as string} onValueChange={v => set('sm_responsible_id', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {activeStaff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Resp. Video Maker</Label>
                <Select value={form.vm_responsible_id as string} onValueChange={v => set('vm_responsible_id', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {activeStaff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Resp. Tráfego Pago</Label>
                <Select value={form.tp_responsible_id as string} onValueChange={v => set('tp_responsible_id', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {activeStaff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Resp. CS</Label>
                <Select value={form.cs_responsible_id as string} onValueChange={v => set('cs_responsible_id', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {activeStaff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Resp. Gerente de Projetos</Label>
                <Select value={form.pm_responsible_id as string} onValueChange={v => set('pm_responsible_id', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {activeStaff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Resp. Cardápio Digital</Label>
                <Select value={form.cardapio_responsible_id as string} onValueChange={v => set('cardapio_responsible_id', v)}>
                  <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum</SelectItem>
                    {activeStaff.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {/* Mídia */}
              <div><Label>Instagram URL</Label><Input value={form.instagram_url as string} onChange={e => set('instagram_url', e.target.value)} /></div>
              <div><Label>Meta Business</Label><Input value={form.meta_business as string} onChange={e => set('meta_business', e.target.value)} /></div>
              <div><Label>Meta Ads Account</Label><Input value={form.meta_ads_account as string} onChange={e => set('meta_ads_account', e.target.value)} /></div>
              <div><Label>Google Ads Account</Label><Input value={form.google_ads_account as string} onChange={e => set('google_ads_account', e.target.value)} /></div>
              <div className="col-span-2"><Label>Pasta Drive URL</Label><Input value={form.drive_folder_url as string} onChange={e => set('drive_folder_url', e.target.value)} /></div>
              <div><Label>Investimento Meta</Label><Input type="number" step="0.01" value={form.meta_investment as string} onChange={e => set('meta_investment', e.target.value)} /></div>
              <div><Label>Investimento Google</Label><Input type="number" step="0.01" value={form.google_investment as string} onChange={e => set('google_investment', e.target.value)} /></div>
              <div><Label>CPA Meta</Label><Input type="number" step="0.01" value={form.cpa_meta as string} onChange={e => set('cpa_meta', e.target.value)} /></div>
              <div><Label>CPA Google</Label><Input type="number" step="0.01" value={form.cpa_google as string} onChange={e => set('cpa_google', e.target.value)} /></div>
            </div>

              </TabsContent>

              {editingClient && (
                <TabsContent value="juridico" className="space-y-4 mt-0">
                  {legalInfoLoading ? (
                    <p className="text-sm text-muted-foreground">Carregando dados jurídicos...</p>
                  ) : !legalInfo ? (
                    <p className="text-sm text-muted-foreground">Nenhum dado jurídico cadastrado para este cliente ainda.</p>
                  ) : (
                    <div className="space-y-4 text-sm">
                      <div className="border rounded-md p-3 space-y-1">
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Empresa</div>
                        <div><span className="text-muted-foreground">Razão social: </span>{legalInfo.legal_name || '—'}</div>
                        <div><span className="text-muted-foreground">CNPJ/CPF: </span>{legalInfo.document || '—'}</div>
                        <div><span className="text-muted-foreground">Inscrição estadual: </span>{legalInfo.state_registration || '—'}</div>
                        <div><span className="text-muted-foreground">Inscrição municipal: </span>{legalInfo.municipal_registration || '—'}</div>
                        <div><span className="text-muted-foreground">Data de abertura: </span>{legalInfo.opening_date || '—'}</div>
                        <div><span className="text-muted-foreground">Endereço: </span>{formatLegalAddress(legalInfo)}</div>
                      </div>

                      <div className="border rounded-md p-3 space-y-1">
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Representante legal</div>
                        <div><span className="text-muted-foreground">Nome: </span>{legalInfo.legal_rep_name || '—'}</div>
                        <div><span className="text-muted-foreground">CPF: </span>{legalInfo.legal_rep_cpf || '—'}</div>
                        <div><span className="text-muted-foreground">RG: </span>{legalInfo.legal_rep_rg || '—'}</div>
                        <div><span className="text-muted-foreground">Estado civil: </span>{legalInfo.legal_rep_marital_status || '—'}</div>
                        <div><span className="text-muted-foreground">Nascimento: </span>{legalInfo.legal_rep_birth_date || '—'}</div>
                        <div><span className="text-muted-foreground">Telefone: </span>{legalInfo.legal_rep_phone || '—'}</div>
                        <div><span className="text-muted-foreground">Email: </span>{legalInfo.legal_rep_email || '—'}</div>
                      </div>

                      {(legalInfo.partner1_name || legalInfo.partner2_name) && (
                        <div className="border rounded-md p-3 space-y-1">
                          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Sócios</div>
                          {legalInfo.partner1_name && (
                            <div><span className="text-muted-foreground">Sócio 1: </span>{legalInfo.partner1_name}{legalInfo.partner1_cpf ? ` — ${legalInfo.partner1_cpf}` : ''}</div>
                          )}
                          {legalInfo.partner2_name && (
                            <div><span className="text-muted-foreground">Sócio 2: </span>{legalInfo.partner2_name}{legalInfo.partner2_cpf ? ` — ${legalInfo.partner2_cpf}` : ''}</div>
                          )}
                        </div>
                      )}

                      <div className="border rounded-md p-3 space-y-1">
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Cobrança</div>
                        <div><span className="text-muted-foreground">Email: </span>{legalInfo.billing_email || '—'}</div>
                        <div><span className="text-muted-foreground">Telefone: </span>{legalInfo.billing_phone || '—'}</div>
                      </div>

                      {legalInfo.notes && (
                        <div className="border rounded-md p-3 space-y-1">
                          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Observações do cadastro</div>
                          <div className="text-muted-foreground whitespace-pre-wrap">{legalInfo.notes}</div>
                        </div>
                      )}
                    </div>
                  )}
                </TabsContent>
              )}
            </Tabs>

            </div>

            <div className="flex justify-between items-center gap-2 px-6 py-4 border-t shrink-0">
              {editingClient && ((form.has_marketplace_management as boolean) || (form.has_own_menu_management as boolean)) ? (
                <Button variant="outline" size="sm" onClick={() => setOnboardingReviewOpen(true)}>
                  Marcar onboarding do Cardápio como já realizado
                </Button>
              ) : <span />}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
                <Button onClick={() => handleSave()} disabled={!(form.name as string)?.trim()}>
                  {editingClient ? 'Salvar' : 'Criar'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
        {editingClient && (
          <CardapioOnboardingReviewDialog
            open={onboardingReviewOpen}
            onOpenChange={setOnboardingReviewOpen}
            accountId={editingClient.account_id}
          />
        )}

        {/* Renew Contract Dialog */}
        <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Renovar Contrato</DialogTitle>
              <DialogDescription>
                O contrato vigente será encerrado e um novo passará a vigorar com os valores informados.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data Inicial</Label>
                <Input type="date" value={renewForm.start_date} onChange={e => setRenewForm(f => ({ ...f, start_date: e.target.value }))} />
              </div>
              <div>
                <Label>Data Final</Label>
                <Input type="date" value={renewForm.end_date} onChange={e => setRenewForm(f => ({ ...f, end_date: e.target.value }))} />
              </div>
              <div>
                <Label>Meses Contrato</Label>
                <Input type="number" value={renewForm.contract_months} onChange={e => setRenewForm(f => ({ ...f, contract_months: e.target.value }))} />
              </div>
              <div>
                <Label>Valor Mensal</Label>
                <Input type="number" step="0.01" value={renewForm.monthly_value} onChange={e => setRenewForm(f => ({ ...f, monthly_value: e.target.value }))} />
              </div>
              <div>
                <Label>Valor TP / mês</Label>
                <Input type="number" step="0.01" value={renewForm.monthly_value_tp} onChange={e => setRenewForm(f => ({ ...f, monthly_value_tp: e.target.value }))} />
              </div>
              <div>
                <Label>Valor SM / mês</Label>
                <Input type="number" step="0.01" value={renewForm.monthly_value_sm} onChange={e => setRenewForm(f => ({ ...f, monthly_value_sm: e.target.value }))} />
              </div>
              <div className="col-span-2">
                <Label>Observação (opcional)</Label>
                <Textarea value={renewForm.notes} onChange={e => setRenewForm(f => ({ ...f, notes: e.target.value }))} placeholder="Ex.: reajuste anual, mudança de escopo..." />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" onClick={() => setRenewOpen(false)}>Cancelar</Button>
              <Button
                disabled={!editingClient || renewContract.isPending}
                onClick={() => {
                  if (!editingClient) return;
                  renewContract.mutate({
                    client_id: editingClient.id,
                    start_date: renewForm.start_date || null,
                    end_date: renewForm.end_date || null,
                    contract_months: renewForm.contract_months !== '' ? Number(renewForm.contract_months) : null,
                    monthly_value: renewForm.monthly_value !== '' ? Number(renewForm.monthly_value) : null,
                    monthly_value_tp: renewForm.monthly_value_tp !== '' ? Number(renewForm.monthly_value_tp) : null,
                    monthly_value_sm: renewForm.monthly_value_sm !== '' ? Number(renewForm.monthly_value_sm) : null,
                    notes: renewForm.notes || null,
                  }, { onSuccess: () => setRenewOpen(false) });
                }}
              >
                Renovar
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit contract dialog */}
        <Dialog open={!!editContractId} onOpenChange={(o) => { if (!o) setEditContractId(null); }}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Editar Contrato</DialogTitle>
              <DialogDescription>
                Ajuste período, valores e observações deste contrato.
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data Inicial</Label>
                <Input type="date" value={editContractForm.start_date} onChange={e => setEditContractForm(f => ({ ...f, start_date: e.target.value }))} />
              </div>
              <div>
                <Label>Data Final</Label>
                <Input type="date" value={editContractForm.end_date} onChange={e => setEditContractForm(f => ({ ...f, end_date: e.target.value }))} />
              </div>
              <div>
                <Label>Meses Contrato</Label>
                <Input type="number" value={editContractForm.contract_months} onChange={e => setEditContractForm(f => ({ ...f, contract_months: e.target.value }))} />
              </div>
              <div>
                <Label>Valor Mensal</Label>
                <Input type="number" step="0.01" value={editContractForm.monthly_value} onChange={e => setEditContractForm(f => ({ ...f, monthly_value: e.target.value }))} />
              </div>
              <div>
                <Label>Valor TP / mês</Label>
                <Input type="number" step="0.01" value={editContractForm.monthly_value_tp} onChange={e => setEditContractForm(f => ({ ...f, monthly_value_tp: e.target.value }))} />
              </div>
              <div>
                <Label>Valor SM / mês</Label>
                <Input type="number" step="0.01" value={editContractForm.monthly_value_sm} onChange={e => setEditContractForm(f => ({ ...f, monthly_value_sm: e.target.value }))} />
              </div>
              <div className="col-span-2">
                <Label>Observação</Label>
                <Textarea value={editContractForm.notes} onChange={e => setEditContractForm(f => ({ ...f, notes: e.target.value }))} />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" onClick={() => setEditContractId(null)}>Cancelar</Button>
              <Button
                disabled={!editContractId || updateContract.isPending}
                onClick={async () => {
                  if (!editContractId) return;
                  const updates = {
                    start_date: editContractForm.start_date || null,
                    end_date: editContractForm.end_date || null,
                    contract_months: editContractForm.contract_months !== '' ? Number(editContractForm.contract_months) : null,
                    monthly_value: editContractForm.monthly_value !== '' ? Number(editContractForm.monthly_value) : null,
                    monthly_value_tp: editContractForm.monthly_value_tp !== '' ? Number(editContractForm.monthly_value_tp) : null,
                    monthly_value_sm: editContractForm.monthly_value_sm !== '' ? Number(editContractForm.monthly_value_sm) : null,
                    notes: editContractForm.notes || null,
                  };
                  updateContract.mutate({ id: editContractId, ...updates }, {
                    onSuccess: async () => {
                      if (editContractIsCurrent && editingClient) {
                        try {
                          await supabase.from('agency_clients').update({
                            start_date: updates.start_date,
                            end_date: updates.end_date,
                            contract_months: updates.contract_months,
                            monthly_value: updates.monthly_value,
                            monthly_value_tp: updates.monthly_value_tp,
                            monthly_value_sm: updates.monthly_value_sm,
                          }).eq('id', editingClient.id);
                          queryClient.invalidateQueries({ queryKey: ['agency-clients'] });
                          // refletir no formulário aberto
                          setForm(f => ({
                            ...f,
                            start_date: updates.start_date || '',
                            end_date: updates.end_date || '',
                            contract_months: updates.contract_months ?? '',
                            monthly_value: updates.monthly_value ?? '',
                            monthly_value_tp: updates.monthly_value_tp ?? '',
                            monthly_value_sm: updates.monthly_value_sm ?? '',
                          }));
                        } catch (e) {
                          console.error('Sync cliente após editar contrato vigente falhou:', e);
                        }
                      }
                      setEditContractId(null);
                    },
                  });
                }}
              >
                Salvar
              </Button>
            </div>
          </DialogContent>
        </Dialog>


        {/* Delete contract confirmation */}
        <AlertDialog open={!!deleteContractId} onOpenChange={() => setDeleteContractId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir contrato?</AlertDialogTitle>
              <AlertDialogDescription>O registro será removido do histórico. Essa ação não pode ser desfeita.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (deleteContractId) { deleteContract.mutate(deleteContractId); setDeleteContractId(null); } }}>
                Excluir
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Delete confirmation */}
        <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir cliente?</AlertDialogTitle>
              <AlertDialogDescription>Essa ação não pode ser desfeita.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (deleteId) { deleteClient.mutate(deleteId); setDeleteId(null); } }}>
                Excluir
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <ChurnReasonDialog
          open={churnOpen}
          onOpenChange={setChurnOpen}
          clientId={editingClient?.id ?? null}
          accountId={editingClient?.account_id ?? null}
          clientName={(form.name as string) || editingClient?.name || ''}
          startDate={(form.start_date as string) || clientEntryDate(currentEditing) || null}
          monthlyValue={form.monthly_value !== '' ? Number(form.monthly_value) : editingClient?.monthly_value ?? null}
          onConfirmed={() => handleSave(true)}
        />
      </div>
    </AdminLayout>
  );
}

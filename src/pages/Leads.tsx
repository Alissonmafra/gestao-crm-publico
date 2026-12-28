import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { MainLayout } from '@/components/layout/MainLayout';
import { LeadsTable } from '@/components/leads/LeadsTable';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { useLeadNotifications } from '@/hooks/useLeadNotifications';
import { useFollowUpReminders } from '@/hooks/useFollowUpReminders';
import type { Lead } from '@/types/lead';
import { toast } from 'sonner';

const PAGE_SIZE = 1000;


const phoneSearchVariants = (value: string) => {
  const digits = value.replace(/\D/g, '');
  const variants = new Set<string>();
  if (!digits) return [];

  const add = (phone: string) => {
    const clean = phone.replace(/\D/g, '');
    if (!clean) return;
    variants.add(clean);

    const local = clean.startsWith('55') ? clean.slice(2) : clean;
    if (local.length >= 10 && local.length <= 11) {
      variants.add(local);
      variants.add(`55${local}`);

      if (local.length === 11 && local[2] === '9') {
        const legacyLocal = local.slice(0, 2) + local.slice(3);
        variants.add(legacyLocal);
        variants.add(`55${legacyLocal}`);
      }

      if (local.length === 10) {
        const canonicalLocal = local.slice(0, 2) + '9' + local.slice(2);
        variants.add(canonicalLocal);
        variants.add(`55${canonicalLocal}`);
      }
    }
  };

  add(digits);
  return Array.from(variants);
};

export default function Leads() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { currentAccountId } = useCurrentAccount();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const { stages } = usePipelineStages();
  
  // Enable notifications for new messages
  useLeadNotifications(currentAccountId);
  useFollowUpReminders(currentAccountId);

  useEffect(() => {
    if (!authLoading && !user) {
      navigate('/auth');
    }
  }, [user, authLoading, navigate]);

  useEffect(() => {
    loadLeads();

    // Apenas criar subscription se tiver account selecionado
    if (!currentAccountId) return;

    const channel = supabase
      .channel(`leads-changes-${currentAccountId}`)
      .on(
        'postgres_changes',
        { 
          event: '*', 
          schema: 'public', 
          table: 'leads',
          filter: `account_id=eq.${currentAccountId}`
        },
        (payload) => {
          console.log('🔔 Lead atualizado via realtime:', payload);
          loadLeads();
        }
      )
      .subscribe();

    // Fallback: auto-refresh a cada 30 segundos
    const interval = setInterval(() => {
      loadLeads();
    }, 30000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(interval);
    };
  }, [currentAccountId]);

  const loadLeads = async () => {
    if (!currentAccountId) {
      setLoading(false);
      return;
    }

    try {
      // 1) Descobrir o total e buscar as páginas de leads em paralelo
      const { count, error: countError } = await supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('account_id', currentAccountId);
      if (countError) throw countError;

      const total = count ?? 0;
      const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

      const results = await Promise.all(
        Array.from({ length: pages }, (_, i) =>
          supabase
            .from('leads')
            .select('*')
            .eq('account_id', currentAccountId)
            .order('data_criacao', { ascending: false })
            .range(i * PAGE_SIZE, i * PAGE_SIZE + PAGE_SIZE - 1)
        )
      );

      const leadsData: Lead[] = [];
      for (const res of results) {
        if (res.error) throw res.error;
        leadsData.push(...((res.data || []) as Lead[]));
      }

      // Mostrar os leads imediatamente
      setLeads(leadsData);
      setLoading(false);

      // 2) Contagem de interações agregada no banco (em background)
      const { data: countsData, error: countsError } = await supabase
        .rpc('get_lead_interaction_counts', { p_account_id: currentAccountId });

      if (countsError) {
        console.error('Erro ao carregar contagem de interações:', countsError);
        return;
      }

      const interactionCounts = (countsData || []).reduce((acc, item: any) => {
        acc[item.lead_id] = Number(item.total) || 0;
        return acc;
      }, {} as Record<string, number>);

      setLeads(prev =>
        prev.map(lead => ({ ...lead, interaction_count: interactionCounts[lead.id] || 0 }))
      );
    } catch (error) {
      console.error('Erro ao carregar leads:', error);
      toast.error('Erro ao carregar leads');
    } finally {
      setLoading(false);
    }
  };


  const handleCreateLead = async (leadData: Omit<Lead, 'id' | 'data_criacao' | 'account_id'>) => {
    try {
      if (!currentAccountId) {
        toast.error('Nenhuma conta selecionada');
        return;
      }

      const { error } = await supabase.from('leads').insert([{
        ...leadData,
        account_id: currentAccountId,
      }]);
      if (error) throw error;
      toast.success('Lead criado com sucesso');
      await loadLeads();
    } catch (error: any) {
      console.error('Erro ao criar lead:', error);
      const message = error?.message || error?.details || 'Erro desconhecido';
      toast.error(`Erro ao criar lead: ${message}`);
    }
  };

  const handleUpdateLead = async (lead: Lead) => {
    try {
      const { interaction_count, ...leadData } = lead;
      const { error } = await supabase.from('leads').update(leadData).eq('id', lead.id);
      if (error) throw error;
      toast.success('Lead atualizado com sucesso');
      setLeads(prev => prev.map(l => (l.id === lead.id ? { ...l, ...leadData } as Lead : l)));
      // Refetch em background — não trava o diálogo de salvar esperando a lista inteira recarregar
      loadLeads();
    } catch (error) {
      console.error('Erro ao atualizar lead:', error);
      toast.error('Erro ao atualizar lead');
    }
  };

  const handleDeleteLead = async (id: string) => {
    try {
      const { error } = await supabase.from('leads').delete().eq('id', id);
      if (error) throw error;
      toast.success('Lead deletado com sucesso');
      await loadLeads();
    } catch (error) {
      console.error('Erro ao deletar lead:', error);
      toast.error('Erro ao deletar lead');
    }
  };

  const handleBulkDeleteLeads = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      const { error } = await supabase.from('leads').delete().in('id', ids);
      if (error) throw error;
      toast.success(`${ids.length} lead(s) excluído(s) com sucesso`);
      await loadLeads();
    } catch (error) {
      console.error('Erro ao excluir leads em massa:', error);
      toast.error('Erro ao excluir leads selecionados');
    }
  };

  if (authLoading || loading) {
    return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;
  }

  const filteredLeads = leads.filter((lead) => {
    const searchLower = searchTerm.toLowerCase();
    const searchDigits = searchTerm.replace(/\D/g, '');
    const leadPhoneDigits = (lead.telefone || '').replace(/\D/g, '');
    const phoneMatches = searchDigits
      ? phoneSearchVariants(searchDigits).some((variant) => leadPhoneDigits.endsWith(variant) || leadPhoneDigits === variant)
      : false;

    return (
      lead.nome.toLowerCase().includes(searchLower) ||
      lead.email?.toLowerCase().includes(searchLower) ||
      lead.telefone?.includes(searchTerm) ||
      phoneMatches ||
      lead.cidade?.toLowerCase().includes(searchLower)
    );
  });

  const ganhoStage = stages.find(s => s.name === 'Ganho');
  const perdidoStage = stages.find(s => s.name === 'Perdido');
  const leadsGanhos = ganhoStage ? leads.filter(l => l.stage_id === ganhoStage.id).length : 0;
  const leadsPerdidos = perdidoStage ? leads.filter(l => l.stage_id === perdidoStage.id).length : 0;

  return (
    <MainLayout
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      totalLeads={leads.length}
      leadsGanhos={leadsGanhos}
      leadsPerdidos={leadsPerdidos}
    >
      <div className="container mx-auto px-4 py-6">
        <LeadsTable
          leads={filteredLeads}
          onCreateLead={handleCreateLead}
          onUpdateLead={handleUpdateLead}
          onDeleteLead={handleDeleteLead}
          onBulkDeleteLeads={handleBulkDeleteLeads}
        />
      </div>
    </MainLayout>
  );
}

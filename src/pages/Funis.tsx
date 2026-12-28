import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { MainLayout } from '@/components/layout/MainLayout';
import { LeadsKanban } from '@/components/leads/LeadsKanban';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { useLeadNotifications } from '@/hooks/useLeadNotifications';
import { useFollowUpReminders } from '@/hooks/useFollowUpReminders';
import { useLeadFollowUpCounts } from '@/hooks/useLeadFollowUpCounts';
import type { Lead } from '@/types/lead';
import { toast } from 'sonner';

export default function Kanban() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { currentAccountId } = useCurrentAccount();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const { stages } = usePipelineStages();
  const { counts: followUpCounts, refetch: refetchFollowUpCounts } = useLeadFollowUpCounts(currentAccountId);
  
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
      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .eq('account_id', currentAccountId)
        .order('data_criacao', { ascending: false });

      if (error) throw error;
      setLeads((data || []) as Lead[]);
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
      const { interaction_count, id, data_criacao, has_unread_message, last_message_preview, ultima_interacao_at, closed_at, ...leadData } = lead as any;
      const updateData = { ...leadData, closed_at: lead.closed_at ?? null };
      const { error } = await supabase.from('leads').update(updateData).eq('id', id);
      if (error) throw error;
      toast.success('Lead atualizado com sucesso');
      setLeads(prev => prev.map(l => (l.id === id ? ({ ...l, ...updateData } as Lead) : l)));
      // Refetch em background — não trava o diálogo de salvar esperando a lista inteira recarregar
      loadLeads();
      refetchFollowUpCounts();
    } catch (error) {
      console.error('Erro ao atualizar lead:', error);
      toast.error('Erro ao atualizar lead');
    }
  };

  // Função para marcar lead como lido (atualização otimística)
  const markLeadAsRead = async (leadId: string) => {
    // 1. Atualização otimística local - verde some INSTANTANEAMENTE
    setLeads(prev => 
      prev.map(lead => 
        lead.id === leadId 
          ? { ...lead, has_unread_message: false }
          : lead
      )
    );
    
    // 2. Atualizar no banco (background)
    const { error } = await supabase
      .from('leads')
      .update({ has_unread_message: false })
      .eq('id', leadId);
      
    if (error) {
      console.error('Erro ao marcar como lido:', error);
    }
  };

  if (authLoading || loading) {
    return <div className="flex items-center justify-center min-h-screen">Carregando...</div>;
  }

  const filteredLeads = leads.filter((lead) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      lead.nome.toLowerCase().includes(searchLower) ||
      lead.email?.toLowerCase().includes(searchLower) ||
      lead.telefone.includes(searchTerm) ||
      lead.cidade?.toLowerCase().includes(searchLower)
    );
  });

  // Considera todas as etapas de ganho/perdido de todos os funis da conta
  const ganhoStageIds = new Set(
    stages.filter(s => s.stage_type === 'ganho' || s.name === 'Ganho').map(s => s.id)
  );
  const perdidoStageIds = new Set(
    stages.filter(s => s.stage_type === 'perdido' || s.name === 'Perdido').map(s => s.id)
  );
  const leadsGanhos = leads.filter(l => l.stage_id && ganhoStageIds.has(l.stage_id)).length;
  const leadsPerdidos = leads.filter(l => l.stage_id && perdidoStageIds.has(l.stage_id)).length;

  return (
    <MainLayout
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      totalLeads={leads.length}
      leadsGanhos={leadsGanhos}
      leadsPerdidos={leadsPerdidos}
      fullHeight
    >
      <div className="h-full flex flex-col">
        <LeadsKanban
          leads={filteredLeads}
          onCreateLead={handleCreateLead}
          onUpdateLead={handleUpdateLead}
          onMarkAsRead={markLeadAsRead}
          followUpCounts={followUpCounts}
        />
      </div>
    </MainLayout>
  );
}

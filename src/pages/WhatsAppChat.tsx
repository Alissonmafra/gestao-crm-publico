import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { useLeadConversations } from '@/hooks/useLeadConversations';
import { useLeadMessages } from '@/hooks/useLeadMessages';
import { useLeadNotifications } from '@/hooks/useLeadNotifications';
import { useFollowUpReminders } from '@/hooks/useFollowUpReminders';
import { usePipelineStages } from '@/hooks/usePipelineStages';
import { useIsMobile } from '@/hooks/use-mobile';
import { MainLayout } from '@/components/layout/MainLayout';
import { ConversationList } from '@/components/chat/ConversationList';
import { ChatWindow } from '@/components/chat/ChatWindow';
import { LeadFormDialog } from '@/components/leads/LeadFormDialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { Lead } from '@/types/lead';

export default function WhatsAppChat() {
  const [searchParams] = useSearchParams();
  const { currentAccountId, currentAccountName } = useCurrentAccount();
  const { permissions } = useStaffPermissions();
  const { conversations, loading: conversationsLoading, markAsRead, refetch: refetchConversations } = useLeadConversations(currentAccountId);
  const { stages } = usePipelineStages();
  const isMobile = useIsMobile();
  
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const appliedLeadIdRef = useRef<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const { messages, loading: messagesLoading, addOptimisticMessage, updateMessageStatus } = useLeadMessages(selectedLeadId);
  
  // Enable notifications
  useLeadNotifications(currentAccountId);
  useFollowUpReminders(currentAccountId);

  // Read leadId from URL and auto-select conversation (only once per URL change)
  useEffect(() => {
    const leadIdFromUrl = searchParams.get('leadId');
    if (leadIdFromUrl && leadIdFromUrl !== appliedLeadIdRef.current) {
      appliedLeadIdRef.current = leadIdFromUrl;
      setSelectedLeadId(leadIdFromUrl);
      
      const conv = conversations.find(c => c.id === leadIdFromUrl);
      if (conv?.has_unread_message) {
        markAsRead(leadIdFromUrl);
      }
    }
  }, [searchParams, conversations, markAsRead]);

  // Can send messages only if NOT agency staff
  const canSendMessages = !permissions.isAgencyStaff;

  // Get selected lead info
  const selectedLead = conversations.find(c => c.id === selectedLeadId) || null;

  // Handle conversation selection with optimistic read marking
  const handleSelectConversation = (leadId: string) => {
    setSelectedLeadId(leadId);
    
    // Mark as read immediately (optimistic)
    const conv = conversations.find(c => c.id === leadId);
    if (conv?.has_unread_message) {
      markAsRead(leadId);
    }
  };

  const handleSendMessage = async (message: string, options?: { isFollowUp?: boolean }) => {
    if (!selectedLeadId || !currentAccountId || !selectedLead) {
      toast.error('Erro ao enviar mensagem');
      return;
    }

    // 1. OTIMÍSTICO: Mensagem aparece NA HORA
    const tempId = addOptimisticMessage(message);

    try {
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'send_message',
          phone: selectedLead.telefone,
          text: message,
          leadId: selectedLeadId,
          accountId: currentAccountId,
          isFollowUp: options?.isFollowUp || false,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      // 2. Sucesso: atualiza status para "enviado"
      updateMessageStatus(tempId, 'sent');
    } catch (error: any) {
      console.error('Error sending message:', error);
      // 3. Erro: marca como falha
      updateMessageStatus(tempId, 'error');
      toast.error(error.message || 'Erro ao enviar mensagem');
    }
  };

  const handleSendAudio = async (audioBlob: Blob, options?: { isFollowUp?: boolean }) => {
    if (!selectedLeadId || !currentAccountId || !selectedLead) {
      toast.error('Erro ao enviar áudio');
      return;
    }

    // Converter blob para base64
    const reader = new FileReader();
    const base64Promise = new Promise<string>((resolve, reject) => {
      reader.onloadend = () => {
        const result = reader.result as string;
        // Remover prefixo "data:audio/...;base64,"
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
    });
    reader.readAsDataURL(audioBlob);
    
    // Mostrar mensagem otimística
    const tempId = addOptimisticMessage('🎵 Áudio');

    try {
      const audioBase64 = await base64Promise;
      
      const { data, error } = await supabase.functions.invoke('whatsapp-evolution', {
        body: {
          action: 'send_audio',
          phone: selectedLead.telefone,
          audioBase64,
          leadId: selectedLeadId,
          accountId: currentAccountId,
          isFollowUp: options?.isFollowUp || false,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      updateMessageStatus(tempId, 'sent');
    } catch (error: any) {
      console.error('Error sending audio:', error);
      updateMessageStatus(tempId, 'error');
      toast.error(error.message || 'Erro ao enviar áudio');
    }
  };

  // Handle stage change from chat
  const handleStageChange = async (newStageId: string) => {
    if (!selectedLeadId) return;
    
    const newStage = stages.find(s => s.id === newStageId);
    
    const { error } = await supabase
      .from('leads')
      .update({ 
        stage_id: newStageId,
        etapa_funil: newStage?.name || 'Novo Lead'
      })
      .eq('id', selectedLeadId);

    if (error) {
      toast.error('Erro ao atualizar etapa');
      return;
    }
    
    toast.success(`Lead movido para ${newStage?.name}`);
    refetchConversations();
  };

  // Handle lead edit save
  const handleSaveLead = async (leadData: Partial<Lead>) => {
    if (!selectedLeadId) return;
    
    const { interaction_count, id, data_criacao, has_unread_message, last_message_preview, ultima_interacao_at, ...cleanData } = leadData as any;
    
    const { error } = await supabase
      .from('leads')
      .update(cleanData)
      .eq('id', selectedLeadId);

    if (error) {
      toast.error('Erro ao salvar lead');
      throw error;
    }
    
    toast.success('Lead atualizado com sucesso!');
    refetchConversations();
  };

  const showListOnMobile = isMobile && !selectedLeadId;
  const showChatOnMobile = isMobile && !!selectedLeadId;
  const hideMobileChrome = showChatOnMobile;

  return (
    <MainLayout hideBottomNav={hideMobileChrome} hideHeader={hideMobileChrome}>
      <div className="flex flex-col h-[calc(100dvh-4rem)] md:h-[calc(100vh-4rem)]">
        {!hideMobileChrome && (
          <div className="border-b px-4 py-3 md:px-6 md:py-4">
            <h1 className="text-xl md:text-2xl font-bold">Chat WhatsApp</h1>
            <p className="text-sm text-muted-foreground">
              Conversas de {currentAccountName || 'sua conta'}
            </p>
          </div>
        )}

        <div className="flex-1 flex overflow-hidden">
          {/* Conversation List */}
          <div
            className={
              isMobile
                ? `${showListOnMobile ? 'flex' : 'hidden'} w-full border-r flex-shrink-0`
                : 'flex w-80 border-r flex-shrink-0'
            }
          >
            <div className="w-full">
              <ConversationList
                conversations={conversations}
                selectedId={selectedLeadId}
                onSelect={handleSelectConversation}
                loading={conversationsLoading}
              />
            </div>
          </div>

          {/* Chat Window */}
          <div
            className={
              isMobile
                ? `${showChatOnMobile ? 'flex' : 'hidden'} flex-1 min-w-0`
                : 'flex flex-1 min-w-0'
            }
          >
            <div className="w-full">
              <ChatWindow
                lead={selectedLead}
                messages={messages}
                loading={messagesLoading}
                canSend={canSendMessages}
                onSendMessage={handleSendMessage}
                onSendAudio={handleSendAudio}
                stages={stages}
                onStageChange={handleStageChange}
                onEditLead={() => setEditDialogOpen(true)}
                onBack={isMobile ? () => setSelectedLeadId(null) : undefined}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Lead Edit Dialog */}
      <LeadFormDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        lead={selectedLead as Lead | null}
        onSave={handleSaveLead}
      />
    </MainLayout>
  );
}

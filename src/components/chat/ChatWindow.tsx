import { useEffect, useRef } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MessageBubble } from './MessageBubble';
import { MessageInput } from './MessageInput';
import { Phone, User, MessageCircle, Edit, ExternalLink, ArrowLeft } from 'lucide-react';
import { format, isToday, isYesterday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { Message } from '@/hooks/useLeadMessages';
import type { PipelineStage } from '@/types/lead';
import { useLeadFollowUps } from '@/hooks/useLeadFollowUps';

// Normalizar telefone para formato internacional
const normalizePhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11) return `55${digits}`;
  if (digits.length === 13) return digits;
  return digits;
};

interface LeadInfo {
  id: string;
  nome: string;
  telefone: string;
  etapa_funil: string;
  stage_id?: string | null;
  ultima_interacao_at?: string | null;
}

// Formatar data/hora da última mensagem
const formatLastMessageTime = (dateStr: string | null | undefined) => {
  if (!dateStr) return null;
  
  const date = new Date(dateStr);
  const time = format(date, 'HH:mm', { locale: ptBR });
  
  if (isToday(date)) {
    return `Última mensagem às ${time}`;
  } else if (isYesterday(date)) {
    return `Ontem às ${time}`;
  } else {
    const formattedDate = format(date, 'dd/MM', { locale: ptBR });
    return `${formattedDate} às ${time}`;
  }
};

interface ChatWindowProps {
  lead: LeadInfo | null;
  messages: Message[];
  loading?: boolean;
  canSend: boolean;
  onSendMessage: (message: string, options?: { isFollowUp?: boolean }) => Promise<void>;
  onSendAudio?: (audioBlob: Blob, options?: { isFollowUp?: boolean }) => Promise<void>;
  stages?: PipelineStage[];
  onStageChange?: (stageId: string) => Promise<void>;
  onEditLead?: () => void;
  onBack?: () => void;
}

export function ChatWindow({ 
  lead, 
  messages, 
  loading,
  canSend,
  onSendMessage,
  onSendAudio,
  stages,
  onStageChange,
  onEditLead,
  onBack,
}: ChatWindowProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { count: followUpCount } = useLeadFollowUps(lead?.id);

  // Auto-scroll to bottom when messages change or conversation changes
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, lead?.id]);

  if (!lead) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
        <MessageCircle className="h-16 w-16 mb-4 opacity-20" />
        <p className="text-lg">Selecione uma conversa</p>
        <p className="text-sm">Escolha um lead na lista para ver as mensagens</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-3 p-3 md:p-4 border-b bg-muted/30">
        <div className="flex items-center gap-3 md:gap-4">
          {onBack && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onBack}
              className="md:hidden flex-shrink-0 -ml-1"
              title="Voltar"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            <User className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-medium truncate">{lead.nome}</h3>
            <a
              href={`https://wa.me/${normalizePhone(lead.telefone)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-sm text-primary hover:underline"
            >
              <Phone className="h-3 w-3" />
              <span className="truncate">{lead.telefone}</span>
              <ExternalLink className="h-3 w-3 flex-shrink-0" />
            </a>
            {lead.ultima_interacao_at && (
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {formatLastMessageTime(lead.ultima_interacao_at)}
              </p>
            )}
          </div>

          {onEditLead && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onEditLead}
              title="Editar lead"
              className="flex-shrink-0"
            >
              <Edit className="h-4 w-4" />
            </Button>
          )}

          {/* Stage Selector — desktop only here */}
          {stages && stages.length > 0 && onStageChange ? (
            <Select value={lead.stage_id || ''} onValueChange={onStageChange}>
              <SelectTrigger className="hidden md:flex w-[180px]">
                <SelectValue placeholder="Etapa do funil" />
              </SelectTrigger>
              <SelectContent>
                {stages.map((stage) => (
                  <SelectItem key={stage.id} value={stage.id}>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full flex-shrink-0"
                        style={{ backgroundColor: stage.color || '#6366f1' }}
                      />
                      <span>{stage.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Badge variant="secondary" className="hidden md:inline-flex">{lead.etapa_funil}</Badge>
          )}

          {followUpCount !== null && followUpCount > 0 && (
            <Badge variant="outline" className="text-xs hidden md:inline-flex">
              Follow-ups: {followUpCount}
            </Badge>
          )}
        </div>

        {/* Stage selector + follow-up — mobile only, full width row */}
        <div className="flex items-center gap-2 md:hidden">
          {stages && stages.length > 0 && onStageChange ? (
            <Select value={lead.stage_id || ''} onValueChange={onStageChange}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Etapa do funil" />
              </SelectTrigger>
              <SelectContent>
                {stages.map((stage) => (
                  <SelectItem key={stage.id} value={stage.id}>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full flex-shrink-0"
                        style={{ backgroundColor: stage.color || '#6366f1' }}
                      />
                      <span>{stage.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Badge variant="secondary">{lead.etapa_funil}</Badge>
          )}
          {followUpCount !== null && followUpCount > 0 && (
            <Badge variant="outline" className="text-xs flex-shrink-0">
              FUP: {followUpCount}
            </Badge>
          )}
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 min-w-0 [&>[data-radix-scroll-area-viewport]>div]:!block [&>[data-radix-scroll-area-viewport]>div]:!w-full [&>[data-radix-scroll-area-viewport]>div]:!min-w-0">
        <div className="p-4">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <MessageCircle className="h-12 w-12 mb-4 opacity-20" />
            <p>Nenhuma mensagem ainda</p>
          </div>
        ) : (
          <div className="space-y-1">
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg.message || ''}
                direction={(msg.direction as 'in' | 'out') || 'in'}
                timestamp={msg.created_at}
                pushName={msg.push_name}
                mediaType={msg.media_type}
                mediaUrl={msg.media_url}
                mediaDuration={msg.media_duration}
                mediaFilename={msg.media_filename}
                status={msg.status}
                interactionId={msg.id}
              />
            ))}
            {/* Sentinel for auto-scroll */}
            <div ref={messagesEndRef} />
          </div>
        )}
        </div>
      </ScrollArea>

      {/* Input or View-only notice */}
      {canSend ? (
        <MessageInput 
          onSend={(msg, opts) => onSendMessage(msg, opts)} 
          onSendAudio={onSendAudio ? (blob, opts) => onSendAudio(blob, opts) : undefined} 
        />
      ) : (
        <div className="p-4 border-t bg-muted/30 text-center text-muted-foreground">
          <p className="text-sm">Modo visualização — apenas clientes podem enviar mensagens</p>
        </div>
      )}
    </div>
  );
}

import { useDraggable } from '@dnd-kit/core';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Edit, StickyNote, AlertCircle, Calendar, MessageCircle, PhoneForwarded, ArrowLeftRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Lead } from '@/types/lead';
import { Profile } from '@/types/lead';
import { getFollowUpStatus, getFollowUpDaysOverdue, followUpHasSpecificTime } from '@/lib/utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { LeadSourceBadge } from './LeadSourceBadge';

interface DraggableLeadCardProps {
  lead: Lead;
  users: Profile[];
  onEdit: (lead: Lead) => void;
  onOpenNotes: (lead: Lead) => void;
  onMarkAsRead?: (leadId: string) => Promise<void>;
  onTransfer?: (lead: Lead) => void;
  followUpCount?: number;
}

export function DraggableLeadCard({ lead, users, onEdit, onOpenNotes, onMarkAsRead, onTransfer, followUpCount = 0 }: DraggableLeadCardProps) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
  });

  // Normalizar telefone para formato internacional
  const normalizePhone = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 11) return `55${digits}`;
    if (digits.length === 13) return digits;
    return digits;
  };

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        opacity: isDragging ? 0.5 : 1,
      }
    : undefined;

  const followUpStatus = getFollowUpStatus(lead.follow_up_date);
  const isOverdue = followUpStatus === 'overdue';
  const daysOverdue = isOverdue && lead.follow_up_date ? getFollowUpDaysOverdue(lead.follow_up_date) : 0;
  const followUpHasTime = lead.follow_up_date ? followUpHasSpecificTime(lead.follow_up_date) : false;
  const followUpTime = lead.follow_up_date ? format(new Date(lead.follow_up_date), 'HH:mm') : '';

  return (
    <Card
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={cn(
        "cursor-move hover:shadow-md transition-shadow touch-none",
        isOverdue && 'border-destructive border-2 bg-destructive/5',
        lead.has_unread_message && !isOverdue && 'border-green-500 border-2 bg-green-50 dark:bg-green-950/20'
      )}
    >
      <CardContent className="p-3 space-y-2">
        {lead.has_unread_message && (
          <Badge className="bg-green-500 hover:bg-green-600 text-white text-xs gap-1 mb-1">
            <MessageCircle className="h-3 w-3" />
            Nova mensagem
          </Badge>
        )}

        <h4 className="font-semibold text-sm">{lead.nome}</h4>
        
        {lead.has_unread_message && lead.last_message_preview && (
          <p className="text-xs text-muted-foreground italic truncate">
            "{lead.last_message_preview}"
          </p>
        )}
        
        <LeadSourceBadge source={lead.lead_source} />
        
        {lead.nicho && (
          <Badge variant="outline" className="text-xs bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-purple-300">
            {lead.nicho}
          </Badge>
        )}
        
        <a 
          href={`https://wa.me/${normalizePhone(lead.telefone)}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-xs text-primary hover:underline flex items-center gap-1"
        >
          📞 {lead.telefone}
        </a>
        
        {lead.interesse && (
          <p className="text-xs text-muted-foreground">{lead.interesse}</p>
        )}
        
        {(lead.cidade || lead.uf) && (
          <p className="text-xs text-muted-foreground">
            {lead.cidade && lead.uf ? `${lead.cidade}/${lead.uf}` : lead.cidade || lead.uf}
          </p>
        )}
        
        {lead.valor && (
          <p className="text-xs font-semibold text-green-600">
            R$ {lead.valor.toFixed(2)}
          </p>
        )}
        
        {lead.assigned_to && (
          <p className="text-xs text-muted-foreground mt-1">
            👤 {users.find((u) => u.id === lead.assigned_to)?.full_name ||
              users.find((u) => u.id === lead.assigned_to)?.email}
          </p>
        )}
        
        <Badge variant="outline" className={cn(
          "text-xs gap-1",
          followUpCount > 0 ? "bg-primary/10 text-primary border-primary/30" : "text-muted-foreground"
        )}>
          <PhoneForwarded className="h-3 w-3" />
          FUP {followUpCount}
        </Badge>
        
        {lead.follow_up_date && (
          <div className="mt-2">
            {isOverdue ? (
              <Badge variant="destructive" className="text-xs gap-1 w-full justify-center">
                <AlertCircle className="h-3 w-3" />
                {daysOverdue > 0
                  ? `Vencido há ${daysOverdue} ${daysOverdue === 1 ? 'dia' : 'dias'}`
                  : followUpHasTime
                  ? `Atrasado — era às ${followUpTime}`
                  : 'Vencido hoje'}
              </Badge>
            ) : followUpStatus === 'today' ? (
              <Badge className="text-xs gap-1 w-full justify-center bg-orange-500 hover:bg-orange-600">
                <Calendar className="h-3 w-3" />
                {followUpHasTime ? `Retornar hoje às ${followUpTime}` : 'Follow-up hoje'}
              </Badge>
            ) : (
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {format(new Date(lead.follow_up_date), "dd/MM/yyyy", { locale: ptBR })}
                {followUpHasTime ? ` às ${followUpTime}` : ''}
              </p>
            )}
          </div>
        )}
        
        <div className="flex gap-1 pt-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={async (e) => {
              e.stopPropagation();
              if (onMarkAsRead) await onMarkAsRead(lead.id);
              navigate(`/whatsapp-chat?leadId=${lead.id}`);
            }}
            title="Responder pelo CRM"
          >
            <MessageCircle className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(lead);
            }}
          >
            <Edit className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={(e) => {
              e.stopPropagation();
              onOpenNotes(lead);
            }}
          >
            <StickyNote className="h-3 w-3" />
          </Button>
          {onTransfer && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Transferir para outro funil"
              onClick={(e) => {
                e.stopPropagation();
                onTransfer(lead);
              }}
            >
              <ArrowLeftRight className="h-3 w-3" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

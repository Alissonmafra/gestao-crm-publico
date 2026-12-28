import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { MediaMessage } from './MediaMessage';
import { Clock, Check, AlertCircle, Phone, PhoneMissed, PhoneIncoming } from 'lucide-react';

interface MessageBubbleProps {
  message: string;
  direction: 'in' | 'out';
  timestamp: string;
  pushName?: string | null;
  mediaType?: string | null;
  mediaUrl?: string | null;
  mediaDuration?: number | null;
  mediaFilename?: string | null;
  status?: 'sending' | 'sent' | 'error';
  interactionId?: string;
}

export function MessageBubble({ 
  message, 
  direction, 
  timestamp, 
  pushName,
  mediaType,
  mediaUrl,
  mediaDuration,
  mediaFilename,
  status,
  interactionId
}: MessageBubbleProps) {
  const isOutgoing = direction === 'out';
  
  return (
    <div className={cn(
      "flex w-full mb-2 min-w-0",
      isOutgoing ? "justify-end" : "justify-start"
    )}>
      <div className={cn(
        "max-w-[75%] rounded-lg px-4 py-2 shadow-sm overflow-hidden",
        isOutgoing 
          ? "bg-primary text-primary-foreground rounded-br-none" 
          : "bg-muted rounded-bl-none"
      )}>
        {!isOutgoing && pushName && (
          <p className="text-xs font-medium text-muted-foreground mb-1">
            {pushName}
          </p>
        )}
        {/* Render call events with icon */}
        {mediaType === 'call' && (
          <div className="flex items-center gap-2 py-1">
            {message.includes('perdida') ? (
              <PhoneMissed className="h-4 w-4 text-red-400" />
            ) : message.includes('recebida') ? (
              <PhoneIncoming className="h-4 w-4 text-amber-400" />
            ) : (
              <Phone className="h-4 w-4" />
            )}
            <span className="text-sm">{message}</span>
          </div>
        )}
        {/* Render media messages */}
        {mediaType && mediaType !== 'call' && (
          <MediaMessage 
            type={mediaType}
            url={mediaUrl}
            duration={mediaDuration} 
            filename={mediaFilename}
            isOutgoing={isOutgoing}
            interactionId={interactionId}
          />
        )}
        {/* Hide text for media messages that already have visual representation */}
        {(!mediaType || !['audio', 'image', 'video', 'call'].includes(mediaType)) && message && (
          <p className="text-sm whitespace-pre-wrap break-words">{message}</p>
        )}
        <div className={cn(
          "flex items-center gap-1 mt-1",
          isOutgoing ? "justify-end" : "justify-start"
        )}>
          <span className={cn(
            "text-xs",
            isOutgoing ? "text-primary-foreground/70" : "text-muted-foreground"
          )}>
            {format(new Date(timestamp), "HH:mm", { locale: ptBR })}
          </span>
          {isOutgoing && status === 'sending' && (
            <Clock className={cn(
              "h-3 w-3 animate-pulse",
              isOutgoing ? "text-primary-foreground/70" : "text-muted-foreground"
            )} />
          )}
          {isOutgoing && status === 'sent' && (
            <Check className={cn(
              "h-3 w-3",
              isOutgoing ? "text-primary-foreground/70" : "text-muted-foreground"
            )} />
          )}
          {isOutgoing && status === 'error' && (
            <AlertCircle className="h-3 w-3 text-red-300" />
          )}
        </div>
      </div>
    </div>
  );
}

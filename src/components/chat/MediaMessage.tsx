import { Image, Video, FileText, Smile } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AudioMessage } from './AudioMessage';

interface MediaMessageProps {
  type: string;
  url?: string | null;
  duration?: number | null;
  filename?: string | null;
  isOutgoing?: boolean;
  interactionId?: string;
}

export function MediaMessage({ type, url, duration, filename, isOutgoing, interactionId }: MediaMessageProps) {
  const iconClass = cn(
    "h-4 w-4",
    isOutgoing ? "text-primary-foreground/70" : "text-muted-foreground"
  );
  
  const textClass = cn(
    "text-xs",
    isOutgoing ? "text-primary-foreground/70" : "text-muted-foreground"
  );

  if (type === 'audio') {
    return (
      <AudioMessage 
        src={url || ''} 
        initialDuration={duration ?? undefined}
        isOutgoing={isOutgoing}
        interactionId={interactionId}
      />
    );
  }

  if (type === 'image') {
    return (
      <div className="flex flex-col gap-2 py-1">
        <div className="flex items-center gap-2">
          <Image className={iconClass} />
          <span className={textClass}>Imagem</span>
        </div>
        {url && (
          <img 
            src={url} 
            alt="Imagem compartilhada" 
            className="max-w-[250px] max-h-[200px] rounded object-cover"
            loading="lazy"
          />
        )}
      </div>
    );
  }

  if (type === 'video') {
    return (
      <div className="flex flex-col gap-2 py-1">
        <div className="flex items-center gap-2">
          <Video className={iconClass} />
          <span className={textClass}>
            {duration ? `Vídeo (${duration}s)` : 'Vídeo'}
          </span>
        </div>
        {url && (
          <video 
            controls 
            src={url} 
            className="max-w-[250px] max-h-[200px] rounded"
            preload="metadata"
          />
        )}
      </div>
    );
  }

  if (type === 'document') {
    return (
      <div className="flex items-center gap-2 py-1">
        <FileText className={iconClass} />
        {url ? (
          <a 
            href={url} 
            target="_blank" 
            rel="noopener noreferrer"
            className={cn(textClass, "underline hover:no-underline")}
          >
            {filename || 'Documento'}
          </a>
        ) : (
          <span className={textClass}>
            {filename || 'Documento'}
          </span>
        )}
      </div>
    );
  }

  if (type === 'sticker') {
    return (
      <div className="flex items-center gap-2 py-1">
        <Smile className={iconClass} />
        <span className={textClass}>Sticker</span>
      </div>
    );
  }

  return null;
}

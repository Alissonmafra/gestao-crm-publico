import { useRef, useState, useEffect, useCallback } from 'react';
import { Play, Pause, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';

interface AudioMessageProps {
  src: string;
  initialDuration?: number;
  isOutgoing?: boolean;
  interactionId?: string;
}

type AudioStatus = 'loading' | 'ready' | 'expired' | 'error' | 'fetching';

export function AudioMessage({ src, initialDuration, isOutgoing, interactionId }: AudioMessageProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const hasTriedFallbackRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialDuration ?? 0);
  const [status, setStatus] = useState<AudioStatus>('loading');
  const [audioSrc, setAudioSrc] = useState<string>(src);

  // URL temporária expirada do WhatsApp
  const isExpiredWhatsAppUrl = (url: string) =>
    url.includes('mmg.whatsapp.net') || url.includes('web.whatsapp.net');

  // Fallback: buscar o áudio na Edge Function
  const fetchMediaViaEdgeFunction = useCallback(async () => {
    if (!interactionId) {
      console.log('[AudioMessage] Sem interactionId para fallback');
      setStatus('expired');
      return;
    }

    console.log('[AudioMessage] Tentando recuperar via Edge Function:', interactionId);
    setStatus('fetching');

    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/whatsapp-media-viewer?interaction_id=${interactionId}`,
        {
          headers: {
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            Accept: 'audio/*,application/octet-stream',
          },
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        const errorData = (() => {
          try {
            return errorText ? JSON.parse(errorText) : {};
          } catch {
            return { error: errorText };
          }
        })();
        console.error('[AudioMessage] ❌ Edge Function retornou erro:', {
          httpStatus: response.status,
          interactionId,
          errorPayload: errorData,
        });

        const ed = errorData as Record<string, unknown>;
        if (ed.expired || ed.legacy_encrypted) {
          setStatus('expired');
        } else {
          setStatus('error');
        }
        return;
      }

      const responseContentType = response.headers.get('content-type') || 'audio/ogg';
      console.log('[AudioMessage] Resposta da Edge Function:', {
        contentType: responseContentType,
        contentLength: response.headers.get('content-length'),
      });

      if (!responseContentType.includes('application/json')) {
        const blob = await response.blob();
        if (!blob.size) {
          console.error('[AudioMessage] Blob de áudio vazio retornado pela Edge Function');
          setStatus('error');
          return;
        }

        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
        }

        const audioType = responseContentType.split(';')[0].trim() || blob.type || 'audio/ogg';
        const playableBlob = blob.type === audioType ? blob : new Blob([blob], { type: audioType });
        const objectUrl = URL.createObjectURL(playableBlob);
        objectUrlRef.current = objectUrl;

        console.log('[AudioMessage] Blob URL criado:', { bytes: playableBlob.size, type: playableBlob.type });
        setAudioSrc(objectUrl);
        setStatus('loading');
        return;
      }

      const result = await response.json() as Record<string, unknown>;

      // Aceita dois formatos:
      // 1) { success: true, dataUrl: "data:audio/ogg;base64,AAAA" }
      // 2) { success: true, base64: "AAAA", mimeType: "audio/ogg" }
      if (!result.success) {
        setStatus('error');
        return;
      }

      let dataUrl: string | null = null;

      if (result.dataUrl && typeof result.dataUrl === 'string') {
        dataUrl = result.dataUrl;
      } else if (result.base64 && typeof result.base64 === 'string') {
        const mime = (result.mimeType as string) || 'audio/ogg';
        dataUrl = `data:${mime};base64,${result.base64}`;
      }

      if (!dataUrl) {
        console.error('[AudioMessage] Nenhum dataUrl/base64 válido na resposta');
        setStatus('error');
        return;
      }

      console.log('[AudioMessage] dataUrl prefix:', dataUrl.slice(0, 50));
      setAudioSrc(dataUrl);
      setStatus('loading'); // deixa o <audio> recarregar
    } catch (err) {
      console.error('[AudioMessage] Erro ao chamar Edge Function:', err);
      setStatus('error');
    }
  }, [interactionId]);

  // Decide se usa fallback ou a URL original
  useEffect(() => {
    console.log('[AudioMessage] Verificando URL inicial:', src?.substring(0, 80));
    hasTriedFallbackRef.current = false;

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    if (!src) {
      setStatus('expired');
      return;
    }

    if (isExpiredWhatsAppUrl(src)) {
      console.log('[AudioMessage] URL do WhatsApp (expirada) - usando fallback');
      fetchMediaViaEdgeFunction();
      return;
    }

    // URL já deve ser do Supabase ou algum lugar estável
    setAudioSrc(src);
    setStatus('loading');

    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [src, interactionId, fetchMediaViaEdgeFunction]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const formatTime = (seconds: number) => {
    const s = Math.floor(seconds % 60)
      .toString()
      .padStart(2, '0');
    const m = Math.floor(seconds / 60);
    return `${m}:${s}`;
  };

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        // Apenas loga, não marca como erro - o onError do <audio> decide
        console.error('[AudioMessage] Erro ao chamar play():', err);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleCanPlay = () => {
    console.log('[AudioMessage] Áudio pronto para reprodução, src:', audioSrc.substring(0, 50));
    setStatus('ready');
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current && !initialDuration) {
      const audioDuration = audioRef.current.duration;
      if (isFinite(audioDuration)) {
        setDuration(Math.round(audioDuration));
      }
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleError = (e: React.SyntheticEvent<HTMLAudioElement>) => {
    const audio = e.currentTarget;
    const error = audio.error;
    console.error('[AudioMessage] onError do <audio>', {
      code: error?.code,
      message: error?.message,
      src: audioSrc.substring(0, 80),
    });

    // Sempre tenta o proxy quando a fonte ainda é uma URL externa.
    // Isso cobre URLs do WhatsApp expiradas E URLs do Storage que falham
    // por questão de codec/Content-Type (ex: "audio/ogg; codecs=opus" rejeitado
    // por alguns navegadores). O proxy normaliza o mime e devolve um data URL.
    if (!audioSrc.startsWith('data:') && !audioSrc.startsWith('blob:') && interactionId && !hasTriedFallbackRef.current) {
      console.log('[AudioMessage] Erro ao carregar áudio, tentando fallback via Edge Function');
      hasTriedFallbackRef.current = true;
      fetchMediaViaEdgeFunction();
      return;
    }

    setStatus('error');
  };

  const progress = duration ? (currentTime / duration) * 100 : 0;

  const iconClass = cn(
    'h-4 w-4',
    isOutgoing ? 'text-primary-foreground/70' : 'text-muted-foreground'
  );

  const textClass = cn(
    'text-xs',
    isOutgoing ? 'text-primary-foreground/70' : 'text-muted-foreground'
  );

  // Estados especiais
  if (status === 'fetching') {
    return (
      <div className="flex items-center gap-2 py-1">
        <Mic className={cn(iconClass, 'animate-pulse')} />
        <span className={textClass}>Recuperando áudio...</span>
      </div>
    );
  }

  if (status === 'expired') {
    return (
      <div className="flex items-center gap-2 py-1">
        <Mic className={iconClass} />
        <span className={cn(textClass, 'italic')}>
          Áudio expirado {initialDuration ? `(${initialDuration}s)` : ''}
        </span>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="flex items-center gap-2 py-1">
        <Mic className={cn(iconClass, 'animate-pulse')} />
        <span className={textClass}>Carregando áudio...</span>
        {/* Hidden audio element to trigger loading */}
        <audio
          ref={audioRef}
          src={audioSrc}
          onCanPlay={handleCanPlay}
          onLoadedMetadata={handleLoadedMetadata}
          onError={handleError}
          preload="metadata"
          className="hidden"
        />
      </div>
    );
  }

  const showError = status === 'error';

  // Player principal (ready ou error)
  return (
    <div className="flex items-center gap-3 py-1 min-w-[200px]">
      {/* Play/Pause Button */}
      <Button
        variant="ghost"
        size="icon"
        className={cn(
          'h-8 w-8 rounded-full flex-shrink-0',
          isOutgoing
            ? 'bg-primary-foreground/20 hover:bg-primary-foreground/30 text-primary-foreground'
            : 'bg-primary/10 hover:bg-primary/20 text-primary'
        )}
        onClick={handleTogglePlay}
        disabled={showError}
      >
        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
      </Button>

      {/* Progress Bar + Time + Error */}
      <div className="flex-1 flex flex-col gap-1">
        <Progress
          value={progress}
          className={cn('h-1.5', isOutgoing ? "[&>div]:bg-primary-foreground/70" : '')}
        />
        <div className="flex justify-between">
          <span className={textClass}>{formatTime(currentTime)}</span>
          <span className={textClass}>{formatTime(duration)}</span>
        </div>
        {showError && (
          <span className={cn(textClass, 'text-[10px] text-destructive')}>
            Áudio indisponível (mensagem antiga)
          </span>
        )}
      </div>

      {/* Hidden audio element */}
      <audio
        ref={audioRef}
        src={audioSrc}
        onCanPlay={handleCanPlay}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={handleError}
        preload="metadata"
      />
    </div>
  );
}

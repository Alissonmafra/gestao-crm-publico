import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Mic, Square, Loader2, Trash2, Send, Play, Pause } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Progress } from '@/components/ui/progress';

interface AudioRecorderProps {
  onRecordingComplete: (audioBlob: Blob) => Promise<void>;
  disabled?: boolean;
  onPreviewChange?: (inPreview: boolean) => void;
}

type RecorderState = 'idle' | 'recording' | 'preview';

export function AudioRecorder({ onRecordingComplete, disabled, onPreviewChange }: AudioRecorderProps) {
  const [state, setState] = useState<RecorderState>('idle');
  const [isSending, setIsSending] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  // Preview state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    onPreviewChange?.(state === 'preview');
  }, [state, onPreviewChange]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const cleanupPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setPreviewBlob(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4',
      });

      mediaRecorderRef.current = mediaRecorder;
      chunksRef.current = [];
      setRecordingTime(0);

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: mimeType });
        stream.getTracks().forEach((track) => track.stop());

        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        const url = URL.createObjectURL(audioBlob);
        previewUrlRef.current = url;
        setPreviewBlob(audioBlob);
        setPreviewUrl(url);
        setDuration(recordingTimeRef.current);
        setState('preview');
      };

      mediaRecorder.start();
      setState('recording');

      timerRef.current = setInterval(() => {
        setRecordingTime((prev) => {
          const next = prev + 1;
          recordingTimeRef.current = next;
          return next;
        });
      }, 1000);
    } catch (err) {
      console.error('Erro ao acessar microfone:', err);
    }
  };

  const recordingTimeRef = useRef(0);

  const stopRecording = () => {
    if (mediaRecorderRef.current && state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    cleanupPreview();
    setRecordingTime(0);
    recordingTimeRef.current = 0;
    setState('idle');
  };

  const sendPreview = async () => {
    if (!previewBlob) return;
    setIsSending(true);
    try {
      await onRecordingComplete(previewBlob);
      cleanupPreview();
      setRecordingTime(0);
      recordingTimeRef.current = 0;
      setState('idle');
    } finally {
      setIsSending(false);
    }
  };

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        console.error('Erro ao reproduzir preview:', err);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Preview UI
  if (state === 'preview') {
    const progress = duration ? (currentTime / duration) * 100 : 0;
    return (
      <div className="flex items-center gap-2 flex-1 px-2 py-1 rounded-md border bg-muted/40">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={cancelPreview}
          disabled={isSending}
          className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
          title="Descartar áudio"
        >
          <Trash2 className="h-4 w-4" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={togglePlay}
          disabled={isSending}
          className="h-8 w-8 rounded-full bg-primary/10 hover:bg-primary/20 text-primary shrink-0"
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </Button>

        <div className="flex-1 flex flex-col gap-1 min-w-0">
          <Progress value={progress} className="h-1.5" />
          <div className="flex justify-between">
            <span className="text-xs text-muted-foreground">{formatTime(currentTime)}</span>
            <span className="text-xs text-muted-foreground">{formatTime(duration)}</span>
          </div>
        </div>

        <Button
          type="button"
          size="icon"
          onClick={sendPreview}
          disabled={isSending}
          className="shrink-0"
          title="Enviar áudio"
        >
          {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>

        {previewUrl && (
          <audio
            ref={audioRef}
            src={previewUrl}
            onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
            onLoadedMetadata={() => {
              if (audioRef.current && isFinite(audioRef.current.duration)) {
                setDuration(Math.round(audioRef.current.duration));
              }
            }}
            onEnded={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            preload="metadata"
            className="hidden"
          />
        )}
      </div>
    );
  }

  // Idle / recording UI
  return (
    <div className="flex items-center gap-2">
      {state === 'recording' && (
        <span className="text-xs text-destructive animate-pulse">
          ● {formatTime(recordingTime)}
        </span>
      )}
      <Button
        type="button"
        variant={state === 'recording' ? 'destructive' : 'ghost'}
        size="icon"
        onClick={state === 'recording' ? stopRecording : startRecording}
        disabled={disabled || isSending}
        className={cn(state === 'recording' && 'animate-pulse')}
        title={state === 'recording' ? 'Parar gravação' : 'Gravar áudio'}
      >
        {state === 'recording' ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      </Button>
    </div>
  );
}

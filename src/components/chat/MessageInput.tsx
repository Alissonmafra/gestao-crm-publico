import { useState, useRef, KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Send, Loader2 } from 'lucide-react';
import { AudioRecorder } from './AudioRecorder';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

interface MessageInputProps {
  onSend: (message: string, options?: { isFollowUp?: boolean }) => Promise<void>;
  onSendAudio?: (audioBlob: Blob, options?: { isFollowUp?: boolean }) => Promise<void>;
  disabled?: boolean;
}

export function MessageInput({ onSend, onSendAudio, disabled }: MessageInputProps) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [isFollowUp, setIsFollowUp] = useState(false);
  const [audioPreviewActive, setAudioPreviewActive] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = async () => {
    const trimmed = message.trim();
    if (!trimmed || sending) return;

    setSending(true);
    try {
      await onSend(trimmed, { isFollowUp });
      setMessage('');
      setIsFollowUp(false);
      textareaRef.current?.focus();
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSendAudio = async (blob: Blob) => {
    if (!onSendAudio) return;
    setSending(true);
    try {
      await onSendAudio(blob, { isFollowUp });
      setIsFollowUp(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="p-4 border-t bg-background space-y-2">
      <div className="flex items-end gap-2">
        {onSendAudio && (
          <AudioRecorder
            onRecordingComplete={handleSendAudio}
            disabled={disabled || sending}
            onPreviewChange={setAudioPreviewActive}
          />
        )}
        {!audioPreviewActive && (
          <>
            <Textarea
              ref={textareaRef}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Digite sua mensagem..."
              disabled={disabled || sending}
              className="min-h-[44px] max-h-32 resize-none"
              rows={1}
            />
            <Button
              onClick={handleSend}
              disabled={!message.trim() || sending || disabled}
              size="icon"
              className="shrink-0"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 pl-9">
        <Checkbox
          id="followup"
          checked={isFollowUp}
          onCheckedChange={(v) => setIsFollowUp(Boolean(v))}
        />
        <Label htmlFor="followup" className="text-xs text-muted-foreground cursor-pointer">
          Marcar como follow-up
        </Label>
      </div>
    </div>
  );
}

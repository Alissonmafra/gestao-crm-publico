import { useState } from 'react';
import { usePostComments } from '@/hooks/usePostComments';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Send } from 'lucide-react';

interface CommentInputProps {
  postId: string;
}

export function CommentInput({ postId }: CommentInputProps) {
  const [message, setMessage] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { createComment } = usePostComments(postId);
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!message.trim() || !user) return;

    setSubmitting(true);
    try {
      await createComment({
        post_id: postId,
        author_id: user.id,
        author_role: isAdmin ? 'agencia' : 'cliente',
        message: message.trim(),
        is_internal: isInternal,
      });
      setMessage('');
      setIsInternal(false);
    } catch (error) {
      console.error('Erro ao enviar comentário:', error);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <Textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Adicione um comentário..."
        className="min-h-[80px] resize-none"
        disabled={submitting}
      />

      <div className="flex items-center justify-between">
        {isAdmin && (
          <div className="flex items-center space-x-2">
            <Checkbox
              id="internal"
              checked={isInternal}
              onCheckedChange={(checked) => setIsInternal(checked as boolean)}
              disabled={submitting}
            />
            <Label
              htmlFor="internal"
              className="text-sm font-normal cursor-pointer text-muted-foreground"
            >
              🔒 Comentário interno (apenas equipe)
            </Label>
          </div>
        )}

        <Button
          type="submit"
          disabled={!message.trim() || submitting}
          className="ml-auto gap-2"
          size="sm"
        >
          <Send className="h-4 w-4" />
          {submitting ? 'Enviando...' : 'Enviar'}
        </Button>
      </div>
    </form>
  );
}

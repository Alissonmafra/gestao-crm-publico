import { usePostComments } from '@/hooks/usePostComments';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';

interface PostCommentsProps {
  postId: string;
}

export function PostComments({ postId }: PostCommentsProps) {
  const { comments, loading, deleteComment } = usePostComments(postId);
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin();

  const handleDelete = async (commentId: string) => {
    if (confirm('Deseja realmente deletar este comentário?')) {
      await deleteComment(commentId);
    }
  };

  if (loading) {
    return <div className="text-sm text-muted-foreground">Carregando comentários...</div>;
  }

  if (comments.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <p>Nenhum comentário ainda.</p>
        <p className="text-sm mt-1">Seja o primeiro a comentar!</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {comments.map((comment) => {
        const isOwnComment = user?.id === comment.author_id;
        const canDelete = isOwnComment || isAdmin;
        const initials = comment.author?.full_name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .substring(0, 2) || '??';

        return (
          <div
            key={comment.id}
            className="flex gap-3 p-3 rounded-lg border border-border bg-card/50 animate-fade-in"
          >
            <Avatar className="h-8 w-8">
              <AvatarFallback className="text-xs bg-primary/10 text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-sm">
                  {comment.author?.full_name || 'Usuário'}
                </span>
                <Badge
                  variant="outline"
                  className={
                    comment.author_role === 'agencia'
                      ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20'
                      : 'bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/20'
                  }
                >
                  {comment.author_role === 'agencia' ? '👔 Equipe' : '👤 Cliente'}
                </Badge>
                {comment.is_internal && (
                  <Badge variant="outline" className="bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20">
                    🔒 Interno
                  </Badge>
                )}
                <span className="text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(comment.created_at), {
                    addSuffix: true,
                    locale: ptBR,
                  })}
                </span>
              </div>

              <p className="text-sm whitespace-pre-wrap break-words">{comment.message}</p>
            </div>

            {canDelete && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                onClick={() => handleDelete(comment.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}

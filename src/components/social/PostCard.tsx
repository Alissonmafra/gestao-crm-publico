import { StatusBadge } from './StatusBadge';
import type { SocialPost } from '@/types/social';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface PostCardProps {
  post: SocialPost;
  onClick: () => void;
}

export function PostCard({ post, onClick }: PostCardProps) {
  return (
    <div
      onClick={onClick}
      className="group p-3 mb-2 rounded-lg border border-border bg-card hover:bg-accent/50 cursor-pointer transition-all duration-200 hover:shadow-md animate-fade-in select-text"
    >
      {/* Título em destaque no topo */}
      <h4 className="text-sm font-medium line-clamp-2 mb-2 group-hover:text-primary transition-colors">
        {post.title || 'Sem título'}
      </h4>
      
      {/* Status badge */}
      <div className="mb-2">
        <StatusBadge status={post.status} />
      </div>
      
      {/* Canal e formato */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
        <span className="px-2 py-0.5 rounded bg-muted/50 font-medium">
          {post.channel}
        </span>
        {post.format && (
          <span className="px-2 py-0.5 rounded bg-muted/30">
            {post.format}
          </span>
        )}
      </div>
      
      {/* Horário e responsável */}
      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
        {post.publish_time && (
          <span>🕐 {post.publish_time.substring(0, 5)}</span>
        )}
        {post.responsible && (
          <span className="flex items-center gap-1">
            👤 {post.responsible.full_name}
          </span>
        )}
      </div>
    </div>
  );
}

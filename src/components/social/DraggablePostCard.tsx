import { useDraggable } from '@dnd-kit/core';
import { GripVertical } from 'lucide-react';
import { PostCard } from './PostCard';
import type { SocialPost } from '@/types/social';

interface DraggablePostCardProps {
  post: SocialPost;
  onClick: () => void;
  canDrag: boolean;
}

export function DraggablePostCard({ post, onClick, canDrag }: DraggablePostCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: post.id,
    data: { date: post.publish_date, post },
    disabled: !canDrag,
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 100 : 'auto',
      }
    : undefined;

  return (
    <div 
      ref={setNodeRef} 
      style={style}
      className="relative group"
    >
      {/* Alça de arraste - só aparece para quem pode arrastar */}
      {canDrag && (
        <div
          {...listeners}
          {...attributes}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-1 top-1 z-10 p-1 rounded bg-muted/80 
                     opacity-0 group-hover:opacity-100 transition-opacity
                     cursor-grab active:cursor-grabbing hover:bg-muted"
          title="Arraste para mover"
        >
          <GripVertical className="h-3 w-3 text-muted-foreground" />
        </div>
      )}
      
      {/* Card clicável - abre o modal */}
      <PostCard post={post} onClick={onClick} />
    </div>
  );
}

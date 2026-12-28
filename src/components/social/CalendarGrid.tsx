import { useState } from 'react';
import { 
  DndContext, 
  DragEndEvent, 
  DragStartEvent, 
  DragOverlay, 
  closestCenter,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { DraggablePostCard } from './DraggablePostCard';
import { DroppableCalendarDay } from './DroppableCalendarDay';
import { DayPostsOverflow } from './DayPostsOverflow';
import { PostCard } from './PostCard';
import { useCanEditSocialPost } from '@/hooks/useCanEditSocialPost';
import type { SocialPost } from '@/types/social';
import { 
  startOfMonth, 
  endOfMonth, 
  eachDayOfInterval, 
  format, 
  startOfWeek,
  endOfWeek,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface CalendarGridProps {
  month: Date;
  posts: SocialPost[];
  onPostClick: (post: SocialPost) => void;
  onPostMove?: (postId: string, newDate: string) => Promise<void>;
}

export function CalendarGrid({ month, posts, onPostClick, onPostMove }: CalendarGridProps) {
  const { canEdit } = useCanEditSocialPost();
  const [activePost, setActivePost] = useState<SocialPost | null>(null);

  const mouseSensor = useSensor(MouseSensor, {
    activationConstraint: {
      distance: 8,
    },
  });

  const touchSensor = useSensor(TouchSensor, {
    activationConstraint: {
      delay: 200,
      tolerance: 5,
    },
  });

  const sensors = useSensors(mouseSensor, touchSensor);
  const MAX_VISIBLE_POSTS = 1;
  const monthStart = startOfMonth(month);
  const monthEnd = endOfMonth(month);
  const calendarStart = startOfWeek(monthStart, { locale: ptBR });
  const calendarEnd = endOfWeek(monthEnd, { locale: ptBR });
  
  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const getPostsForDay = (day: Date) => {
    const dayKey = format(day, 'yyyy-MM-dd');
    return posts.filter((post) => post.publish_date === dayKey);
  };

  function handleDragStart(event: DragStartEvent) {
    const post = event.active.data.current?.post as SocialPost | undefined;
    setActivePost(post || null);
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActivePost(null);
    
    if (!over || !onPostMove) return;
    
    const postId = active.id as string;
    const newDate = over.id as string;
    const oldDate = active.data.current?.date as string;
    
    if (oldDate === newDate) return;
    
    await onPostMove(postId, newDate);
  }

  return (
    <DndContext 
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      collisionDetection={closestCenter}
    >
      <div className="bg-card rounded-lg border border-border overflow-hidden">
        {/* Cabeçalho dos dias da semana */}
        <div className="grid grid-cols-7 border-b border-border bg-muted/30">
          {weekDays.map((day) => (
            <div
              key={day}
              className="p-3 text-center text-sm font-semibold text-muted-foreground"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Grid de dias */}
        <div className="grid grid-cols-7">
          {days.map((day, idx) => {
            const dayPosts = getPostsForDay(day);
            const visiblePosts = dayPosts.slice(0, MAX_VISIBLE_POSTS);
            const hiddenPosts = dayPosts.slice(MAX_VISIBLE_POSTS);
            const isLastColumn = idx % 7 === 6;

            return (
              <DroppableCalendarDay
                key={format(day, 'yyyy-MM-dd')}
                date={day}
                month={month}
                isLastColumn={isLastColumn}
                postCount={dayPosts.length}
              >
                {visiblePosts.map((post) => (
                  <DraggablePostCard
                    key={post.id}
                    post={post}
                    onClick={() => onPostClick(post)}
                    canDrag={canEdit && post.status !== 'publicado'}
                  />
                ))}

                {/* Lista dos criativos restantes do dia */}
                <DayPostsOverflow posts={hiddenPosts} onPostClick={onPostClick} />
              </DroppableCalendarDay>
            );
          })}
        </div>
      </div>

      {/* Ghost do card sendo arrastado */}
      <DragOverlay>
        {activePost && (
          <div className="opacity-90 rotate-2 scale-105">
            <PostCard post={activePost} onClick={() => {}} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

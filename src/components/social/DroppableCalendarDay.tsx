import { useDroppable } from '@dnd-kit/core';
import { format, isSameMonth, isToday } from 'date-fns';
import { cn } from '@/lib/utils';

interface DroppableCalendarDayProps {
  date: Date;
  month: Date;
  isLastColumn: boolean;
  postCount: number;
  children: React.ReactNode;
}

export function DroppableCalendarDay({
  date,
  month,
  isLastColumn,
  postCount,
  children
}: DroppableCalendarDayProps) {
  const dateString = format(date, 'yyyy-MM-dd');
  const { setNodeRef, isOver } = useDroppable({
    id: dateString,
  });

  const isCurrentMonth = isSameMonth(date, month);
  const isDayToday = isToday(date);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'min-h-[120px] p-2 border-b border-r border-border transition-colors',
        !isCurrentMonth ? 'bg-muted/20' : 'bg-background',
        isLastColumn && 'border-r-0',
        isOver && 'bg-primary/10 ring-2 ring-primary ring-inset'
      )}
    >
      {/* Número do dia + contador de criativos */}
      <div className="flex items-center justify-between mb-2">
        <div
          className={cn(
            'text-sm font-medium',
            isDayToday
              ? 'inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground'
              : isCurrentMonth
              ? 'text-foreground'
              : 'text-muted-foreground'
          )}
        >
          {format(date, 'd')}
        </div>
        {postCount > 0 && (
          <span
            className={cn(
              'inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-bold',
              postCount > 1
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground'
            )}
            title={`${postCount} criativo${postCount > 1 ? 's' : ''} neste dia`}
          >
            {postCount}
          </span>
        )}
      </div>

      {/* Posts do dia */}
      <div className="space-y-1">
        {children}
      </div>
    </div>
  );
}

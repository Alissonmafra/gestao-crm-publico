import { useDroppable } from '@dnd-kit/core';
import { PipelineStage } from '@/types/lead';
import { ReactNode } from 'react';

interface DroppableColumnProps {
  stage: PipelineStage;
  children: ReactNode;
  count: number;
}

export function DroppableColumn({ stage, children, count }: DroppableColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: stage.id,
  });

  return (
    <div
      ref={setNodeRef}
      className={`
        w-[320px] flex-shrink-0 
        bg-accent/30 rounded-lg 
        flex flex-col 
        h-full max-h-[calc(100vh-180px)]
        transition-colors
        ${isOver ? 'ring-2 ring-primary bg-accent/50' : ''}
      `}
      style={stage.color ? { borderTop: `4px solid ${stage.color}` } : {}}
    >
      {/* Cabeçalho fixo */}
      <div className="px-3 py-2 border-b border-border shrink-0">
        <h3 className="font-semibold text-sm text-foreground">{stage.name}</h3>
        <p className="text-xs text-muted-foreground">{count} lead(s)</p>
      </div>
      
      {/* Lista de cards com scroll vertical */}
      <div className="flex-1 overflow-y-auto px-3 py-2">
        <div className="space-y-2">
          {children}
        </div>
      </div>
    </div>
  );
}

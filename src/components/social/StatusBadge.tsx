import { Badge } from '@/components/ui/badge';
import type { PostStatus } from '@/types/social';

interface StatusBadgeProps {
  status: PostStatus;
}

const statusConfig: Record<PostStatus, { label: string; className: string; emoji: string }> = {
  gravar_video: {
    label: 'Gravar vídeo',
    className: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20',
    emoji: '🎥'
  },
  editar_video: {
    label: 'Editar vídeo',
    className: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20',
    emoji: '✂️'
  },
  video_editado: {
    label: 'Vídeo editado',
    className: 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20',
    emoji: '🎬'
  },
  criar_arte: {
    label: 'Criar arte',
    className: 'bg-pink-500/10 text-pink-700 dark:text-pink-300 border-pink-500/20',
    emoji: '🎨'
  },
  falta_legenda: {
    label: 'Falta legenda',
    className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
    emoji: '📝'
  },
  aguardando_aprovacao: {
    label: 'Pendente de aprovação',
    className: 'bg-yellow-500/15 text-yellow-800 dark:text-yellow-300 border-yellow-500/40',
    emoji: '🕐'
  },
  ajuste_necessario: { 
    label: 'Ajuste solicitado', 
    className: 'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/20',
    emoji: '⚠️'
  },
  ajuste_realizado: { 
    label: 'Ajuste realizado', 
    className: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20',
    emoji: '🔄'
  },
  aprovado_para_publicar: { 
    label: 'Aprovado para publicação', 
    className: 'bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/20',
    emoji: '✅'
  },
  reprovado: { 
    label: 'Reprovado', 
    className: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/20',
    emoji: '❌'
  },
  publicado: { 
    label: 'Publicado', 
    className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
    emoji: '🚀'
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.aguardando_aprovacao;
  
  return (
    <Badge variant="outline" className={config.className}>
      <span className="mr-1">{config.emoji}</span>
      {config.label}
    </Badge>
  );
}

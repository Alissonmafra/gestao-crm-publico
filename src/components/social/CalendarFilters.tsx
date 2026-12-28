import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import type { PostStatus } from '@/types/social';

interface CalendarFiltersProps {
  selectedChannel?: string;
  selectedStatus?: PostStatus | 'all';
  onChannelChange: (value: string) => void;
  onStatusChange: (value: PostStatus | 'all') => void;
}

const channels = [
  'Instagram',
  'Facebook',
  'YouTube',
  'TikTok',
  'LinkedIn',
  'Twitter',
  'Blog',
];

const statuses: Array<{ value: PostStatus | 'all'; label: string }> = [
  { value: 'all', label: 'Todos os Status' },
  { value: 'gravar_video', label: '🎥 Gravar vídeo' },
  { value: 'editar_video', label: '✂️ Editar vídeo' },
  { value: 'video_editado', label: '🎬 Vídeo editado' },
  { value: 'criar_arte', label: '🎨 Criar arte' },
  { value: 'falta_legenda', label: '📝 Falta legenda' },
  { value: 'aguardando_aprovacao', label: '🕐 Pendente de aprovação' },
  { value: 'ajuste_necessario', label: '⚠️ Ajuste necessário' },
  { value: 'ajuste_realizado', label: '🔄 Ajuste realizado' },
  { value: 'aprovado_para_publicar', label: '✅ Aprovado' },
  { value: 'reprovado', label: '❌ Reprovado' },
  { value: 'publicado', label: '🚀 Publicado' },
];

export function CalendarFilters({
  selectedChannel,
  selectedStatus,
  onChannelChange,
  onStatusChange,
}: CalendarFiltersProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6 p-4 rounded-lg border border-border bg-card/50">
      <div className="space-y-2">
        <Label>Canal</Label>
        <Select value={selectedChannel} onValueChange={onChannelChange}>
          <SelectTrigger>
            <SelectValue placeholder="Todos os canais" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os canais</SelectItem>
            {channels.map((channel) => (
              <SelectItem key={channel} value={channel}>
                {channel}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label>Status</Label>
        <Select value={selectedStatus} onValueChange={(value) => onStatusChange(value as PostStatus | 'all')}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {statuses.map((status) => (
              <SelectItem key={status.value} value={status.value}>
                {status.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

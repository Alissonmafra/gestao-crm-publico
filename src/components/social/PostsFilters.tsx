import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import type { PostStatus } from '@/types/social';

interface PostsFiltersProps {
  searchQuery: string;
  selectedChannel?: string;
  selectedStatus?: PostStatus | 'all';
  selectedResponsible?: string;
  onSearchChange: (value: string) => void;
  onChannelChange: (value: string) => void;
  onStatusChange: (value: PostStatus | 'all') => void;
  onResponsibleChange: (value: string) => void;
  onClearFilters: () => void;
  responsibleOptions: Array<{ id: string; name: string }>;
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
  { value: 'all', label: 'Todos' },
  { value: 'gravar_video', label: 'Gravar vídeo' },
  { value: 'editar_video', label: 'Editar vídeo' },
  { value: 'video_editado', label: 'Vídeo editado' },
  { value: 'criar_arte', label: 'Criar arte' },
  { value: 'falta_legenda', label: 'Falta legenda' },
  { value: 'aguardando_aprovacao', label: 'Pendente de aprovação' },
  { value: 'ajuste_necessario', label: 'Ajuste necessário' },
  { value: 'ajuste_realizado', label: 'Ajuste realizado' },
  { value: 'aprovado_para_publicar', label: 'Aprovado' },
  { value: 'reprovado', label: 'Reprovado' },
  { value: 'publicado', label: 'Publicado' },
];

export function PostsFilters({
  searchQuery,
  selectedChannel,
  selectedStatus,
  selectedResponsible,
  onSearchChange,
  onChannelChange,
  onStatusChange,
  onResponsibleChange,
  onClearFilters,
  responsibleOptions,
}: PostsFiltersProps) {
  const hasActiveFilters =
    searchQuery ||
    (selectedChannel && selectedChannel !== 'all') ||
    (selectedStatus && selectedStatus !== 'all') ||
    (selectedResponsible && selectedResponsible !== 'all');

  return (
    <div className="space-y-4 p-4 rounded-lg border border-border bg-card/50">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Filtros</h3>
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={onClearFilters} className="gap-2">
            <X className="h-4 w-4" />
            Limpar filtros
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Busca */}
        <div className="space-y-2">
          <Label>Buscar</Label>
          <Input
            placeholder="Título do post..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        {/* Canal */}
        <div className="space-y-2">
          <Label>Canal</Label>
          <Select value={selectedChannel} onValueChange={onChannelChange}>
            <SelectTrigger>
              <SelectValue placeholder="Todos" />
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

        {/* Status */}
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

        {/* Responsável */}
        <div className="space-y-2">
          <Label>Responsável</Label>
          <Select value={selectedResponsible} onValueChange={onResponsibleChange}>
            <SelectTrigger>
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {responsibleOptions.map((user) => (
                <SelectItem key={user.id} value={user.id}>
                  {user.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

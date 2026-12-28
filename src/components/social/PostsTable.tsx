import { StatusBadge } from './StatusBadge';
import { parseDateOnly } from '@/lib/dateOnly';
import type { SocialPost } from '@/types/social';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MoreVertical, Eye, Edit, Trash2 } from 'lucide-react';

interface PostsTableProps {
  posts: SocialPost[];
  onView: (post: SocialPost) => void;
  onEdit: (post: SocialPost) => void;
  onDelete: (post: SocialPost) => void;
}

export function PostsTable({ posts, onView, onEdit, onDelete }: PostsTableProps) {
  if (posts.length === 0) {
    return (
      <div className="text-center py-12 border border-dashed rounded-lg">
        <p className="text-muted-foreground">Nenhum post encontrado</p>
        <p className="text-sm text-muted-foreground mt-1">
          Ajuste os filtros ou crie um novo conteúdo
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border overflow-hidden bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[300px]">Título</TableHead>
            <TableHead>Canal</TableHead>
            <TableHead>Formato</TableHead>
            <TableHead>Data</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Aprovação</TableHead>
            <TableHead>Responsável</TableHead>
            <TableHead className="text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {posts.map((post) => (
            <TableRow key={post.id} className="hover:bg-muted/50">
              <TableCell className="font-medium">
                <div className="max-w-[280px]">
                  <p className="truncate">{post.title}</p>
                  {post.retina && (
                    <Badge variant="outline" className="mt-1 text-xs">
                      {post.retina}
                    </Badge>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="outline">{post.channel}</Badge>
              </TableCell>
              <TableCell>
                <span className="text-sm text-muted-foreground">
                  {post.format || '-'}
                </span>
              </TableCell>
              <TableCell>
                <div className="text-sm">
                  {format(parseDateOnly(post.publish_date), 'dd/MM/yyyy', { locale: ptBR })}
                  {post.publish_time && (
                    <div className="text-xs text-muted-foreground">
                      {post.publish_time.substring(0, 5)}
                    </div>
                  )}
                </div>
              </TableCell>
              <TableCell>
                <StatusBadge status={post.status} />
              </TableCell>
              <TableCell>
                <StatusBadge status={post.status} />
              </TableCell>
              <TableCell>
                <span className="text-sm text-muted-foreground">
                  {post.responsible?.full_name || '-'}
                </span>
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon">
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onView(post)}>
                      <Eye className="h-4 w-4 mr-2" />
                      Visualizar
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onEdit(post)}>
                      <Edit className="h-4 w-4 mr-2" />
                      Editar
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => onDelete(post)}
                      className="text-destructive"
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Deletar
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

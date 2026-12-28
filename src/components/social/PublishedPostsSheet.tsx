import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { PostCard } from './PostCard';
import type { SocialPost } from '@/types/social';
import { parseDateOnly } from '@/lib/dateOnly';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface PublishedPostsSheetProps {
  posts: SocialPost[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPostClick: (post: SocialPost) => void;
}

export function PublishedPostsSheet({ posts, open, onOpenChange, onPostClick }: PublishedPostsSheetProps) {
  const sortedPosts = [...posts].sort((a, b) => a.publish_date.localeCompare(b.publish_date));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Vídeos Programados</SheetTitle>
          <SheetDescription>
            Reels de todos os meses que ainda não foram publicados ({posts.length})
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-3">
          {sortedPosts.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Nenhum Reels pendente de publicação.
            </p>
          ) : (
            sortedPosts.map((post) => (
              <div key={post.id}>
                <p className="text-xs font-medium text-muted-foreground mb-1">
                  {format(parseDateOnly(post.publish_date), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </p>
                <PostCard post={post} onClick={() => onPostClick(post)} />
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

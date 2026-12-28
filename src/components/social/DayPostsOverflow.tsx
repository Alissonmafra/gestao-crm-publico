import { useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PostCard } from './PostCard';
import type { SocialPost } from '@/types/social';

interface DayPostsOverflowProps {
  posts: SocialPost[];
  onPostClick: (post: SocialPost) => void;
}

export function DayPostsOverflow({ posts, onPostClick }: DayPostsOverflowProps) {
  const [open, setOpen] = useState(false);

  if (posts.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className="w-full mt-1 py-1 px-2 rounded-md bg-primary/10 hover:bg-primary/20 text-primary text-xs font-semibold text-center transition-colors"
        >
          +{posts.length} mais
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-80 max-h-96 overflow-y-auto p-2"
        align="start"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onClick={() => {
                setOpen(false);
                onPostClick(post);
              }}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

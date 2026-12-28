import { useState, useMemo, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { CalendarGrid } from '@/components/social/CalendarGrid';
import { CalendarFilters } from '@/components/social/CalendarFilters';
import { PostDetailDrawer } from '@/components/social/PostDetailDrawer';
import { PostFormDialog } from '@/components/social/PostFormDialog';
import { PublishedPostsSheet } from '@/components/social/PublishedPostsSheet';
import { Button } from '@/components/ui/button';
import { useSocialPosts } from '@/hooks/useSocialPosts';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { supabase } from '@/integrations/supabase/client';
import { ChevronLeft, ChevronRight, Plus, FileText, Target, UserCircle, GraduationCap, Lightbulb, Video } from 'lucide-react';
import { format, addMonths, subMonths, startOfMonth, endOfMonth } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { SocialPost, PostStatus, ClientApprovalStatus } from '@/types/social';
import { useAuth } from '@/hooks/useAuth';

export default function SocialCalendar() {
  const navigate = useNavigate();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<SocialPost | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<PostStatus | 'all'>('all');
  const [selectedClientApproval, setSelectedClientApproval] = useState<ClientApprovalStatus | 'all'>('all');
  const [publishedSheetOpen, setPublishedSheetOpen] = useState(false);
  const [allPendingPosts, setAllPendingPosts] = useState<SocialPost[]>([]);
  const { user } = useAuth();
  const { currentAccountId } = useCurrentAccount();

  // Memoizar filtros para evitar loop infinito
  const filters = useMemo(() => ({
    startDate: startOfMonth(currentMonth),
    endDate: endOfMonth(currentMonth),
  }), [currentMonth]);

  const { posts, loading, refresh, deletePost, updatePost } = useSocialPosts(filters);

  // Filtrar posts
  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (selectedChannel !== 'all' && post.channel !== selectedChannel) return false;
      if (selectedStatus !== 'all' && post.status !== selectedStatus) return false;
      if (selectedClientApproval !== 'all' && post.client_approval_status !== selectedClientApproval) return false;
      return true;
    });
  }, [posts, selectedChannel, selectedStatus, selectedClientApproval]);

  // Botão "Vídeos Programados": todos os meses, só os que ainda não foram publicados
  const loadAllPendingPosts = useCallback(async () => {
    if (!currentAccountId) return;
    try {
      let query = supabase
        .from('social_posts')
        .select(`
          *,
          responsible:profiles!social_posts_responsible_id_fkey(id, full_name, email)
        `)
        .eq('account_id', currentAccountId)
        .neq('status', 'publicado')
        .ilike('format', '%reels%')
        .order('publish_date', { ascending: true });

      if (selectedChannel !== 'all') {
        query = query.eq('channel', selectedChannel);
      }

      const { data, error } = await query;
      if (error) throw error;
      setAllPendingPosts((data || []) as SocialPost[]);
    } catch (error) {
      console.error('Erro ao carregar vídeos programados:', error);
    }
  }, [currentAccountId, selectedChannel]);

  useEffect(() => {
    loadAllPendingPosts();
  }, [loadAllPendingPosts]);

  const handlePrevMonth = () => {
    setCurrentMonth(subMonths(currentMonth, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(addMonths(currentMonth, 1));
  };

  const handleToday = () => {
    setCurrentMonth(new Date());
  };

  const handlePostClick = (post: SocialPost) => {
    setSelectedPost(post);
    setDrawerOpen(true);
  };

  const handlePostUpdate = () => {
    refresh();
    loadAllPendingPosts();
    // Atualizar post selecionado com dados mais recentes
    if (selectedPost) {
      const updatedPost = posts.find(p => p.id === selectedPost.id);
      if (updatedPost) {
        setSelectedPost(updatedPost);
      }
    }
  };

  const handlePostMove = async (postId: string, newDate: string) => {
    try {
      await updatePost(postId, { publish_date: newDate });
      // Notify about date change (fire-and-forget)
      if (user) {
        const { notifyPostChange } = await import('@/hooks/useSocialPosts');
        notifyPostChange(postId, 'data_alterada', user.id, { new_date: newDate });
      }
      refresh();
      loadAllPendingPosts();
    } catch (error) {
      console.error('Erro ao mover post:', error);
    }
  };

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Header */}
        <div className="flex flex-col gap-4 mb-6">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Calendário de Conteúdo</h1>
              <p className="text-muted-foreground mt-1">
                Gerencie e aprove seus posts nas redes sociais
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate('/escopo-trabalho')} className="gap-1">
                <FileText className="h-4 w-4" />
                Escopo
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/icp')} className="gap-1">
                <Target className="h-4 w-4" />
                ICP
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/persona')} className="gap-1">
                <UserCircle className="h-4 w-4" />
                Persona
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/biblioteca?view=estudos')} className="gap-1">
                <GraduationCap className="h-4 w-4" />
                Estudos
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/biblioteca?view=referencias')} className="gap-1">
                <Lightbulb className="h-4 w-4" />
                Referências
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPublishedSheetOpen(true)} className="gap-1">
                <Video className="h-4 w-4" />
                Vídeos Programados
                {allPendingPosts.length > 0 && (
                  <span className="ml-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
                    {allPendingPosts.length}
                  </span>
                )}
              </Button>
              <Button className="gap-2" onClick={() => setFormOpen(true)}>
                <Plus className="h-4 w-4" />
                Novo Conteúdo
              </Button>
            </div>
          </div>
        </div>

        {/* Navegação de Mês */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={handlePrevMonth}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" onClick={handleToday}>
              Hoje
            </Button>
            <Button variant="outline" size="icon" onClick={handleNextMonth}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <h2 className="text-xl font-semibold capitalize">
            {format(currentMonth, 'MMMM yyyy', { locale: ptBR })}
          </h2>

          <div className="text-sm text-muted-foreground">
            {filteredPosts.length} {filteredPosts.length === 1 ? 'post' : 'posts'}
          </div>
        </div>

        {/* Filtros */}
        <CalendarFilters
          selectedChannel={selectedChannel}
          selectedStatus={selectedStatus}
          onChannelChange={setSelectedChannel}
          onStatusChange={setSelectedStatus}
        />

        {/* Grid do Calendário */}
        {loading ? (
          <div className="flex items-center justify-center h-[600px] text-muted-foreground">
            Carregando calendário...
          </div>
        ) : (
          <CalendarGrid
            month={currentMonth}
            posts={filteredPosts}
            onPostClick={handlePostClick}
            onPostMove={handlePostMove}
          />
        )}

        {/* Legenda de Status */}
        <div className="mt-6 p-4 rounded-lg border border-border bg-card/50">
          <h3 className="text-sm font-semibold mb-3">Legenda de Status</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span>📝</span>
              <span>Briefing</span>
            </div>
            <div className="flex items-center gap-2">
              <span>✍️</span>
              <span>Roteiro</span>
            </div>
            <div className="flex items-center gap-2">
              <span>🎬</span>
              <span>Produção</span>
            </div>
            <div className="flex items-center gap-2">
              <span>⏳</span>
              <span>Aguardando</span>
            </div>
            <div className="flex items-center gap-2">
              <span>✅</span>
              <span>Aprovado</span>
            </div>
            <div className="flex items-center gap-2">
              <span>❌</span>
              <span>Reprovado</span>
            </div>
            <div className="flex items-center gap-2">
              <span>📅</span>
              <span>Agendado</span>
            </div>
            <div className="flex items-center gap-2">
              <span>🚀</span>
              <span>Publicado</span>
            </div>
          </div>
        </div>

        {/* Drawer de Detalhes */}
        <PostDetailDrawer
          post={selectedPost}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onUpdate={handlePostUpdate}
          onEdit={(post) => {
            setDrawerOpen(false);
            setEditingPost(post);
            setTimeout(() => setFormOpen(true), 250);
          }}
          onDelete={async (id) => {
            await deletePost(id);
            setDrawerOpen(false);
            setSelectedPost(null);
          }}
        />

        {/* Vídeos ainda não publicados, de todos os meses */}
        <PublishedPostsSheet
          posts={allPendingPosts}
          open={publishedSheetOpen}
          onOpenChange={setPublishedSheetOpen}
          onPostClick={handlePostClick}
        />

        {/* Dialog de Formulário */}
        <PostFormDialog
          open={formOpen}
          onOpenChange={(open) => {
            setFormOpen(open);
            if (!open) setEditingPost(null);
          }}
          post={editingPost}
          onSuccess={() => {
            setFormOpen(false);
            setEditingPost(null);
            handlePostUpdate();
          }}
        />
      </div>
    </MainLayout>
  );
}

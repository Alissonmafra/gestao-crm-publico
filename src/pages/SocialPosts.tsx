import { useState, useMemo, useEffect } from 'react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PostsTable } from '@/components/social/PostsTable';
import { PostsFilters } from '@/components/social/PostsFilters';
import { PostDetailDrawer } from '@/components/social/PostDetailDrawer';
import { PostFormDialog } from '@/components/social/PostFormDialog';
import { Button } from '@/components/ui/button';
import { useSocialPosts } from '@/hooks/useSocialPosts';
import { useUsers } from '@/hooks/useUsers';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { Plus, List } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { SocialPost, PostStatus, ClientApprovalStatus } from '@/types/social';
import { toast } from 'sonner';

export default function SocialPosts() {
  const navigate = useNavigate();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { permissions, loading: permissionsLoading } = useStaffPermissions();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChannel, setSelectedChannel] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<PostStatus | 'all'>('all');
  const [selectedClientApproval, setSelectedClientApproval] = useState<ClientApprovalStatus | 'all'>('all');
  const [selectedResponsible, setSelectedResponsible] = useState<string>('all');
  const [selectedPost, setSelectedPost] = useState<SocialPost | null>(null);
  const [editingPost, setEditingPost] = useState<SocialPost | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const { posts, loading, deletePost, refresh } = useSocialPosts();
  const { users } = useUsers();

  // Verificar se tem acesso: admin OU funcionário com permissão canCalendar
  const hasAccess = isAdmin || permissions.canCalendar;

  // Redirecionar se não tiver acesso
  useEffect(() => {
    if (!adminLoading && !permissionsLoading && !hasAccess) {
      navigate('/');
    }
  }, [adminLoading, permissionsLoading, hasAccess, navigate]);

  // Filtrar e buscar posts
  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      // Busca por título
      if (searchQuery && !post.title.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      // Filtro de canal
      if (selectedChannel !== 'all' && post.channel !== selectedChannel) return false;
      // Filtro de status
      if (selectedStatus !== 'all' && post.status !== selectedStatus) return false;
      // Filtro de aprovação
      if (selectedClientApproval !== 'all' && post.client_approval_status !== selectedClientApproval) {
        return false;
      }
      // Filtro de responsável
      if (selectedResponsible !== 'all' && post.responsible_id !== selectedResponsible) {
        return false;
      }
      return true;
    });
  }, [posts, searchQuery, selectedChannel, selectedStatus, selectedClientApproval, selectedResponsible]);

  // Preparar opções de responsáveis
  const responsibleOptions = useMemo(() => {
    return users.map((user) => ({
      id: user.id,
      name: user.full_name || user.email || 'Sem nome',
    }));
  }, [users]);

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedChannel('all');
    setSelectedStatus('all');
    setSelectedClientApproval('all');
    setSelectedResponsible('all');
  };

  const handleView = (post: SocialPost) => {
    setSelectedPost(post);
    setDrawerOpen(true);
  };

  const handleEdit = (post: SocialPost) => {
    setEditingPost(post);
    setFormOpen(true);
  };

  const handleDelete = async (post: SocialPost) => {
    if (confirm(`Deseja realmente deletar o post "${post.title}"?`)) {
      try {
        await deletePost(post.id);
        toast.success('Post deletado com sucesso');
      } catch (error) {
        console.error('Erro ao deletar:', error);
        toast.error('Erro ao deletar post');
      }
    }
  };

  const handlePostUpdate = () => {
    refresh();
    if (selectedPost) {
      const updatedPost = posts.find(p => p.id === selectedPost.id);
      if (updatedPost) {
        setSelectedPost(updatedPost);
      }
    }
  };

  const handleFormSuccess = () => {
    handlePostUpdate();
    setEditingPost(null);
  };

  if (loading || adminLoading || permissionsLoading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center min-h-screen">
          Carregando...
        </div>
      </MainLayout>
    );
  }

  if (!hasAccess) {
    return null;
  }

  return (
    <MainLayout>
      <div className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <List className="h-8 w-8" />
              Gerenciar Conteúdos
            </h1>
            <p className="text-muted-foreground mt-1">
              Visualize e gerencie todos os posts nas redes sociais
            </p>
          </div>

          <Button className="gap-2" onClick={() => { setEditingPost(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4" />
            Novo Conteúdo
          </Button>
        </div>

        {/* Filtros */}
        <PostsFilters
          searchQuery={searchQuery}
          selectedChannel={selectedChannel}
          selectedStatus={selectedStatus}
          selectedResponsible={selectedResponsible}
          onSearchChange={setSearchQuery}
          onChannelChange={setSelectedChannel}
          onStatusChange={setSelectedStatus}
          onResponsibleChange={setSelectedResponsible}
          onClearFilters={handleClearFilters}
          responsibleOptions={responsibleOptions}
        />

        {/* Contador de Resultados */}
        <div className="my-4 text-sm text-muted-foreground">
          Mostrando {filteredPosts.length} de {posts.length} posts
        </div>

        {/* Tabela */}
        <PostsTable
          posts={filteredPosts}
          onView={handleView}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />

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

        {/* Dialog de Formulário */}
        <PostFormDialog
          open={formOpen}
          onOpenChange={(open) => {
            setFormOpen(open);
            if (!open) setEditingPost(null);
          }}
          post={editingPost}
          onSuccess={handleFormSuccess}
        />
      </div>
    </MainLayout>
  );
}


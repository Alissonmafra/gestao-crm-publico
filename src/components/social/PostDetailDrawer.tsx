import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { parseDateOnly } from '@/lib/dateOnly';
import { PostComments } from './PostComments';
import { CommentInput } from './CommentInput';
import { StatusBadge } from './StatusBadge';
import { useSocialPosts, notifyPostChange } from '@/hooks/useSocialPosts';
import { useAuth } from '@/hooks/useAuth';
import { useCanEditSocialPost } from '@/hooks/useCanEditSocialPost';
import type { SocialPost } from '@/types/social';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerFooter,
} from '@/components/ui/drawer';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';
import {
  ExternalLink,
  FolderOpen,
  Palette,
  Calendar,
  Clock,
  User,
  FileText,
  MessageSquare,
  X,
  Trash2,
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Pencil,
  Rocket,
  RefreshCw,
  Video,
  Scissors,
  Clapperboard,
  Send,
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { CopyButton } from './CopyButton';

import { usePostComments } from '@/hooks/usePostComments';
import type { PostStatus } from '@/types/social';

interface PostDetailDrawerProps {
  post: SocialPost | null;
  open: boolean;
  onClose: () => void;
  onUpdate?: () => void;
  onDelete?: (id: string) => Promise<void>;
  onEdit?: (post: SocialPost) => void;
}

const openExternalLink = (url: string) => {
  const newWindow = window.open(url, '_blank', 'noopener,noreferrer');
  if (newWindow) newWindow.opener = null;
};

export function PostDetailDrawer({ post, open, onClose, onUpdate, onDelete, onEdit }: PostDetailDrawerProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showAdjustmentDialog, setShowAdjustmentDialog] = useState(false);
  const [adjustmentComment, setAdjustmentComment] = useState('');
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [actorName, setActorName] = useState('');

  
  const { updatePost } = useSocialPosts();
  const { user } = useAuth();
  const { createComment } = usePostComments(post?.id || null);
  const { canEdit } = useCanEditSocialPost();

  // Nome de quem está executando a ação (para o histórico)
  useEffect(() => {
    let active = true;
    if (!user) {
      setActorName('');
      return;
    }
    supabase
      .from('profiles')
      .select('full_name, email')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setActorName(data?.full_name || data?.email || user.email || 'Usuário');
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!post) return null;

  const nowLabel = () => format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  const who = actorName || user?.email || 'Usuário';

  // Todos os botões disponíveis para todos os usuários logados
  const canApprove = true;
  const canRequestAdjustment = true;
  const canReject = true;
  const canMarkPublished = true;
  const canSendToApproval = true;

  const handleSendToApproval = async () => {
    if (!user) return;
    setIsUpdatingStatus(true);
    try {
      const previous = post.status;
      await updatePost(post.id, {
        status: 'aguardando_aprovacao',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });
      await createComment({
        post_id: post.id,
        author_id: user.id,
        message: `🕐 Conteúdo enviado para aprovação do cliente por ${who} em ${nowLabel()}.`,
        is_internal: false,
        author_role: 'agencia',
      });
      notifyPostChange(post.id, 'aguardando_aprovacao', user.id, {
        previous_status: previous,
      });
      toast.success('Conteúdo enviado para aprovação do cliente!');
      onUpdate?.();
    } catch (error) {
      toast.error('Erro ao enviar para aprovação');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleApprove = async () => {
    if (!user) return;
    setIsUpdatingStatus(true);
    try {
      const previous = post.status;
      await updatePost(post.id, {
        status: 'aprovado_para_publicar',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });
      await createComment({
        post_id: post.id,
        author_id: user.id,
        message: `✅ Conteúdo aprovado para publicação por ${who} em ${nowLabel()}.`,
        is_internal: false,
        author_role: 'cliente',
      });
      notifyPostChange(post.id, 'aprovado_para_publicar', user.id, { previous_status: previous });
      toast.success('Conteúdo aprovado com sucesso!');
      onUpdate?.();
    } catch (error) {
      toast.error('Erro ao aprovar conteúdo');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleReject = async () => {
    if (!user || rejectReason.trim().length < 5) return;
    setIsUpdatingStatus(true);
    try {
      const previous = post.status;
      const reason = rejectReason.trim();
      await updatePost(post.id, {
        status: 'reprovado',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });
      await createComment({
        post_id: post.id,
        author_id: user.id,
        message: `❌ Conteúdo reprovado por ${who} em ${nowLabel()}.\n\nMotivo: ${reason}`,
        is_internal: false,
        author_role: 'cliente',
      });
      notifyPostChange(post.id, 'reprovado', user.id, {
        previous_status: previous,
        comment: reason,
      });
      toast.success('Conteúdo reprovado');
      setShowRejectDialog(false);
      setRejectReason('');
      onUpdate?.();
    } catch (error) {
      toast.error('Erro ao reprovar conteúdo');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleRequestAdjustment = async () => {
    if (!user || !adjustmentComment.trim()) return;
    setIsUpdatingStatus(true);
    try {
      const previous = post.status;
      const reason = adjustmentComment.trim();
      await updatePost(post.id, {
        status: 'ajuste_necessario',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });
      await createComment({
        post_id: post.id,
        author_id: user.id,
        message: `⚠️ Ajuste solicitado por ${who} em ${nowLabel()}.\n\n${reason}`,
        is_internal: false,
        author_role: 'cliente',
      });
      notifyPostChange(post.id, 'ajuste_necessario', user.id, {
        previous_status: previous,
        comment: reason,
      });
      toast.success('Solicitação de ajuste enviada');
      setShowAdjustmentDialog(false);
      setAdjustmentComment('');
      onUpdate?.();
    } catch (error) {
      toast.error('Erro ao solicitar ajuste');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleMarkPublished = async () => {
    if (!user) return;
    setIsUpdatingStatus(true);
    try {
      const previous = post.status;
      await updatePost(post.id, {
        status: 'publicado',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });
      await createComment({
        post_id: post.id,
        author_id: user.id,
        message: `🚀 Conteúdo publicado nas redes sociais por ${who} em ${nowLabel()}.`,
        is_internal: false,
        author_role: 'agencia',
      });
      notifyPostChange(post.id, 'publicado', user.id, { previous_status: previous });
      toast.success('Conteúdo marcado como publicado!');
      onUpdate?.();
    } catch (error) {
      toast.error('Erro ao marcar como publicado');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAjusteRealizado = async () => {
    if (!user) return;
    setIsUpdatingStatus(true);
    try {
      const previous = post.status;
      await updatePost(post.id, {
        status: 'ajuste_realizado',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });
      await createComment({
        post_id: post.id,
        author_id: user.id,
        message: `🔄 Ajuste realizado por ${who} em ${nowLabel()} - aguardando nova aprovação.`,
        is_internal: false,
        author_role: 'agencia',
      });
      notifyPostChange(post.id, 'ajuste_realizado', user.id, { previous_status: previous });
      toast.success('Status atualizado para ajuste realizado!');
      onUpdate?.();
    } catch (error) {
      toast.error('Erro ao atualizar status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSetProductionStatus = async (status: PostStatus, emoji: string, label: string) => {
    if (!user) return;
    setIsUpdatingStatus(true);
    try {
      await updatePost(post.id, {
        status,
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });
      await createComment({
        post_id: post.id,
        author_id: user.id,
        message: `${emoji} ${who} marcou o conteúdo como "${label}" em ${nowLabel()}.`,
        is_internal: true,
        author_role: 'agencia',
      });
      notifyPostChange(post.id, status, user.id);
      toast.success(`Status atualizado: ${label}`);
      onUpdate?.();
    } catch (error) {
      toast.error('Erro ao atualizar status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    setIsDeleting(true);
    try {
      await onDelete(post.id);
      onClose();
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const publishDate = parseDateOnly(post.publish_date);
  const formattedDate = format(publishDate, "dd 'de' MMMM 'de' yyyy", { locale: ptBR });

  return (
    <Drawer open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DrawerContent className="h-[90vh] max-h-[90vh] flex flex-col">
        <DrawerHeader className="border-b">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-start gap-1 mb-2">
                <DrawerTitle className="text-2xl select-text">{post.title}</DrawerTitle>
                <CopyButton value={post.title} label="Título" className="h-7 w-7 shrink-0 mt-1" />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Badge de status somente leitura */}
                <StatusBadge status={post.status} />
                
                {canEdit && onEdit && (
                  <Button 
                    variant="outline" 
                    size="sm"
                    onClick={() => {
                      onClose();
                      onEdit(post);
                    }}
                    className="gap-1"
                  >
                    <Pencil className="h-3 w-3" />
                    Editar
                  </Button>
                )}
              </div>
              {post.status_updated_at && post.status_updated_by_profile && (
                <p className="text-xs text-muted-foreground mt-2">
                  Alterado por {post.status_updated_by_profile.full_name} em{' '}
                  {format(new Date(post.status_updated_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </p>
              )}
            </div>
            <Button variant="ghost" size="icon" onClick={onClose}>
              <X className="h-5 w-5" />
            </Button>
          </div>
        </DrawerHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6">
          <div className="py-6 space-y-6">
            {/* Informações Principais */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InfoCard icon={Calendar} label="Data de Publicação" value={formattedDate} />
              {post.publish_time && (
                <InfoCard
                  icon={Clock}
                  label="Horário"
                  value={post.publish_time.substring(0, 5)}
                />
              )}
              <InfoCard icon={MessageSquare} label="Canal" value={post.channel} />
              {post.format && <InfoCard icon={FileText} label="Formato" value={post.format} />}
              {post.form && <InfoCard icon={Palette} label="Tipo" value={post.form} />}
              {post.responsible && (
                <InfoCard icon={User} label="Responsável" value={post.responsible.full_name} />
              )}
            </div>

            {/* Categoria RETINA e Linha Editorial */}
            {(post.retina || post.editorial_line) && (
              <>
                <Separator />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {post.retina && (
                    <div>
                      <h3 className="text-sm font-semibold mb-2 text-muted-foreground">
                        RETINA
                      </h3>
                      <div className="flex items-center gap-1">
                        <Badge variant="outline" className="text-sm select-text">
                          {post.retina}
                        </Badge>
                        <CopyButton value={post.retina} label="RETINA" />
                      </div>
                    </div>
                  )}
                  {post.editorial_line && (
                    <div>
                      <h3 className="text-sm font-semibold mb-2 text-muted-foreground">
                        Linha Editorial
                      </h3>
                      <div className="flex items-center gap-1">
                        <Badge variant="outline" className="text-sm select-text">
                          {post.editorial_line}
                        </Badge>
                        <CopyButton value={post.editorial_line} label="Linha Editorial" />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Links Externos */}
            {(post.drive_folder_url || post.assets_url) && (
              <>
                <Separator />
                <div>
                  <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
                    Links Externos
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {post.drive_folder_url && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          className="flex-1 justify-start gap-2"
                          onClick={() => openExternalLink(post.drive_folder_url!)}
                        >
                          <FolderOpen className="h-4 w-4" />
                          Abrir Pasta no Drive
                          <ExternalLink className="h-3 w-3 ml-auto" />
                        </Button>
                        <CopyButton value={post.drive_folder_url} label="Link do Drive" />
                      </div>
                    )}
                    {post.assets_url && (
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          className="flex-1 justify-start gap-2"
                          onClick={() => openExternalLink(post.assets_url!)}
                        >
                          <Palette className="h-4 w-4" />
                          Abrir Material (Canva/Figma)
                          <ExternalLink className="h-3 w-3 ml-auto" />
                        </Button>
                        <CopyButton value={post.assets_url} label="Link do material" />
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Descrição do Conteúdo */}
            {post.content_description && (
              <>
                <Separator />
                <div>
                  <div className="flex items-center gap-1 mb-3">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Descrição do Conteúdo
                    </h3>
                    <CopyButton value={post.content_description} label="Descrição do Conteúdo" />
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-sm whitespace-pre-wrap select-text">
                      {post.content_description}
                    </p>
                  </div>
                </div>
              </>
            )}

            {/* Legenda */}
            {post.caption && (
              <>
                <Separator />
                <div>
                  <div className="flex items-center gap-1 mb-3">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Legenda Proposta
                    </h3>
                    <CopyButton value={post.caption} label="Legenda" />
                  </div>
                  <div className="p-4 rounded-lg bg-muted/50 border border-border">
                    <p className="text-sm whitespace-pre-wrap select-text">{post.caption}</p>
                  </div>
                </div>
              </>
            )}

            {/* Observações */}
            {post.notes && (
              <>
                <Separator />
                <div>
                  <div className="flex items-center gap-1 mb-3">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Observações Internas
                    </h3>
                    <CopyButton value={post.notes} label="Observações Internas" />
                  </div>
                  <div className="p-4 rounded-lg bg-muted/30 border border-border">
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap select-text">
                      {post.notes}
                    </p>
                  </div>
                </div>
              </>
            )}


            {/* Seção de Comentários */}
            <Separator />
            <div>
              <h3 className="text-sm font-semibold mb-4 text-muted-foreground flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                Comentários e Feedback
              </h3>
              <div className="space-y-4">
                <PostComments postId={post.id} />
                <CommentInput postId={post.id} />
              </div>
            </div>
          </div>
        </div>

        <DrawerFooter className="border-t pt-4">
          {/* Mensagem de status atual */}
          {post.status === 'gravar_video' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-purple-500/10 text-purple-700">
              🎥 Falta gravar o vídeo
            </div>
          )}
          {post.status === 'editar_video' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-indigo-500/10 text-indigo-700">
              ✂️ Falta editar o vídeo
            </div>
          )}
          {post.status === 'video_editado' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-teal-500/10 text-teal-700">
              🎬 Vídeo editado
            </div>
          )}
          {post.status === 'criar_arte' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-pink-500/10 text-pink-700">
              🎨 Falta criar a arte
            </div>
          )}
          {post.status === 'falta_legenda' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-amber-500/10 text-amber-700">
              📝 Falta escrever a legenda
            </div>
          )}
          {post.status === 'publicado' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-emerald-500/10 text-emerald-700">
              🚀 Este conteúdo já foi publicado
            </div>
          )}
          {post.status === 'reprovado' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-red-500/10 text-red-700">
              ❌ Este conteúdo foi reprovado
            </div>
          )}
          {post.status === 'aprovado_para_publicar' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-blue-500/10 text-blue-700">
              ✅ Este conteúdo está aprovado para publicação
            </div>
          )}
          {post.status === 'ajuste_necessario' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-orange-500/10 text-orange-700">
              ⚠️ Ajuste necessário - aguardando correções
            </div>
          )}
          {post.status === 'ajuste_realizado' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-cyan-500/10 text-cyan-700">
              🔄 Ajuste realizado - aguardando nova aprovação
            </div>
          )}
          {post.status === 'aguardando_aprovacao' && (
            <div className="text-sm text-center mb-3 py-2 px-3 rounded-md bg-yellow-500/10 text-yellow-800 dark:text-yellow-300">
              🕐 Pendente de aprovação do cliente
            </div>
          )}
          
          <div className="flex flex-wrap items-center gap-2 w-full mb-3">
            <span className="text-xs font-medium text-muted-foreground mr-1">Produção:</span>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-purple-500/40 text-purple-700 hover:bg-purple-50 dark:text-purple-300"
              onClick={() => handleSetProductionStatus('gravar_video', '🎥', 'Gravar vídeo')}
              disabled={isUpdatingStatus}
            >
              <Video className="h-3.5 w-3.5" />
              Gravar vídeo
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-indigo-500/40 text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300"
              onClick={() => handleSetProductionStatus('editar_video', '✂️', 'Editar vídeo')}
              disabled={isUpdatingStatus}
            >
              <Scissors className="h-3.5 w-3.5" />
              Editar Vídeo
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-teal-500/40 text-teal-700 hover:bg-teal-50 dark:text-teal-300"
              onClick={() => handleSetProductionStatus('video_editado', '🎬', 'Vídeo editado')}
              disabled={isUpdatingStatus}
            >
              <Clapperboard className="h-3.5 w-3.5" />
              Vídeo editado
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-pink-500/40 text-pink-700 hover:bg-pink-50 dark:text-pink-300"
              onClick={() => handleSetProductionStatus('criar_arte', '🎨', 'Criar arte')}
              disabled={isUpdatingStatus}
            >
              <Palette className="h-3.5 w-3.5" />
              Criar arte
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-amber-500/40 text-amber-700 hover:bg-amber-50 dark:text-amber-300"
              onClick={() => handleSetProductionStatus('falta_legenda', '📝', 'Falta legenda')}
              disabled={isUpdatingStatus}
            >
              <FileText className="h-3.5 w-3.5" />
              Falta legenda
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full mb-3">
            <span className="text-xs font-medium text-muted-foreground mr-1">Aprovação:</span>
            <div className="flex gap-2 flex-wrap">
              {/* Botão Pendente de aprovação */}
              <Button
                className="bg-yellow-500 hover:bg-yellow-600 text-white gap-2"
                onClick={handleSendToApproval}
                disabled={!canSendToApproval || isUpdatingStatus || post.status === 'aguardando_aprovacao'}
              >
                {isUpdatingStatus ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                🕐 Pendente de aprovação
              </Button>


              {/* Botão Aprovar */}
              <Button 
                className="bg-green-600 hover:bg-green-700 text-white gap-2"
                onClick={handleApprove}
                disabled={!canApprove || isUpdatingStatus}
              >
                {isUpdatingStatus ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Aprovar
              </Button>
              
              {/* Botão Ajuste */}
              <Button 
                variant="secondary"
                className="gap-2"
                onClick={() => setShowAdjustmentDialog(true)}
                disabled={!canRequestAdjustment || isUpdatingStatus}
              >
                <AlertTriangle className="h-4 w-4" />
                Ajuste
              </Button>

              {/* Botão Ajuste Realizado - só mostra quando status é ajuste_necessario */}
              {post.status === 'ajuste_necessario' && (
                <Button 
                  variant="outline"
                  className="gap-2 border-cyan-500 text-cyan-600 hover:bg-cyan-50"
                  onClick={handleAjusteRealizado}
                  disabled={isUpdatingStatus}
                >
                  {isUpdatingStatus ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Ajuste Realizado
                </Button>
              )}
              
              {/* Botão Reprovar */}
              <Button 
                variant="destructive"
                className="gap-2"
                onClick={() => setShowRejectDialog(true)}
                disabled={!canReject || isUpdatingStatus}
              >
                <XCircle className="h-4 w-4" />
                Reprovar
              </Button>

              {/* Botão Publicado - só habilitado quando aprovado */}
              <Button 
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                onClick={handleMarkPublished}
                disabled={!canMarkPublished || isUpdatingStatus}
              >
                {isUpdatingStatus ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                Publicado
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-3 w-full">
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>

            {canEdit && onDelete && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowDeleteConfirm(true)}
                className="text-destructive hover:text-destructive hover:bg-destructive/10"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>

        </DrawerFooter>
      </DrawerContent>

      {/* Dialog de Confirmação de Exclusão */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir postagem?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O conteúdo "{post.title}" será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Excluindo...
                </>
              ) : (
                'Excluir'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de Solicitar Ajuste */}
      <AlertDialog open={showAdjustmentDialog} onOpenChange={setShowAdjustmentDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Solicitar Ajuste</AlertDialogTitle>
            <AlertDialogDescription>
              Descreva o que precisa ser alterado neste conteúdo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Ex: Alterar a cor do texto, trocar a imagem de fundo..."
            value={adjustmentComment}
            onChange={(e) => setAdjustmentComment(e.target.value)}
            className="min-h-[100px]"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isUpdatingStatus}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRequestAdjustment}
              disabled={isUpdatingStatus || adjustmentComment.trim().length < 5}
            >
              {isUpdatingStatus ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Enviando...
                </>
              ) : (
                'Enviar Solicitação'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de Reprovação */}
      <AlertDialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reprovar conteúdo</AlertDialogTitle>
            <AlertDialogDescription>
              Informe o motivo da reprovação. Ele será registrado no histórico e enviado à equipe.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Ex: O conteúdo não está alinhado com a campanha do mês..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="min-h-[100px]"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isUpdatingStatus}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReject}
              disabled={isUpdatingStatus || rejectReason.trim().length < 5}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isUpdatingStatus ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Enviando...
                </>
              ) : (
                'Reprovar'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


    </Drawer>

  );
}

interface InfoCardProps {
  icon: React.ElementType;
  label: string;
  value: string;
}

function InfoCard({ icon: Icon, label, value }: InfoCardProps) {
  return (
    <div className="p-3 rounded-lg border border-border bg-card/30">
      <div className="flex items-center gap-2 mb-1">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <CopyButton value={value} label={label} className="h-6 w-6 ml-auto shrink-0" />
      </div>
      <p className="text-sm font-medium select-text">{value}</p>
    </div>
  );
}


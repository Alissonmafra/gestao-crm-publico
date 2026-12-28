import { useState } from 'react';
import { useSocialPosts } from '@/hooks/useSocialPosts';
import { usePostComments } from '@/hooks/usePostComments';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { CheckCircle2, XCircle, AlertCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import type { SocialPost } from '@/types/social';

interface ApprovalButtonsProps {
  post: SocialPost;
  onUpdate?: () => void;
}

const adjustmentReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, { message: 'O motivo deve ter pelo menos 10 caracteres' })
    .max(500, { message: 'O motivo deve ter no máximo 500 caracteres' }),
});

export function ApprovalButtons({ post, onUpdate }: ApprovalButtonsProps) {
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = useState(false);
  const [adjustmentReason, setAdjustmentReason] = useState('');
  const [validationError, setValidationError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { updatePost } = useSocialPosts();
  const { createComment } = usePostComments(post.id);
  const { user } = useAuth();

  // Só mostrar botões para posts aguardando aprovação, ajuste necessário ou ajuste realizado
  const canTakeAction = post.status === 'aguardando_aprovacao' || post.status === 'ajuste_necessario' || post.status === 'ajuste_realizado';
  
  if (!canTakeAction) {
    return null;
  }

  const handleApprove = async () => {
    if (!user) {
      toast.error('Você precisa estar logado para aprovar');
      return;
    }

    setSubmitting(true);
    try {
      await updatePost(post.id, {
        status: 'aprovado_para_publicar',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });

      await createComment({
        post_id: post.id,
        author_id: user.id,
        author_role: 'cliente',
        message: '✅ Conteúdo aprovado para publicação.',
        is_internal: false,
      });

      toast.success('Conteúdo aprovado com sucesso!');
      onUpdate?.();
    } catch (error) {
      console.error('Erro ao aprovar:', error);
      toast.error('Erro ao aprovar conteúdo');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustmentSubmit = async () => {
    if (!user) {
      toast.error('Você precisa estar logado para solicitar ajustes');
      return;
    }

    // Validar motivo
    const validation = adjustmentReasonSchema.safeParse({ reason: adjustmentReason });
    if (!validation.success) {
      setValidationError(validation.error.errors[0].message);
      return;
    }

    setSubmitting(true);
    setValidationError('');

    try {
      // Mudar status para 'ajuste_necessario' quando solicitar ajuste
      await updatePost(post.id, {
        status: 'ajuste_necessario',
        status_updated_at: new Date().toISOString(),
        status_updated_by: user.id,
      });

      await createComment({
        post_id: post.id,
        author_id: user.id,
        author_role: 'cliente',
        message: `⚠️ Ajuste solicitado:\n\n${adjustmentReason.trim()}`,
        is_internal: false,
      });

      toast.success('Solicitação de ajuste enviada para a equipe');
      setAdjustmentDialogOpen(false);
      setAdjustmentReason('');
      onUpdate?.();
    } catch (error) {
      console.error('Erro ao solicitar ajuste:', error);
      toast.error('Erro ao enviar solicitação');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustmentCancel = () => {
    setAdjustmentDialogOpen(false);
    setAdjustmentReason('');
    setValidationError('');
  };

  return (
    <>
      <div className="flex flex-col sm:flex-row gap-3 p-4 rounded-lg border-2 border-primary/20 bg-primary/5">
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2 sm:mb-0">
          <AlertCircle className="h-4 w-4" />
          <span className="font-medium">
            {post.status === 'ajuste_necessario' 
              ? 'Aguardando correções do conteúdo' 
              : post.status === 'ajuste_realizado'
                ? 'Ajuste realizado - aguardando nova aprovação'
                : '🕐 Pendente de aprovação - este conteúdo aguarda sua aprovação'}
          </span>
        </div>

        <div className="flex gap-2 sm:ml-auto">
          <Button
            onClick={handleApprove}
            disabled={submitting}
            className="flex-1 sm:flex-none bg-green-600 hover:bg-green-700 gap-2"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Aprovar
          </Button>

          <Button
            onClick={() => setAdjustmentDialogOpen(true)}
            disabled={submitting}
            variant="secondary"
            className="flex-1 sm:flex-none gap-2"
          >
            <AlertTriangle className="h-4 w-4" />
            Solicitar Ajuste
          </Button>
        </div>
      </div>

      {/* Dialog de Solicitar Ajuste */}
      <Dialog open={adjustmentDialogOpen} onOpenChange={setAdjustmentDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-500" />
              Solicitar Ajuste
            </DialogTitle>
            <DialogDescription>
              Descreva detalhadamente o que precisa ser alterado neste conteúdo. Sua equipe
              receberá este feedback para fazer os ajustes necessários.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="adjustment-reason">
                O que precisa ser ajustado? <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="adjustment-reason"
                value={adjustmentReason}
                onChange={(e) => {
                  setAdjustmentReason(e.target.value);
                  setValidationError('');
                }}
                placeholder="Exemplo: A legenda precisa ser mais curta e direta. Sugiro remover o segundo parágrafo e focar apenas no benefício principal..."
                className={`min-h-[120px] resize-none ${
                  validationError ? 'border-destructive' : ''
                }`}
                disabled={submitting}
                maxLength={500}
              />
              {validationError && (
                <p className="text-sm text-destructive">{validationError}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {adjustmentReason.length}/500 caracteres (mínimo 10)
              </p>
            </div>

            <div className="p-3 rounded-lg bg-muted/50 border border-border">
              <p className="text-xs text-muted-foreground">
                💡 <strong>Dica:</strong> Seja específico sobre o que precisa mudar. Isso
                ajuda a equipe a fazer os ajustes corretos na primeira tentativa.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={handleAdjustmentCancel}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleAdjustmentSubmit}
              disabled={submitting || !adjustmentReason.trim()}
              variant="secondary"
            >
              {submitting ? 'Enviando...' : 'Enviar Solicitação'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

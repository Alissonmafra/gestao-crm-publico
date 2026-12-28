import { useEffect, useState, useRef } from 'react';
import { parseDateOnly } from '@/lib/dateOnly';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSocialPosts } from '@/hooks/useSocialPosts';
import { useAccountTeamMembers } from '@/hooks/useAccountTeamMembers';
import { usePostComments } from '@/hooks/usePostComments';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { useContentChannels } from '@/hooks/useContentChannels';
import { useContentFormats } from '@/hooks/useContentFormats';
import { useContentTypes } from '@/hooks/useContentTypes';
import { useContentRetina } from '@/hooks/useContentRetina';
import { SelectWithAdd } from './SelectWithAdd';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { format, formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarIcon, Building2, User, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SocialPost } from '@/types/social';
import { toast } from 'sonner';

const postFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, { message: 'O título deve ter pelo menos 3 caracteres' })
    .max(200, { message: 'O título deve ter no máximo 200 caracteres' }),
  channel: z.string().min(1, { message: 'Selecione um canal' }),
  publish_date: z.date({ required_error: 'Selecione uma data de publicação' }),
  publish_time: z.string().optional(),
  retina: z.string().optional(),
  editorial_line: z.string().optional(),
  format: z.string().optional(),
  form: z.string().optional(),
  content_description: z.string().max(5000, { message: 'A descrição deve ter no máximo 5000 caracteres' }).optional(),
  caption: z.string().max(2000, { message: 'A legenda deve ter no máximo 2000 caracteres' }).optional(),
  notes: z.string().max(1000, { message: 'As observações devem ter no máximo 1000 caracteres' }).optional(),
  drive_folder_url: z
    .string()
    .url({ message: 'Insira uma URL válida' })
    .optional()
    .or(z.literal('')),
  assets_url: z
    .string()
    .url({ message: 'Insira uma URL válida' })
    .optional()
    .or(z.literal('')),
  responsible_id: z.string().optional(),
});

type PostFormValues = z.infer<typeof postFormSchema>;

interface PostFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  post?: SocialPost | null;
  onSuccess?: () => void;
}

export function PostFormDialog({ open, onOpenChange, post, onSuccess }: PostFormDialogProps) {
  const { createPost, updatePost } = useSocialPosts();
  const { members, loading: loadingMembers } = useAccountTeamMembers();
  const { comments, createComment, loading: loadingComments } = usePostComments(post?.id || null);
  const { user } = useAuth();
  const { currentAccountId } = useCurrentAccount();
  const { isAdmin } = useIsAdmin();
  const { permissions } = useStaffPermissions();
  
  // Dynamic content options
  const { options: channelOptions, createOption: createChannel } = useContentChannels();
  const { options: formatOptions, createOption: createFormat } = useContentFormats();
  const { options: typeOptions, createOption: createType } = useContentTypes();
  const { options: retinaOptions, createOption: createRetina } = useContentRetina();
  
  const canAddOptions = isAdmin || permissions.isAgencyStaff;
  const isEditing = !!post;
  const [newNote, setNewNote] = useState('');

  const form = useForm<PostFormValues>({
    resolver: zodResolver(postFormSchema),
    defaultValues: {
      title: '',
      channel: '',
      publish_date: new Date(),
      publish_time: '',
      retina: '',
      editorial_line: '',
      format: '',
      form: '',
      content_description: '',
      caption: '',
      notes: '',
      drive_folder_url: '',
      assets_url: '',
      responsible_id: '',
    },
  });

  // Preencher formulário ao editar
  useEffect(() => {
    if (post) {
      form.reset({
        title: post.title,
        channel: post.channel,
        publish_date: parseDateOnly(post.publish_date),
        publish_time: post.publish_time || '',
        retina: post.retina || '',
        editorial_line: post.editorial_line || '',
        format: post.format || '',
        form: post.form || '',
        content_description: post.content_description || '',
        caption: post.caption || '',
        notes: '',
        drive_folder_url: post.drive_folder_url || '',
        assets_url: post.assets_url || '',
        responsible_id: post.responsible_id || '',
      });
      setNewNote('');
    } else {
      form.reset({
        title: '',
        channel: '',
        publish_date: new Date(),
        publish_time: '',
        retina: '',
        editorial_line: '',
        format: '',
        form: '',
        content_description: '',
        caption: '',
        notes: '',
        drive_folder_url: '',
        assets_url: '',
        responsible_id: '',
      });
      setNewNote('');
    }
  }, [post, form]);

  const onSubmit = async (values: PostFormValues) => {
    if (!currentAccountId) {
      toast.error('Erro: Account ID não encontrado');
      return;
    }

    try {
      const postData: any = {
        title: values.title,
        channel: values.channel,
        publish_date: format(values.publish_date, 'yyyy-MM-dd'),
        publish_time: values.publish_time || undefined,
        retina: values.retina || undefined,
        editorial_line: values.editorial_line || undefined,
        format: values.format || undefined,
        form: values.form || undefined,
        content_description: values.content_description || undefined,
        caption: values.caption || undefined,
        notes: post?.notes, // Manter notes existentes (histórico fica em comments)
        drive_folder_url: values.drive_folder_url || undefined,
        assets_url: values.assets_url || undefined,
        responsible_id: values.responsible_id || undefined,
        account_id: currentAccountId,
        created_by: user?.id,
      };

      let savedPost: SocialPost | undefined;

      if (isEditing) {
        // Se estava em 'ajuste_necessario', mudar automaticamente para 'ajuste_realizado'
        if (post.status === 'ajuste_necessario') {
          postData.status = 'ajuste_realizado';
          postData.status_updated_at = new Date().toISOString();
          postData.status_updated_by = user?.id;
        }
        
        savedPost = await updatePost(post.id, postData);
        toast.success('Post atualizado com sucesso!');
      } else {
        // Novo post sempre começa com status 'aguardando_aprovacao'
        postData.status = 'aguardando_aprovacao';
        postData.status_updated_at = new Date().toISOString();
        postData.status_updated_by = user?.id;
        savedPost = await createPost(postData);
        toast.success('Post criado com sucesso!');
      }

      // Se houver nova observação interna, criar como comentário
      const noteToSave = newNote.trim();
      if (noteToSave && savedPost && user) {
        await createComment({
          post_id: savedPost.id,
          author_id: user.id,
          author_role: isAdmin ? 'agencia' : 'cliente',
          message: noteToSave,
          is_internal: true,
        });
      }

      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      console.error('Erro ao salvar post:', error);
      toast.error('Erro ao salvar post');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Editar Post' : 'Novo Post'}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Edite as informações do post nas redes sociais'
              : 'Preencha as informações do novo post nas redes sociais'}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Informações Básicas */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-muted-foreground">Informações Básicas</h3>

              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Título <span className="text-destructive">*</span>
                    </FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Reels Hospital – Médicos no bloco" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="channel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Canal <span className="text-destructive">*</span>
                      </FormLabel>
                      <FormControl>
                        <SelectWithAdd
                          options={channelOptions}
                          value={field.value}
                          onChange={field.onChange}
                          onAdd={async (name) => createChannel({ name })}
                          placeholder="Selecione o canal"
                          addLabel="+ Adicionar canal"
                          canAdd={canAddOptions}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="format"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Formato</FormLabel>
                      <FormControl>
                        <SelectWithAdd
                          options={formatOptions}
                          value={field.value || ''}
                          onChange={field.onChange}
                          onAdd={async (name) => createFormat({ name })}
                          placeholder="Selecione o formato"
                          addLabel="+ Adicionar formato"
                          canAdd={canAddOptions}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="form"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de Conteúdo</FormLabel>
                      <FormControl>
                        <SelectWithAdd
                          options={typeOptions}
                          value={field.value || ''}
                          onChange={field.onChange}
                          onAdd={async (name) => createType({ name })}
                          placeholder="Selecione o tipo"
                          addLabel="+ Adicionar tipo"
                          canAdd={canAddOptions}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="retina"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>RETINA</FormLabel>
                      <FormControl>
                        <SelectWithAdd
                          options={retinaOptions}
                          value={field.value || ''}
                          onChange={field.onChange}
                          onAdd={async (name) => createRetina({ name })}
                          placeholder="Selecione a categoria"
                          addLabel="+ Adicionar RETINA"
                          canAdd={canAddOptions}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="editorial_line"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Linha Editorial</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: Conteúdo educativo sobre saúde" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Agendamento */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-muted-foreground">Agendamento</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="publish_date"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>
                        Data de Publicação <span className="text-destructive">*</span>
                      </FormLabel>
                      <Popover>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              className={cn(
                                'pl-3 text-left font-normal',
                                !field.value && 'text-muted-foreground'
                              )}
                            >
                              {field.value ? (
                                format(field.value, 'dd/MM/yyyy', { locale: ptBR })
                              ) : (
                                <span>Selecione a data</span>
                              )}
                              <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={field.value}
                            onSelect={field.onChange}
                            initialFocus
                            className="pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="publish_time"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Horário</FormLabel>
                      <FormControl>
                        <Input type="time" {...field} />
                      </FormControl>
                      <FormDescription>Opcional</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Responsável */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-muted-foreground">Gerenciamento</h3>

              <FormField
                control={form.control}
                name="responsible_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Responsável</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={loadingMembers ? "Carregando..." : "Selecione o responsável"} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {members.map((member) => (
                          <SelectItem key={member.id} value={member.id}>
                            <div className="flex items-center gap-2">
                              {member.source === 'agency' ? (
                                <Building2 className="h-3 w-3 text-primary" />
                              ) : (
                                <User className="h-3 w-3 text-muted-foreground" />
                              )}
                              <span>{member.name}</span>
                              <span className="text-xs text-muted-foreground">
                                ({member.source === 'agency' ? 'Agência' : 'Cliente'})
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Links */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-muted-foreground">Links Externos</h3>

              <FormField
                control={form.control}
                name="drive_folder_url"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Link da Pasta no Drive</FormLabel>
                    <FormControl>
                      <Input placeholder="https://drive.google.com/..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="assets_url"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Link do Material (Canva/Figma)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://canva.com/... ou https://figma.com/..." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Conteúdo */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-muted-foreground">Conteúdo</h3>

              <FormField
                control={form.control}
                name="content_description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descrição do Conteúdo</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Descreva o conteúdo, roteiro ou ideia do post..."
                        className="min-h-[120px] resize-none"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      {field.value?.length || 0}/5000 caracteres
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />



              <FormField
                control={form.control}
                name="caption"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Legenda</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Digite a legenda do post..."
                        className="min-h-[120px] resize-none"
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      {field.value?.length || 0}/2000 caracteres
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Observações Internas com Histórico */}
              <div className="space-y-3">
                <FormLabel>Nova Observação Interna</FormLabel>
                <Textarea
                  placeholder="Adicionar observação para a equipe..."
                  className="min-h-[80px] resize-none"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                />
                <FormDescription>
                  {newNote.length}/1000 caracteres
                </FormDescription>
              </div>

              {/* Histórico de Observações */}
              {isEditing && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <FormLabel className="text-sm font-medium">Histórico de Observações</FormLabel>
                    {loadingComments && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                  </div>
                  
                  {comments.filter(c => c.is_internal).length === 0 ? (
                    <p className="text-sm text-muted-foreground italic">Nenhuma observação registrada.</p>
                  ) : (
                    <ScrollArea className="max-h-[200px] rounded-md border p-3">
                      <div className="space-y-3">
                        {comments
                          .filter(c => c.is_internal)
                          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                          .map((comment) => (
                            <div key={comment.id} className="border-b border-border/50 pb-3 last:border-0 last:pb-0">
                              <div className="flex items-center gap-2 mb-1">
                                {comment.author_role === 'agencia' ? (
                                  <Building2 className="h-3 w-3 text-primary" />
                                ) : (
                                  <User className="h-3 w-3 text-muted-foreground" />
                                )}
                                <span className="text-sm font-medium">
                                  {comment.author?.full_name || comment.author?.email || 'Usuário'}
                                </span>
                                <Badge variant={comment.author_role === 'agencia' ? 'default' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                  {comment.author_role === 'agencia' ? 'Agência' : 'Cliente'}
                                </Badge>
                                <span className="text-xs text-muted-foreground">
                                  {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true, locale: ptBR })}
                                </span>
                              </div>
                              <p className="text-sm text-foreground/80 pl-5 whitespace-pre-wrap">{comment.message}</p>
                            </div>
                          ))}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting
                  ? 'Salvando...'
                  : isEditing
                  ? 'Atualizar Post'
                  : 'Criar Post'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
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
import {
  useAgencyTask,
  useUpdateAgencyTask,
  useDeleteAgencyTask,
  useCompleteAgencyTask,
  useNextSeriesOccurrence,
  useTaskChecklist,
  useChecklistMutations,
  useTaskComments,
  useAddTaskComment,
  useTaskActivity,
  useTaskAttachments,
  useAddTaskAttachment,
  useRemoveTaskAttachment,
} from '@/hooks/useAgencyTasks';
import { useCancelAgencyTaskSeries } from '@/hooks/useAgencyTaskSeries';
import { useAccessProfile } from '@/hooks/useAccessProfile';
import {
  TASK_AREA_LABELS,
  TASK_PRIORITY_COLORS,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_COLORS,
  TASK_STATUS_LABELS,
  TaskStatus,
} from '@/types/agency-task';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Trash2,
  Plus,
  Send,
  Paperclip,
  Edit,
  CheckCircle2,
  Link as LinkIcon,
  X,
  Repeat,
  FolderOpen,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TaskFormDialog } from './TaskFormDialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { formatTaskDate } from '@/lib/taskDate';

interface Props {
  taskId: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function TaskDetailDrawer({ taskId, open, onOpenChange }: Props) {
  const { data: task } = useAgencyTask(taskId);
  const { canEditTasks, canDeleteTasks } = useAccessProfile();
  const update = useUpdateAgencyTask();
  const del = useDeleteAgencyTask();
  const complete = useCompleteAgencyTask();
  const cancelSeries = useCancelAgencyTaskSeries();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [newChecklistItem, setNewChecklistItem] = useState('');
  const [externalUrl, setExternalUrl] = useState('');

  const { data: checklist = [] } = useTaskChecklist(taskId);
  const cl = useChecklistMutations(taskId || '', task?.series_id);
  const [applyToSeries, setApplyToSeries] = useState(false);
  const { data: comments = [] } = useTaskComments(taskId, task?.series_id);
  const addComment = useAddTaskComment(taskId || '');
  const { data: activity = [] } = useTaskActivity(taskId);
  const { data: attachments = [] } = useTaskAttachments(taskId);
  const addAtt = useAddTaskAttachment(taskId || '');
  const remAtt = useRemoveTaskAttachment(taskId || '');
  const { data: nextOccurrence } = useNextSeriesOccurrence(task?.series_id);

  if (!task) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>Carregando...</SheetTitle>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    );
  }

  const handleAttachmentDownload = async (att: any) => {
    if (att.external_url) {
      window.open(att.external_url, '_blank');
      return;
    }
    if (att.file_path) {
      const { data } = await supabase.storage.from('task-attachments').createSignedUrl(att.file_path, 60);
      if (data?.signedUrl) window.open(data.signedUrl, '_blank');
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-2xl p-0 flex flex-col">
          <SheetHeader className="p-6 border-b">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <SheetTitle className="text-left text-xl break-words">{task.title}</SheetTitle>
                <div className="flex flex-wrap gap-2 mt-2">
                  <Badge className={TASK_STATUS_COLORS[task.status]}>
                    {TASK_STATUS_LABELS[task.status]}
                  </Badge>
                  <Badge className={TASK_PRIORITY_COLORS[task.priority]}>
                    {TASK_PRIORITY_LABELS[task.priority]}
                  </Badge>
                  <Badge variant="outline">{TASK_AREA_LABELS[task.area]}</Badge>
                  {task.account && <Badge variant="secondary">{task.account.name}</Badge>}
                  {task.series_id && (
                    <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300 gap-1">
                      <Repeat className="h-3 w-3" /> Recorrente
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex gap-1">
                {canEditTasks && (
                  <Button variant="ghost" size="icon" onClick={() => setEditOpen(true)}>
                    <Edit className="h-4 w-4" />
                  </Button>
                )}
                {canDeleteTasks && (
                  <Button variant="ghost" size="icon" onClick={() => setDeleteOpen(true)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-3 text-sm text-muted-foreground mt-2">
              <div>
                <span className="font-medium">Responsável:</span>{' '}
                {task.client_responsible ? 'Cliente' : task.assignee?.name || 'Não atribuído'}
              </div>
              {formatTaskDate(task.due_date, "dd 'de' MMM", ptBR) && (
                <div>
                  <span className="font-medium">Prazo:</span>{' '}
                  {formatTaskDate(task.due_date, "dd 'de' MMM", ptBR)}
                </div>
              )}
              {task.completed_at && (
                <div className="text-emerald-600">
                  <span className="font-medium">Concluída em:</span>{' '}
                  {format(new Date(task.completed_at), 'dd/MM HH:mm')}
                </div>
              )}
            </div>

            {task.series_id && task.status === 'concluido' && nextOccurrence && formatTaskDate(nextOccurrence.occurrence_date || nextOccurrence.due_date, "dd 'de' MMM", ptBR) && (
              <div className="mt-2 p-2 rounded-md bg-violet-500/10 text-sm">
                <span className="font-medium">Próxima ocorrência da série:</span>{' '}
                {formatTaskDate(nextOccurrence.occurrence_date || nextOccurrence.due_date, "dd 'de' MMM", ptBR)}
              </div>
            )}

            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span className="text-sm text-muted-foreground">Status:</span>
              <Select
                value={task.status}
                onValueChange={(v) => update.mutate({ id: task.id, status: v as TaskStatus })}
                disabled={!canEditTasks}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(TASK_STATUS_LABELS).map(([k, l]) => (
                    <SelectItem key={k} value={k}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {task.status !== 'concluido' && canEditTasks && (
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => complete.mutate(task.id)}
                  disabled={complete.isPending}
                >
                  <CheckCircle2 className="h-4 w-4 mr-1" /> Marcar como concluída
                </Button>
              )}
              {task.social_post_id && (
                <span className="text-xs text-muted-foreground">
                  Concluir aqui também marca o post como Publicado no Calendário
                </span>
              )}
            </div>
          </SheetHeader>

          <Tabs defaultValue="details" className="flex-1 flex flex-col min-h-0">
            <TabsList className="mx-6 mt-4 grid grid-cols-4">
              <TabsTrigger value="details">Detalhes</TabsTrigger>
              <TabsTrigger value="comments">Comentários ({comments.length})</TabsTrigger>
              <TabsTrigger value="files">Anexos ({attachments.length})</TabsTrigger>
              <TabsTrigger value="activity">Atividade</TabsTrigger>
            </TabsList>

            <ScrollArea className="flex-1 px-6 py-4">
              <TabsContent value="details" className="space-y-4 mt-0">
                {task.description && (
                  <div>
                    <h4 className="font-medium mb-1">Descrição</h4>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {task.description}
                    </p>
                  </div>
                )}
                {task.observations && (
                  <div>
                    <h4 className="font-medium mb-1">Observações</h4>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {task.observations}
                    </p>
                  </div>
                )}
                {task.drive_url && (
                  <a
                    href={task.drive_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm text-primary hover:underline"
                  >
                    <FolderOpen className="h-4 w-4" />
                    Abrir pasta no Drive
                  </a>
                )}

                <div>
                  <h4 className="font-medium mb-2">Checklist</h4>
                  <div className="space-y-2">
                    {checklist.map((item) => (
                      <div key={item.id} className="flex items-center gap-2 group">
                        <Checkbox
                          checked={item.done}
                          onCheckedChange={(v) => cl.toggle.mutate({ id: item.id, done: !!v })}
                        />
                        <span className={`flex-1 text-sm ${item.done ? 'line-through text-muted-foreground' : ''}`}>
                          {item.label}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 opacity-0 group-hover:opacity-100"
                          onClick={() => cl.remove.mutate(item.id)}
                        >
                          <X className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                    <div className="space-y-2 pt-1">
                      <div className="flex gap-2">
                        <Input
                          placeholder="Adicionar item..."
                          value={newChecklistItem}
                          onChange={(e) => setNewChecklistItem(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newChecklistItem.trim()) {
                              const label = newChecklistItem.trim();
                              if (applyToSeries && task?.series_id) cl.addToSeries.mutate(label);
                              else cl.add.mutate(label);
                              setNewChecklistItem('');
                            }
                          }}
                        />
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => {
                            if (newChecklistItem.trim()) {
                              const label = newChecklistItem.trim();
                              if (applyToSeries && task?.series_id) cl.addToSeries.mutate(label);
                              else cl.add.mutate(label);
                              setNewChecklistItem('');
                            }
                          }}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      {task?.series_id && (
                        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                          <Checkbox
                            checked={applyToSeries}
                            onCheckedChange={(v) => setApplyToSeries(!!v)}
                          />
                          Aplicar à série (adicionar em todos os cartões desta recorrência)
                        </label>
                      )}
                    </div>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="comments" className="space-y-3 mt-0">
                {comments.map((c: any) => {
                  const occ = c.task?.occurrence_date || c.task?.due_date;
                  const isOther = task?.series_id && c.task_id !== taskId;
                  return (
                    <div key={c.id} className="rounded-lg border p-3 bg-card">
                      <div className="flex justify-between text-xs text-muted-foreground mb-1">
                        <span className="font-medium text-foreground">{c.author_name || 'Usuário'}</span>
                        <span>
                          {isOther && occ ? `${format(new Date(occ + 'T00:00:00'), 'dd/MM')} • ` : ''}
                          {format(new Date(c.created_at), 'dd/MM HH:mm')}
                        </span>
                      </div>
                      <p className="text-sm whitespace-pre-wrap">{c.message}</p>
                    </div>
                  );
                })}
                <div className="flex gap-2 sticky bottom-0 bg-background pt-2">
                  <Textarea
                    placeholder="Escreva um comentário..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    rows={2}
                  />
                  <Button
                    size="icon"
                    onClick={async () => {
                      if (newComment.trim()) {
                        await addComment.mutateAsync(newComment.trim());
                        setNewComment('');
                      }
                    }}
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </TabsContent>

              <TabsContent value="files" className="space-y-3 mt-0">
                <div className="space-y-2">
                  {attachments.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center gap-2 rounded border p-2 hover:bg-muted/50"
                    >
                      {a.external_url ? <LinkIcon className="h-4 w-4" /> : <Paperclip className="h-4 w-4" />}
                      <button
                        className="flex-1 text-left text-sm truncate"
                        onClick={() => handleAttachmentDownload(a)}
                      >
                        {a.file_name}
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => remAtt.mutate(a)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="space-y-2 pt-2 border-t">
                  <div>
                    <input
                      type="file"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) addAtt.mutate(f);
                        e.target.value = '';
                      }}
                      className="text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="https://drive.google.com/..."
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                    />
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (!externalUrl.trim()) return;
                        const name =
                          externalUrl.includes('drive.google.com')
                            ? 'Link Google Drive'
                            : 'Link externo';
                        addAtt.mutate({ external_url: externalUrl.trim(), file_name: name });
                        setExternalUrl('');
                        toast.success('Link adicionado');
                      }}
                    >
                      <LinkIcon className="h-4 w-4 mr-1" />
                      Adicionar link
                    </Button>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="activity" className="space-y-2 mt-0">
                {activity.map((a) => (
                  <div key={a.id} className="text-sm border-l-2 border-primary/30 pl-3 py-1">
                    <span className="font-medium">{a.actor_name || 'Sistema'}</span>{' '}
                    <span className="text-muted-foreground">— {a.action}</span>
                    {a.from_value && a.to_value && (
                      <span className="text-muted-foreground">
                        {' '}
                        ({a.from_value} → {a.to_value})
                      </span>
                    )}
                    {!a.from_value && a.to_value && (
                      <span className="text-muted-foreground">: {a.to_value}</span>
                    )}
                    <div className="text-xs text-muted-foreground">
                      {format(new Date(a.created_at), "dd/MM HH:mm")}
                    </div>
                  </div>
                ))}
              </TabsContent>
            </ScrollArea>
          </Tabs>
        </SheetContent>
      </Sheet>

      <TaskFormDialog open={editOpen} onOpenChange={setEditOpen} task={task} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {task.series_id ? 'Excluir tarefa recorrente' : 'Excluir tarefa'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {task.series_id
                ? 'Esta tarefa faz parte de uma série recorrente. Escolha excluir apenas esta ocorrência ou toda a série (remove também as futuras).'
                : 'Esta ação não pode ser desfeita.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <AlertDialogCancel className="sm:mr-auto mt-0">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="min-w-[160px]"
              onClick={async () => {
                await del.mutateAsync(task.id);
                setDeleteOpen(false);
                onOpenChange(false);
              }}
            >
              {task.series_id ? 'Apenas esta' : 'Excluir'}
            </AlertDialogAction>
            {task.series_id && (
              <AlertDialogAction
                className="min-w-[160px] border border-destructive/40 bg-transparent text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={async () => {
                  await cancelSeries.mutateAsync({
                    seriesId: task.series_id!,
                    removeFuture: true,
                  });
                  setDeleteOpen(false);
                  onOpenChange(false);
                }}
              >
                Toda a série
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

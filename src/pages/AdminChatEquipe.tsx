import { useEffect, useMemo, useRef, useState } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Hash, MessageSquare, Plus, Send, Users, Loader2, Search, MoreVertical, Pencil, Trash2, Paperclip, X, FileText } from 'lucide-react';
import { ChatAttachment } from '@/components/chat-equipe/ChatAttachment';
import { CHAT_ATTACHMENT_MAX_BYTES } from '@/hooks/useTeamChat';

import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import {
  useCanUseChat, useChatConversations, useChatMembers, useChatMessages,
} from '@/hooks/useTeamChat';

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
}

export default function AdminChatEquipe() {
  const { user } = useAuth();
  const { allowed, loading: accessLoading } = useCanUseChat();
  const { members } = useChatMembers();
  const {
    conversations, loading, createChannel, openDirect, markRead,
    addParticipants, removeParticipant, renameChannel,
  } = useChatConversations();

  const [activeId, setActiveId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const { messages, sendMessage, editMessage, deleteMessage } = useChatMessages(activeId);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);




  // Diálogos
  const [channelOpen, setChannelOpen] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelMembers, setChannelMembers] = useState<string[]>([]);
  const [directOpen, setDirectOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');

  const myName = useMemo(() => {
    const me = members.find((m) => m.user_id === user?.id);
    return me?.name || user?.email || 'Eu';
  }, [members, user]);

  const active = conversations.find((c) => c.id === activeId) || null;

  useEffect(() => {
    if (!activeId && conversations.length > 0) setActiveId(conversations[0].id);
  }, [conversations, activeId]);

  useEffect(() => {
    if (activeId) markRead(activeId);
  }, [activeId, messages.length, markRead]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeId]);

  const filtered = conversations.filter((c) =>
    c.title.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const addFiles = (files: FileList | File[] | null) => {
    if (!files) return;
    const list = Array.from(files);
    const tooBig = list.filter((f) => f.size > CHAT_ATTACHMENT_MAX_BYTES);
    if (tooBig.length) toast.error('Arquivo acima de 20 MB: ' + tooBig.map((f) => f.name).join(', '));
    const ok = list.filter((f) => f.size <= CHAT_ATTACHMENT_MAX_BYTES);
    if (ok.length) setPendingFiles((prev) => [...prev, ...ok]);
  };

  const handleSend = async () => {
    if ((!draft.trim() && pendingFiles.length === 0) || !activeId) return;
    setSending(true);
    const text = draft;
    const files = pendingFiles;
    setDraft('');
    setPendingFiles([]);
    const res = await sendMessage(text, myName, files);
    setSending(false);
    if (res?.error) toast.error('Não foi possível enviar: ' + res.error);
  };

  const handleSaveEdit = async (id: string) => {
    const res = await editMessage(id, editDraft);
    if (res?.error) return toast.error('Não foi possível salvar: ' + res.error);
    setEditingId(null);
    setEditDraft('');
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    const res = await deleteMessage(deleteId);
    setDeleteId(null);
    if (res?.error) return toast.error('Não foi possível apagar: ' + res.error);
    toast.success('Mensagem apagada');
  };


  const handleCreateChannel = async () => {
    if (!channelName.trim()) return toast.error('Dê um nome ao canal');
    const res = await createChannel(channelName, channelMembers);
    if (res.error) return toast.error('Não foi possível criar o canal: ' + res.error);
    setChannelOpen(false);
    setChannelName('');
    setChannelMembers([]);
    setActiveId(res.id!);
    toast.success('Canal criado');
  };

  const handleOpenDirect = async (otherUserId: string) => {
    const res = await openDirect(otherUserId);
    if (res.error) return toast.error('Não foi possível abrir a conversa: ' + res.error);
    setDirectOpen(false);
    setActiveId(res.id!);
  };

  if (accessLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-[70vh] text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" /> Carregando...
        </div>
      </AdminLayout>
    );
  }

  if (!allowed) {
    return (
      <AdminLayout>
        <div className="p-8 max-w-lg mx-auto text-center space-y-2">
          <MessageSquare className="h-10 w-10 mx-auto text-muted-foreground" />
          <h1 className="text-xl font-semibold">Chat da Equipe</h1>
          <p className="text-muted-foreground">
            Você ainda não tem acesso a esta tela. Peça a um administrador para liberar o
            "Acesso ao Chat da Equipe" no seu cadastro.
          </p>
        </div>
      </AdminLayout>
    );
  }

  const otherMembers = members.filter((m) => m.user_id !== user?.id);
  const activeParticipantIds = new Set(active?.participants.map((p) => p.user_id) || []);

  return (
    <AdminLayout>
      <div className="flex h-[calc(100vh-3rem)]">
        {/* Lista de conversas */}
        <aside className="w-72 border-r flex flex-col shrink-0">
          <div className="p-3 space-y-2 border-b">
            <h1 className="font-semibold flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-primary" /> Chat da Equipe
            </h1>
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-2 top-2.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar conversa"
                className="pl-7 h-8"
              />
            </div>
            <div className="flex gap-2">
              <Dialog open={channelOpen} onOpenChange={setChannelOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" variant="outline" className="flex-1">
                    <Plus className="h-3.5 w-3.5 mr-1" /> Canal
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Novo canal</DialogTitle></DialogHeader>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Nome do canal</Label>
                      <Input
                        value={channelName}
                        onChange={(e) => setChannelName(e.target.value)}
                        placeholder="Ex: Social Media"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Quem participa</Label>
                      <ScrollArea className="h-52 border rounded-md p-2">
                        {otherMembers.length === 0 && (
                          <p className="text-sm text-muted-foreground p-2">
                            Nenhum outro funcionário com acesso ao chat.
                          </p>
                        )}
                        {otherMembers.map((m) => (
                          <label key={m.user_id} className="flex items-center gap-2 py-1.5 cursor-pointer">
                            <Checkbox
                              checked={channelMembers.includes(m.user_id)}
                              onCheckedChange={(v) =>
                                setChannelMembers((prev) =>
                                  v ? [...prev, m.user_id] : prev.filter((id) => id !== m.user_id),
                                )
                              }
                            />
                            <span className="text-sm">{m.name}</span>
                          </label>
                        ))}
                      </ScrollArea>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setChannelOpen(false)}>Cancelar</Button>
                    <Button onClick={handleCreateChannel}>Criar canal</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog open={directOpen} onOpenChange={setDirectOpen}>
                <DialogTrigger asChild>
                  <Button size="sm" variant="outline" className="flex-1">
                    <Plus className="h-3.5 w-3.5 mr-1" /> Conversa
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Nova conversa</DialogTitle></DialogHeader>
                  <ScrollArea className="h-64">
                    {otherMembers.length === 0 && (
                      <p className="text-sm text-muted-foreground p-2">
                        Nenhum outro funcionário com acesso ao chat.
                      </p>
                    )}
                    {otherMembers.map((m) => (
                      <button
                        key={m.user_id}
                        onClick={() => handleOpenDirect(m.user_id)}
                        className="w-full text-left px-3 py-2 rounded-md hover:bg-muted flex items-center gap-2"
                      >
                        <span className="h-7 w-7 rounded-full bg-primary/10 text-primary text-xs flex items-center justify-center">
                          {initials(m.name)}
                        </span>
                        <span className="text-sm">{m.name}</span>
                      </button>
                    ))}
                  </ScrollArea>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <ScrollArea className="flex-1">
            {loading && <p className="p-3 text-sm text-muted-foreground">Carregando conversas...</p>}
            {!loading && filtered.length === 0 && (
              <p className="p-3 text-sm text-muted-foreground">
                Nenhuma conversa ainda. Crie um canal ou uma conversa privada.
              </p>
            )}
            {filtered.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveId(c.id)}
                className={`w-full text-left px-3 py-2.5 border-b flex items-center gap-2 hover:bg-muted/50 ${
                  activeId === c.id ? 'bg-muted' : ''
                }`}
              >
                {c.kind === 'channel'
                  ? <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
                  : <MessageSquare className="h-4 w-4 text-muted-foreground shrink-0" />}
                <span className="text-sm truncate flex-1">{c.title}</span>
                {c.unread > 0 && <Badge className="h-5 min-w-5 justify-center px-1.5">{c.unread}</Badge>}
              </button>
            ))}
          </ScrollArea>
        </aside>

        {/* Conversa */}
        <section className="flex-1 flex flex-col min-w-0">
          {!active && (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              Selecione uma conversa
            </div>
          )}

          {active && (
            <>
              <header className="h-12 border-b flex items-center justify-between px-4 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {active.kind === 'channel' ? <Hash className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
                  <span className="font-medium truncate">{active.title}</span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {active.participants.length} participante{active.participants.length === 1 ? '' : 's'}
                  </span>
                </div>
                {active.kind === 'channel' && (
                  <Dialog
                    open={participantsOpen}
                    onOpenChange={(o) => {
                      setParticipantsOpen(o);
                      if (o) setRenameValue(active.name || '');
                    }}
                  >
                    <DialogTrigger asChild>
                      <Button variant="ghost" size="sm"><Users className="h-4 w-4 mr-1" /> Participantes</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Canal {active.title}</DialogTitle></DialogHeader>
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label>Nome do canal</Label>
                          <div className="flex gap-2">
                            <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} />
                            <Button
                              variant="outline"
                              onClick={async () => {
                                const res = await renameChannel(active.id, renameValue);
                                if (res.error) toast.error(res.error);
                                else toast.success('Nome atualizado');
                              }}
                            >
                              Salvar
                            </Button>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>Pessoas</Label>
                          <ScrollArea className="h-64 border rounded-md p-2">
                            {members.map((m) => {
                              const inside = activeParticipantIds.has(m.user_id);
                              return (
                                <div key={m.user_id} className="flex items-center justify-between py-1.5">
                                  <span className="text-sm">{m.name}</span>
                                  {inside ? (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={async () => {
                                        const res = await removeParticipant(active.id, m.user_id);
                                        if (res.error) toast.error(res.error);
                                      }}
                                    >
                                      {m.user_id === user?.id ? 'Sair' : 'Remover'}
                                    </Button>
                                  ) : (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={async () => {
                                        const res = await addParticipants(active.id, [m.user_id]);
                                        if (res.error) toast.error(res.error);
                                      }}
                                    >
                                      Adicionar
                                    </Button>
                                  )}
                                </div>
                              );
                            })}
                          </ScrollArea>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}
              </header>

              <ScrollArea className="flex-1 p-4">
                <div className="space-y-3 max-w-3xl mx-auto">
                  {messages.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      Nenhuma mensagem ainda. Escreva a primeira.
                    </p>
                  )}
                  {messages.map((m) => {
                    const mine = m.sender_user_id === user?.id;
                    const isEditing = editingId === m.id;
                    return (
                      <div key={m.id} className={`group flex items-center gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
                        {mine && !m.isOptimistic && !isEditing && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 shrink-0"
                                aria-label="Opções da mensagem"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingId(m.id);
                                  setEditDraft(m.body);
                                }}
                              >
                                <Pencil className="h-4 w-4 mr-2" /> Editar
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setDeleteId(m.id)} className="text-destructive">
                                <Trash2 className="h-4 w-4 mr-2" /> Apagar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                        <div className={`max-w-[75%] rounded-lg px-3 py-2 ${mine ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
                          {!mine && (
                            <p className="text-xs font-medium mb-0.5 opacity-80">{m.sender_name || 'Alguém'}</p>
                          )}
                          {isEditing ? (
                            <div className="space-y-2 min-w-[240px]">
                              <Textarea
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSaveEdit(m.id);
                                  }
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingId(null);
                                  }
                                }}
                                rows={2}
                                autoFocus
                                className="text-sm text-foreground bg-background resize-none"
                              />
                              <div className="flex justify-end gap-2">
                                <Button size="sm" variant="ghost" className={mine ? 'text-primary-foreground hover:text-primary-foreground' : ''} onClick={() => setEditingId(null)}>
                                  Cancelar
                                </Button>
                                <Button size="sm" variant="secondary" onClick={() => handleSaveEdit(m.id)}>
                                  Salvar
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {(m.attachment_path || m.localUrl) && (
                                <ChatAttachment
                                  path={m.attachment_path}
                                  name={m.attachment_name}
                                  mime={m.attachment_mime}
                                  size={m.attachment_size}
                                  localUrl={m.localUrl}
                                  mine={mine}
                                />
                              )}
                              {m.body && (
                                <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>
                              )}
                            </>
                          )}
                          <p className={`text-[10px] mt-1 ${mine ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                            {new Date(m.created_at).toLocaleString('pt-BR', {
                              day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                            })}
                            {m.edited_at ? ' · editada' : ''}
                            {m.failed ? ' · falhou' : m.isOptimistic ? ' · enviando' : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                  <div ref={bottomRef} />
                </div>
              </ScrollArea>

              <div
                className="border-t p-3"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addFiles(e.dataTransfer.files);
                }}
              >
                <div className="max-w-3xl mx-auto space-y-2">
                  {pendingFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {pendingFiles.map((f, idx) => {
                        const isImg = f.type.startsWith('image/');
                        return (
                          <div key={`${f.name}-${idx}`} className="relative border rounded p-1 bg-muted/50">
                            {isImg ? (
                              <img
                                src={URL.createObjectURL(f)}
                                alt={f.name}
                                className="h-16 w-16 object-cover rounded"
                              />
                            ) : (
                              <div className="flex items-center gap-2 px-2 h-16 max-w-[180px]">
                                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <span className="text-xs truncate">{f.name}</span>
                              </div>
                            )}
                            <button
                              type="button"
                              aria-label="Remover arquivo"
                              onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                              className="absolute -top-2 -right-2 bg-background border rounded-full p-0.5 shadow"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        addFiles(e.target.files);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    />
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-11 w-11 shrink-0"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={sending}
                      aria-label="Anexar arquivo"
                    >
                      <Paperclip className="h-4 w-4" />
                    </Button>
                    <Textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onPaste={(e) => {
                        const files = Array.from(e.clipboardData.files || []);
                        if (files.length) {
                          e.preventDefault();
                          addFiles(files);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="Escreva uma mensagem..."
                      className="min-h-[44px] max-h-32 resize-none"
                    />
                    <Button
                      onClick={handleSend}
                      disabled={sending || (!draft.trim() && pendingFiles.length === 0)}
                      size="icon"
                      className="h-11 w-11 shrink-0"
                    >
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar mensagem?</AlertDialogTitle>
            <AlertDialogDescription>
              A mensagem será removida da conversa para todos os participantes.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>

  );
}

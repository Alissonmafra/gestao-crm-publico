import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { playNotificationSound } from '@/lib/notificationSound';

export interface ChatMember {
  user_id: string;
  staff_id: string | null;
  name: string;
  email: string;
}

export interface ChatConversation {
  id: string;
  kind: 'channel' | 'direct';
  name: string | null;
  created_by: string | null;
  last_message_at: string;
  participants: Array<{ user_id: string; last_read_at: string }>;
  title: string;
  unread: number;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_user_id: string | null;
  sender_name: string | null;
  body: string;
  created_at: string;
  edited_at?: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_size?: number | null;

  isOptimistic?: boolean;
  failed?: boolean;
  localUrl?: string;
}

export const CHAT_ATTACHMENTS_BUCKET = 'chat-attachments';
export const CHAT_ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

const MSG_SELECT =
  'id, conversation_id, sender_user_id, sender_name, body, created_at, edited_at, attachment_path, attachment_name, attachment_mime, attachment_size';

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/** URL assinada (1h) para abrir/baixar um anexo do chat. */
export async function getChatAttachmentUrl(path: string): Promise<string | null> {
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now()) return cached.url;

  const { data, error } = await supabase.storage
    .from(CHAT_ATTACHMENTS_BUCKET)
    .createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) {
    console.error('Erro ao gerar URL do anexo:', error);
    return null;
  }
  signedUrlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + 55 * 60 * 1000 });
  return data.signedUrl;
}

/** Quem pode usar o chat (funcionário ativo com acesso liberado, dono/admin ou admin global). */
export function useCanUseChat() {
  const { user } = useAuth();
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setAllowed(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [{ data: staff }, { data: role }] = await Promise.all([
          supabase
            .from('agency_staff')
            .select('can_chat, role')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .maybeSingle(),
          supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', user.id)
            .eq('role', 'admin')
            .maybeSingle(),
        ]);
        const ok =
          !!role ||
          !!(staff && (staff.can_chat === true || staff.role === 'owner' || staff.role === 'admin'));
        if (!cancelled) setAllowed(ok);
      } catch (e) {
        console.error('Erro ao verificar acesso ao chat:', e);
        if (!cancelled) setAllowed(false);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return { allowed, loading };
}

export function useChatMembers() {
  const [members, setMembers] = useState<ChatMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc('list_chat_members');
      if (error) console.error('Erro ao carregar membros do chat:', error);
      setMembers(((data as ChatMember[]) || []).filter((m) => !!m.user_id));
      setLoading(false);
    })();
  }, []);

  return { members, loading };
}

export function useChatConversations() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const { members } = useChatMembers();

  const nameByUser = useMemo(() => {
    const map = new Map<string, string>();
    members.forEach((m) => map.set(m.user_id, m.name));
    return map;
  }, [members]);

  const fetchConversations = useCallback(async () => {
    if (!user) return;
    try {
      const { data: mine, error: mineErr } = await supabase
        .from('chat_participants')
        .select('conversation_id, last_read_at')
        .eq('user_id', user.id);
      if (mineErr) throw mineErr;

      const ids = (mine || []).map((r) => r.conversation_id);
      if (ids.length === 0) {
        setConversations([]);
        return;
      }

      const [{ data: convs, error: convErr }, { data: parts }, { data: counts }] = await Promise.all([
        supabase
          .from('chat_conversations')
          .select('id, kind, name, created_by, last_message_at')
          .in('id', ids)
          .order('last_message_at', { ascending: false }),
        supabase.from('chat_participants').select('conversation_id, user_id, last_read_at').in('conversation_id', ids),
        supabase.from('chat_messages').select('id, conversation_id, created_at, sender_user_id').in('conversation_id', ids),
      ]);
      if (convErr) throw convErr;

      const readAt = new Map<string, string>();
      (mine || []).forEach((r) => readAt.set(r.conversation_id, r.last_read_at));

      const list: ChatConversation[] = (convs || []).map((c: any) => {
        const participants = (parts || [])
          .filter((p: any) => p.conversation_id === c.id)
          .map((p: any) => ({ user_id: p.user_id, last_read_at: p.last_read_at }));

        const others = participants.filter((p) => p.user_id !== user.id);
        const title =
          c.kind === 'direct'
            ? nameByUser.get(others[0]?.user_id || '') || 'Conversa'
            : c.name || 'Canal';

        const since = readAt.get(c.id);
        const unread = (counts || []).filter(
          (m: any) =>
            m.conversation_id === c.id &&
            m.sender_user_id !== user.id &&
            (!since || new Date(m.created_at) > new Date(since)),
        ).length;

        return {
          id: c.id,
          kind: c.kind,
          name: c.name,
          created_by: c.created_by,
          last_message_at: c.last_message_at,
          participants,
          title,
          unread,
        };
      });

      setConversations(list);
    } catch (e) {
      console.error('Erro ao carregar conversas:', e);
    } finally {
      setLoading(false);
    }
  }, [user, nameByUser]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Atualiza a lista quando chega qualquer mensagem nova
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel('team-chat-conversations')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (payload) => {
        const msg = payload.new as ChatMessage;
        if (msg.sender_user_id !== user.id) playNotificationSound();
        fetchConversations();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchConversations]);

  const createChannel = useCallback(
    async (name: string, participantUserIds: string[]) => {
      if (!user) return { error: 'Não autenticado' };
      const { data: conv, error } = await supabase
        .from('chat_conversations')
        .insert({ kind: 'channel', name: name.trim(), created_by: user.id })
        .select('id')
        .single();
      if (error) return { error: error.message };

      const unique = Array.from(new Set([user.id, ...participantUserIds]));
      const staffByUser = new Map(members.map((m) => [m.user_id, m.staff_id]));
      const { error: pErr } = await supabase.from('chat_participants').insert(
        unique.map((uid) => ({
          conversation_id: conv.id,
          user_id: uid,
          staff_id: staffByUser.get(uid) || null,
        })),
      );
      if (pErr) return { error: pErr.message };
      await fetchConversations();
      return { id: conv.id as string };
    },
    [user, members, fetchConversations],
  );

  const openDirect = useCallback(
    async (otherUserId: string) => {
      const { data, error } = await supabase.rpc('get_or_create_direct_chat', {
        _other_user_id: otherUserId,
      });
      if (error) return { error: error.message };
      await fetchConversations();
      return { id: data as string };
    },
    [fetchConversations],
  );

  const markRead = useCallback(
    async (conversationId: string) => {
      if (!user) return;
      await supabase
        .from('chat_participants')
        .update({ last_read_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .eq('user_id', user.id);
      setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)));
    },
    [user],
  );

  const addParticipants = useCallback(
    async (conversationId: string, userIds: string[]) => {
      const staffByUser = new Map(members.map((m) => [m.user_id, m.staff_id]));
      const { error } = await supabase.from('chat_participants').insert(
        userIds.map((uid) => ({
          conversation_id: conversationId,
          user_id: uid,
          staff_id: staffByUser.get(uid) || null,
        })),
      );
      if (error) return { error: error.message };
      await fetchConversations();
      return {};
    },
    [members, fetchConversations],
  );

  const removeParticipant = useCallback(
    async (conversationId: string, userId: string) => {
      const { error } = await supabase
        .from('chat_participants')
        .delete()
        .eq('conversation_id', conversationId)
        .eq('user_id', userId);
      if (error) return { error: error.message };
      await fetchConversations();
      return {};
    },
    [fetchConversations],
  );

  const renameChannel = useCallback(
    async (conversationId: string, name: string) => {
      const { error } = await supabase
        .from('chat_conversations')
        .update({ name: name.trim() })
        .eq('id', conversationId);
      if (error) return { error: error.message };
      await fetchConversations();
      return {};
    },
    [fetchConversations],
  );

  return {
    conversations,
    loading,
    refetch: fetchConversations,
    createChannel,
    openDirect,
    markRead,
    addParticipants,
    removeParticipant,
    renameChannel,
  };
}

export function useChatMessages(conversationId: string | null) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchMessages = useCallback(async () => {
    if (!conversationId) {
      setMessages([]);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('chat_messages')
      .select(MSG_SELECT)
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    if (error) console.error('Erro ao carregar mensagens:', error);
    setMessages((data as ChatMessage[]) || []);
    setLoading(false);
  }, [conversationId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`team-chat-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            const optimisticIdx = prev.findIndex(
              (m) => m.isOptimistic && m.body === incoming.body && m.sender_user_id === incoming.sender_user_id,
            );
            if (optimisticIdx !== -1) {
              const copy = [...prev];
              copy[optimisticIdx] = incoming;
              return copy;
            }
            return [...prev, incoming];
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'chat_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as ChatMessage;
          setMessages((prev) => prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)));
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'chat_messages',
        },
        (payload) => {
          const removedId = (payload.old as { id?: string })?.id;
          if (!removedId) return;
          setMessages((prev) => prev.filter((m) => m.id !== removedId));
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId]);

  const sendMessage = useCallback(
    async (body: string, senderName: string, files?: File[]) => {
      if (!conversationId || !user) return;
      const text = body.trim();
      const list = files ?? [];
      if (!text && list.length === 0) return;

      // Sem anexos: mensagem simples
      if (list.length === 0) {
        const tempId = crypto.randomUUID();
        const optimistic: ChatMessage = {
          id: tempId,
          conversation_id: conversationId,
          sender_user_id: user.id,
          sender_name: senderName,
          body: text,
          created_at: new Date().toISOString(),
          edited_at: null,
          isOptimistic: true,
        };
        setMessages((prev) => [...prev, optimistic]);

        const { data, error } = await supabase
          .from('chat_messages')
          .insert({
            conversation_id: conversationId,
            sender_user_id: user.id,
            sender_name: senderName,
            body: text,
          })
          .select(MSG_SELECT)
          .single();

        if (error) {
          console.error('Erro ao enviar mensagem:', error);
          setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, failed: true } : m)));
          return { error: error.message };
        }

        setMessages((prev) => prev.map((m) => (m.id === tempId ? (data as ChatMessage) : m)));
        return {};
      }

      // Com anexos: uma mensagem por arquivo (legenda vai na primeira)
      let firstError: string | undefined;

      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        const caption = i === 0 ? text : '';

        if (file.size > CHAT_ATTACHMENT_MAX_BYTES) {
          firstError = firstError ?? `"${file.name}" passa de 20 MB`;
          continue;
        }

        const tempId = crypto.randomUUID();
        const isImage = (file.type || '').startsWith('image/');
        const optimistic: ChatMessage = {
          id: tempId,
          conversation_id: conversationId,
          sender_user_id: user.id,
          sender_name: senderName,
          body: caption,
          created_at: new Date().toISOString(),
          edited_at: null,
          attachment_name: file.name,
          attachment_mime: file.type || null,
          attachment_size: file.size,
          isOptimistic: true,
          localUrl: isImage ? URL.createObjectURL(file) : undefined,
        };
        setMessages((prev) => [...prev, optimistic]);

        const safeName = file.name.replace(/[^\w.\-]+/g, '_');
        const path = `${conversationId}/${crypto.randomUUID()}-${safeName}`;

        const { error: upErr } = await supabase.storage
          .from(CHAT_ATTACHMENTS_BUCKET)
          .upload(path, file, { contentType: file.type || undefined, upsert: false });

        if (upErr) {
          console.error('Erro ao enviar arquivo:', upErr);
          firstError = firstError ?? upErr.message;
          setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, failed: true } : m)));
          continue;
        }

        const { data, error } = await supabase
          .from('chat_messages')
          .insert({
            conversation_id: conversationId,
            sender_user_id: user.id,
            sender_name: senderName,
            body: caption,
            attachment_path: path,
            attachment_name: file.name,
            attachment_mime: file.type || null,
            attachment_size: file.size,
          })
          .select(MSG_SELECT)
          .single();

        if (error) {
          console.error('Erro ao enviar mensagem com anexo:', error);
          firstError = firstError ?? error.message;
          await supabase.storage.from(CHAT_ATTACHMENTS_BUCKET).remove([path]);
          setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, failed: true } : m)));
          continue;
        }

        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...(data as ChatMessage), localUrl: m.localUrl } : m)),
        );
      }

      return firstError ? { error: firstError } : {};
    },
    [conversationId, user],
  );

  const editMessage = useCallback(
    async (id: string, body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return { error: 'Mensagem vazia' };
      const previous = messages.find((m) => m.id === id);
      if (!previous || previous.body === trimmed) return {};

      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, body: trimmed, edited_at: new Date().toISOString() } : m)),
      );

      const { error } = await supabase
        .from('chat_messages')
        .update({ body: trimmed, edited_at: new Date().toISOString() })
        .eq('id', id);

      if (error) {
        console.error('Erro ao editar mensagem:', error);
        setMessages((prev) => prev.map((m) => (m.id === id ? previous : m)));
        return { error: error.message };
      }
      return {};
    },
    [messages],
  );

  const deleteMessage = useCallback(
    async (id: string) => {
      const previous = messages;
      const target = messages.find((m) => m.id === id);
      setMessages((prev) => prev.filter((m) => m.id !== id));

      const { error } = await supabase.from('chat_messages').delete().eq('id', id);
      if (error) {
        console.error('Erro ao apagar mensagem:', error);
        setMessages(previous);
        return { error: error.message };
      }
      if (target?.attachment_path) {
        await supabase.storage.from(CHAT_ATTACHMENTS_BUCKET).remove([target.attachment_path]);
      }
      return {};
    },
    [messages],
  );

  return { messages, loading, sendMessage, editMessage, deleteMessage, refetch: fetchMessages };
}


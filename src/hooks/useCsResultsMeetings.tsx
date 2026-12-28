import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type CsResultsMeeting = {
  id: string;
  client_id: string;
  account_id: string | null;
  scheduled_date: string;
  scheduled_time: string | null;
  duration_minutes: number;
  held: boolean | null;
  participant_staff_ids: string[];
  client_emails: string[];
  organizer_staff_id: string | null;
  google_event_id: string | null;
  meet_link: string | null;
  sync_error: string | null;
  notes: string | null;
  created_at: string;
};

export type MeetingInput = {
  client_id: string;
  account_id: string | null;
  scheduled_date: string;
  scheduled_time: string | null;
  duration_minutes: number;
  held: boolean | null;
  participant_staff_ids: string[];
  client_emails: string[];
  organizer_staff_id: string | null;
  notes: string | null;
};

const QUERY_KEY = ['cs-results-meetings'];

/** Chama o cs-results-meeting-calendar; nunca estoura — quem chama decide o que fazer com ok:false. */
async function chamarCalendario(acao: 'agendar' | 'remarcar' | 'cancelar', meetingId: string) {
  const { data, error } = await supabase.functions.invoke('cs-results-meeting-calendar', {
    body: { acao, meeting_id: meetingId },
  });
  if (error) {
    // A lib só devolve "Edge Function returned a non-2xx status code" em
    // error.message — o motivo de verdade vem no corpo JSON da resposta.
    let motivo = error.message;
    const contexto = (error as { context?: Response }).context;
    if (contexto && typeof contexto.json === 'function') {
      try {
        const corpo = await contexto.clone().json();
        if (corpo?.error) motivo = corpo.error;
      } catch { /* corpo não era JSON, mantém a mensagem padrão */ }
    }
    return { ok: false, error: motivo };
  }
  return (data || { ok: false, error: 'Sem resposta.' }) as { ok: boolean; error?: string };
}

export function useCsResultsMeetings() {
  const queryClient = useQueryClient();

  const { data: meetings = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cs_results_meetings')
        .select('*')
        .order('scheduled_date', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as CsResultsMeeting[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const createMeeting = useMutation({
    mutationFn: async (input: MeetingInput) => {
      const { data, error } = await supabase.from('cs_results_meetings').insert(input as any).select('id').single();
      if (error) throw error;
      if (input.scheduled_time) {
        const r = await chamarCalendario('agendar', data.id);
        if (!r.ok) throw new Error(`Reunião salva, mas o convite do Google não saiu: ${r.error || 'erro desconhecido'}`);
      }
    },
    onSuccess: () => {
      invalidate();
      toast.success('Reunião registrada');
    },
    onError: (e: Error) => { invalidate(); toast.error(e.message || 'Erro ao registrar reunião'); },
  });

  const updateMeeting = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<MeetingInput>) => {
      const { data: antes } = await supabase.from('cs_results_meetings').select('scheduled_time, google_event_id').eq('id', id).single();
      const { error } = await supabase.from('cs_results_meetings').update(updates as any).eq('id', id);
      if (error) throw error;
      const tinhaEvento = !!antes?.google_event_id;
      const vaiTerHorario = updates.scheduled_time !== undefined ? !!updates.scheduled_time : !!antes?.scheduled_time;
      let r: { ok: boolean; error?: string } | null = null;
      if (!vaiTerHorario && tinhaEvento) r = await chamarCalendario('cancelar', id);
      else if (vaiTerHorario && tinhaEvento) r = await chamarCalendario('remarcar', id);
      else if (vaiTerHorario && !tinhaEvento) r = await chamarCalendario('agendar', id);
      if (r && !r.ok) throw new Error(`Reunião atualizada, mas o Google Calendar não sincronizou: ${r.error || 'erro desconhecido'}`);
    },
    onSuccess: () => {
      invalidate();
      toast.success('Reunião atualizada');
    },
    onError: (e: Error) => { invalidate(); toast.error(e.message || 'Erro ao atualizar'); },
  });

  const deleteMeeting = useMutation({
    mutationFn: async (id: string) => {
      await chamarCalendario('cancelar', id);
      const { error } = await supabase.from('cs_results_meetings').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Reunião excluída');
    },
    onError: (e: Error) => toast.error('Erro ao excluir: ' + e.message),
  });

  /** Tenta de novo sincronizar com o Google uma reunião que ficou com sync_error. */
  const retrySync = useMutation({
    mutationFn: async (meeting: CsResultsMeeting) => {
      const r = await chamarCalendario(meeting.google_event_id ? 'remarcar' : 'agendar', meeting.id);
      if (!r.ok) throw new Error(r.error || 'Erro desconhecido');
    },
    onSuccess: () => { invalidate(); toast.success('Sincronizado com o Google Calendar'); },
    onError: (e: Error) => { invalidate(); toast.error('Ainda não deu: ' + e.message); },
  });

  return { meetings, isLoading, createMeeting, updateMeeting, deleteMeeting, retrySync };
}

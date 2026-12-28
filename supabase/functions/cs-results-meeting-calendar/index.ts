// CALENDÁRIO DAS REUNIÕES DE RESULTADOS (CS) — cria/atualiza/cancela o
// evento de verdade no Google Calendar (com link do Meet) quando uma
// reunião de cs_results_meetings ganha horário.
//
// O registro em si é escrito direto pelo front (RLS de is_agency_member já
// libera); esta função só fala com o Google e devolve
// google_event_id/meet_link/sync_error pro front salvar na linha.
//
// UMA função, POST {acao, meeting_id}:
//   agendar    cria o evento (idempotente: se já tem google_event_id, remarca)
//   remarcar   atualiza data/hora/participantes/notas de um evento já criado
//   cancelar   cancela o evento no Google — antes de apagar a linha, ou
//              quando o horário é removido de uma reunião já agendada
//
// ORGANIZADOR: agency_staff.email de meeting.organizer_staff_id (sugerido
// pelo front = cs_responsible_id do cliente) — o convite sai da conta dele,
// "agindo como" ele via a mesma delegação em todo o domínio do
// commercial-meetings (conta de serviço em GOOGLE_MEET_SA_KEY_JSON,
// mecânica em _shared/google-service-account.ts), só que com o escopo de
// ESCRITA (calendar.events), não o de leitura.
//
// Falha do Google nunca derruba a ação: fica em cs_results_meetings.sync_error,
// a tela mostra "Tentar de novo" em vez de travar o CS.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { ErroGoogleAuth, tokenComoUsuario as tokenGoogleComoUsuario } from '../_shared/google-service-account.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

class ErroTela extends Error {
  constructor(msg: string, public status = 400) { super(msg); }
}

const DOMINIO = '@example.com';
const ESCOPOS = 'https://www.googleapis.com/auth/calendar.events';
const SEM_GOOGLE = 'Acesso ao Google ainda não liberado no Workspace para criar reuniões (delegação em todo o domínio, escopo calendar.events). Agende direto pelo Google Calendar por enquanto.';

const texto = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

async function tokenComoUsuario(usuario: string): Promise<string> {
  try { return await tokenGoogleComoUsuario(usuario, ESCOPOS, SEM_GOOGLE); }
  catch (e) { if (e instanceof ErroGoogleAuth) throw new ErroTela(e.message, e.status); throw e; }
}

type Meeting = {
  id: string; client_id: string; scheduled_date: string; scheduled_time: string | null;
  duration_minutes: number | null; participant_staff_ids: string[] | null; client_emails: string[] | null;
  organizer_staff_id: string | null; google_event_id: string | null; notes: string | null;
};

type Staff = { id: string; email: string; name: string };

async function dadosDoEvento(db: ReturnType<typeof createClient>, m: Meeting) {
  const { data: cliente } = await db.from('agency_clients').select('id, name').eq('id', m.client_id).single();
  const idsStaff = [...new Set([...(m.participant_staff_ids || []), m.organizer_staff_id].filter(Boolean))] as string[];
  const { data: staffRows } = idsStaff.length
    ? await db.from('agency_staff').select('id, email, name').in('id', idsStaff)
    : { data: [] as Staff[] };
  const staffById = new Map(((staffRows || []) as Staff[]).map((s) => [s.id, s]));
  const organizador = m.organizer_staff_id ? staffById.get(m.organizer_staff_id) : undefined;
  if (!organizador?.email || !texto(organizador.email).toLowerCase().endsWith(DOMINIO)) {
    throw new ErroTela('Escolha um organizador com e-mail @example.com para gerar o convite com Meet.');
  }
  const emailsEquipe = (m.participant_staff_ids || [])
    .map((id) => staffById.get(id)?.email)
    .filter((e): e is string => !!e);
  return { clienteNome: texto(cliente?.name) || 'cliente', organizadorEmail: texto(organizador.email).toLowerCase(), emailsEquipe };
}

function montarCorpoEvento(m: Meeting, clienteNome: string, emailsEquipe: string[], comConferencia: boolean) {
  if (!m.scheduled_time) throw new ErroTela('Defina o horário da reunião antes de gerar o convite.');
  const inicio = new Date(`${m.scheduled_date}T${m.scheduled_time}`);
  if (Number.isNaN(inicio.getTime())) throw new ErroTela('Data/horário da reunião inválidos.');
  const fim = new Date(inicio.getTime() + (m.duration_minutes || 60) * 60_000);
  const attendees = [...new Set([...emailsEquipe, ...(m.client_emails || [])])].filter(Boolean).map((email) => ({ email }));
  return {
    summary: `Reunião de Resultados — ${clienteNome}`,
    description: m.notes || undefined,
    start: { dateTime: inicio.toISOString(), timeZone: 'America/Sao_Paulo' },
    end: { dateTime: fim.toISOString(), timeZone: 'America/Sao_Paulo' },
    attendees,
    ...(comConferencia
      ? { conferenceData: { createRequest: { requestId: `crm-${m.id}-${Date.now()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } } }
      : {}),
  };
}

function extrairMeet(evento: any): string | null {
  const entrada = (evento?.conferenceData?.entryPoints || []).find((e: any) => e.entryPointType === 'video');
  return texto(entrada?.uri) || texto(evento?.hangoutLink) || null;
}

async function chamarCalendar(metodo: string, url: string, token: string, corpo?: unknown) {
  const r = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const msg = texto(j?.error?.message) || `HTTP ${r.status}`;
    throw new Error(`Calendar: ${msg}`);
  }
  return j;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const chaveServico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const db = createClient(url, chaveServico, { auth: { persistSession: false } });
    const auth = req.headers.get('Authorization') || '';
    const corpo = await req.json().catch(() => ({})) as Record<string, unknown>;
    const acao = texto(corpo.acao);
    const meetingId = texto(corpo.meeting_id);
    if (!meetingId) throw new ErroTela('meeting_id obrigatório.');
    if (!['agendar', 'remarcar', 'cancelar'].includes(acao)) throw new ErroTela('Ação inválida.');

    const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } }, auth: { persistSession: false },
    });
    const { data: u } = await comoUsuario.auth.getUser();
    if (!u?.user) return json({ ok: false, error: 'Faça login de novo.' }, 401);
    const { data: membro } = await comoUsuario.rpc('is_agency_member');
    if (membro !== true) return json({ ok: false, error: 'Só a equipe da agência mexe nas Reuniões de Resultados.' }, 403);

    const { data: m, error: eM } = await db.from('cs_results_meetings').select('*').eq('id', meetingId).single();
    if (eM || !m) throw new ErroTela('Reunião não encontrada.', 404);
    const meeting = m as unknown as Meeting;

    const marcarErro = async (erro: string) => {
      await db.from('cs_results_meetings').update({ sync_error: erro }).eq('id', meetingId);
    };

    if (acao === 'cancelar') {
      if (!meeting.google_event_id) {
        await db.from('cs_results_meetings').update({ google_event_id: null, meet_link: null, sync_error: null }).eq('id', meetingId);
        return json({ ok: true, jaCancelada: true });
      }
      const { organizadorEmail } = await dadosDoEvento(db, meeting);
      const token = await tokenComoUsuario(organizadorEmail);
      try {
        await chamarCalendar(
          'DELETE',
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${meeting.google_event_id}?sendUpdates=all`,
          token,
        );
      } catch (e) {
        // evento já apagado no Google (404) não é erro pra quem está cancelando
        if (!/404|not found/i.test(texto((e as Error)?.message))) throw e;
      }
      await db.from('cs_results_meetings').update({ google_event_id: null, meet_link: null, sync_error: null }).eq('id', meetingId);
      return json({ ok: true });
    }

    // agendar/remarcar
    const { clienteNome, organizadorEmail, emailsEquipe } = await dadosDoEvento(db, meeting);
    const token = await tokenComoUsuario(organizadorEmail);
    try {
      let evento: any;
      if (acao === 'remarcar' && meeting.google_event_id) {
        evento = await chamarCalendar(
          'PATCH',
          `https://www.googleapis.com/calendar/v3/calendars/primary/events/${meeting.google_event_id}?sendUpdates=all`,
          token,
          montarCorpoEvento(meeting, clienteNome, emailsEquipe, false),
        );
      } else {
        evento = await chamarCalendar(
          'POST',
          'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all',
          token,
          montarCorpoEvento(meeting, clienteNome, emailsEquipe, true),
        );
      }
      const meetLink = extrairMeet(evento);
      await db.from('cs_results_meetings')
        .update({ google_event_id: texto(evento.id) || meeting.google_event_id, meet_link: meetLink, sync_error: null })
        .eq('id', meetingId);
      return json({ ok: true, googleEventId: evento.id, meetLink });
    } catch (e) {
      const msg = e instanceof ErroTela ? e.message : texto((e as Error)?.message || e);
      await marcarErro(msg.slice(0, 300));
      if (e instanceof ErroTela) throw e;
      return json({ ok: false, error: msg.slice(0, 300) }, 502);
    }
  } catch (e) {
    if (e instanceof ErroTela) return json({ ok: false, error: e.message }, e.status);
    console.error('cs-results-meeting-calendar:', e);
    return json({ ok: false, error: 'Erro interno.' }, 500);
  }
});

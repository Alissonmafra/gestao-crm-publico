import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { SUBTIPO_INTERNO, type ReuniaoComercial, type TarefaSugerida } from '@/lib/comercial/reunioes';

/**
 * Reuniões comerciais (Fase 4): leitura direta das tabelas
 * commercial_meetings / commercial_meeting_transcripts e os pedidos à edge
 * function commercial-meetings. Sem Realtime: enquanto alguma reunião
 * visível está "processando", as listas se atualizam a cada 5 s.
 */

const db = supabase as any;
const CHAVE = ['commercial-meetings'] as const;
/** Igual ao servidor: "processando" há mais que isto morreu no meio. */
const PROCESSANDO_VENCE_MS = 10 * 60_000;
const INTERVALO_MS = 5_000;

type Linha = { id: string; data: Record<string, any>; inicio: string; ignorada: boolean; status: string; created_at: string; updated_at: string };
const COLUNAS = 'id, data, inicio, ignorada, status, created_at, updated_at';

function paraReuniao(l: Linha): ReuniaoComercial {
  let status = l.status as ReuniaoComercial['status'];
  let erro = l.data?.erro as string | undefined;
  if (status === 'processando' && Date.now() - Date.parse(l.updated_at) > PROCESSANDO_VENCE_MS) {
    status = 'erro';
    erro = 'O resumo parou no meio. Tente de novo.';
  }
  return {
    criadoEm: l.created_at,
    ...l.data,
    id: l.id,
    titulo: String(l.data?.titulo || '(sem título)'),
    inicio: String(l.data?.inicio || l.inicio),
    status,
    erro,
    ignorada: l.ignorada,
    atualizadoEm: l.updated_at,
  } as ReuniaoComercial;
}

const algumaProcessando = (lista?: ReuniaoComercial[] | ReuniaoComercial | null) =>
  (Array.isArray(lista) ? lista : lista ? [lista] : []).some((r) => r.status === 'processando');

/** As reuniões mais recentes (por início), até `limite`. */
export function useReunioesComerciais(limite = 150, opts?: { enabled?: boolean }) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [...CHAVE, 'lista', limite],
    enabled: !!user?.id && (opts?.enabled ?? true),
    queryFn: async (): Promise<ReuniaoComercial[]> => {
      const { data, error } = await db
        .from('commercial_meetings')
        .select(COLUNAS)
        .order('inicio', { ascending: false })
        .limit(limite);
      if (error) throw error;
      return (data as Linha[]).map(paraReuniao);
    },
    refetchInterval: (query: any) => (algumaProcessando(query.state.data) ? INTERVALO_MS : false),
  });
  return { data: q.data ?? null, isLoading: q.isLoading, error: q.error, refetch: q.refetch };
}

/**
 * Reuniões de ROTINA com cliente (onboarding, kick off, resultados,
 * alinhamento): mesma tabela, mas tipo='outra' + a IA confirmou que é
 * reunião de cliente. Viram "não comercial" (ignorada=true) sozinhas, por
 * isso a lista aqui é o oposto da tela de Reuniões Comerciais. Reuniões
 * internas da equipe (sem cliente) também entram aqui quando alguém marca
 * à mão o subtipo "Alinhamento da equipe" — mesmo sem ehReuniaoDeCliente.
 */
export function useReunioesCliente(limite = 150) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [...CHAVE, 'cliente', limite],
    enabled: !!user?.id,
    queryFn: async (): Promise<ReuniaoComercial[]> => {
      const { data, error } = await db
        .from('commercial_meetings')
        .select(COLUNAS)
        .eq('ignorada', true)
        .order('inicio', { ascending: false })
        .limit(limite);
      if (error) throw error;
      return (data as Linha[]).map(paraReuniao)
        .filter((r) => r.tipo === 'outra' && (r.ehReuniaoDeCliente === true || r.subTipoCliente === SUBTIPO_INTERNO));
    },
    refetchInterval: (query: any) => (algumaProcessando(query.state.data) ? INTERVALO_MS : false),
  });
  return { data: q.data ?? null, isLoading: q.isLoading, error: q.error, refetch: q.refetch };
}

/** Uma reunião pelo id (null se não existe). Atualiza sozinha enquanto está processando. */
export function useReuniaoComercial(id: string | null | undefined) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [...CHAVE, 'uma', id],
    enabled: !!user?.id && !!id,
    queryFn: () => buscarReuniao(id as string),
    refetchInterval: (query: any) => (algumaProcessando(query.state.data) ? INTERVALO_MS : false),
  });
  return { data: q.data, isLoading: q.isLoading };
}

export async function buscarReuniao(id: string): Promise<ReuniaoComercial | null> {
  const { data, error } = await db.from('commercial_meetings').select(COLUNAS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? paraReuniao(data as Linha) : null;
}

/** A transcrição inteira — só quando pedida (é grande). */
export function useTranscricaoReuniao(id: string | null | undefined, enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...CHAVE, 'transcricao', id],
    enabled: !!user?.id && !!id && enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<{ texto: string } | null> => {
      const { data, error } = await db
        .from('commercial_meeting_transcripts')
        .select('texto')
        .eq('meeting_id', id)
        .maybeSingle();
      if (error) throw error;
      return data ? { texto: String(data.texto || '') } : null;
    },
  });
}

/**
 * As reuniões acontecendo AGORA (status='em-andamento'), de qualquer conta
 * configurada — comercial ou de cliente, a IA só decide isso depois que a
 * reunião termina. Atualiza sozinha a cada 30s (a varredura roda de hora em
 * hora; "Sincronizar agora" refaz na hora). Só as últimas 6h: registro do
 * Meet que nunca recebe "fim" (acontece às vezes) ficaria "em-andamento"
 * pra sempre, senão.
 */
export function useReunioesAoVivo() {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [...CHAVE, 'ao-vivo'],
    enabled: !!user?.id,
    queryFn: async (): Promise<ReuniaoComercial[]> => {
      const desde = new Date(Date.now() - 6 * 60 * 60_000).toISOString();
      const { data, error } = await db
        .from('commercial_meetings')
        .select(COLUNAS)
        .eq('status', 'em-andamento')
        .gte('inicio', desde)
        .order('inicio', { ascending: false });
      if (error) throw error;
      return (data as Linha[]).map(paraReuniao);
    },
    refetchInterval: 30_000,
  });
  return { data: q.data ?? null, isLoading: q.isLoading };
}

/** Recarrega todas as listas/consultas de reuniões. */
export function useRecarregarReunioes() {
  const qc = useQueryClient();
  return useCallback(() => qc.invalidateQueries({ queryKey: CHAVE }), [qc]);
}

/**
 * Marca "não é comercial", corrige o tipo e/ou renomeia o título. Só essas
 * chaves passam (o gatilho do banco barra o resto).
 */
export function useMarcarReuniao() {
  const recarregar = useRecarregarReunioes();
  return useCallback(async (id: string, patch: {
    ignorada?: boolean; ignoradaManual?: boolean;
    tipo?: string; tipoManual?: boolean; tipoCorrigidoPor?: string;
    titulo?: string; tituloManual?: boolean; tituloCorrigidoPor?: string;
    subTipoCliente?: string | null; subTipoClienteManual?: boolean; subTipoCorrigidoPor?: string;
    tarefasSugeridas?: TarefaSugerida[];
  }) => {
    const { data, error } = await db.rpc('commercial_meeting_patch', { p_id: id, p_patch: patch });
    if (error) throw error;
    if (data !== true) throw new Error('reunião não encontrada ou sem permissão');
    await recarregar();
  }, [recarregar]);
}

/**
 * Aprova uma tarefa sugerida numa reunião: cria a tarefa de verdade em
 * agency_tasks (com o cliente e o responsável escolhidos) e marca a
 * sugestão como aprovada, com o id da tarefa criada. Nada sobe sozinho —
 * só quando a equipe aprova aqui.
 */
export function useAprovarTarefaSugerida() {
  const { user } = useAuth();
  const recarregar = useRecarregarReunioes();
  return useMutation({
    mutationFn: async (vars: {
      reuniao: ReuniaoComercial; tarefa: TarefaSugerida; accountId?: string | null; responsavelId?: string | null;
      clienteResponsavel?: boolean;
    }) => {
      const { reuniao, tarefa, accountId, responsavelId, clienteResponsavel } = vars;
      const { data: tarefaCriada, error: eTask } = await db
        .from('agency_tasks')
        .insert({
          title: tarefa.titulo,
          description: tarefa.descricao || null,
          account_id: accountId || null,
          assigned_to_staff_id: clienteResponsavel ? null : responsavelId || null,
          client_responsible: !!clienteResponsavel,
          area: 'administrativo',
          observations: `Veio da reunião "${reuniao.titulo}" (${new Date(reuniao.inicio).toLocaleDateString('pt-BR')}).`,
          created_by: user?.id ?? null,
        })
        .select('id')
        .single();
      if (eTask) throw eTask;
      const tarefasAtualizadas = (reuniao.tarefasSugeridas || []).map((t) =>
        t.id === tarefa.id ? { ...t, status: 'aprovada' as const, accountId: accountId || null, responsavelId: responsavelId || null, taskId: tarefaCriada.id } : t);
      const { data, error } = await db.rpc('commercial_meeting_patch', { p_id: reuniao.id, p_patch: { tarefasSugeridas: tarefasAtualizadas } });
      if (error) throw error;
      if (data !== true) throw new Error('reunião não encontrada ou sem permissão');
    },
    onSuccess: () => { recarregar(); toast.success('Tarefa criada na Gestão de Tarefas'); },
    onError: (e: Error) => toast.error('Não deu para aprovar a tarefa', { description: e.message }),
  });
}

/** Rejeita uma tarefa sugerida — não cria nada, só marca como rejeitada. */
export function useRejeitarTarefaSugerida() {
  const recarregar = useRecarregarReunioes();
  return useMutation({
    mutationFn: async (vars: { reuniao: ReuniaoComercial; tarefa: TarefaSugerida }) => {
      const { reuniao, tarefa } = vars;
      const tarefasAtualizadas = (reuniao.tarefasSugeridas || []).map((t) =>
        t.id === tarefa.id ? { ...t, status: 'rejeitada' as const } : t);
      const { data, error } = await db.rpc('commercial_meeting_patch', { p_id: reuniao.id, p_patch: { tarefasSugeridas: tarefasAtualizadas } });
      if (error) throw error;
      if (data !== true) throw new Error('reunião não encontrada ou sem permissão');
    },
    onSuccess: () => recarregar(),
    onError: (e: Error) => toast.error('Não deu para descartar a tarefa', { description: e.message }),
  });
}

// ---------------------------------------------------------------------------
// Pedidos à edge function
// ---------------------------------------------------------------------------

export interface GrupoDoMeet {
  id: string
  titulo: string
  inicio: string
  registros: string[]
  status: 'em-andamento' | 'pronta' | 'em-preparo' | 'sem-transcricao'
  transcritos: number
  noModulo: boolean
}

export type PedidoReunioes =
  | { acao: 'listar'; dias: number; conta?: string }
  | { acao: 'processar'; registros: string[]; titulo: string; inicio: string; conta?: string }
  | { acao: 'sincronizar' }
  | { acao: 'colar'; texto: string; titulo: string; data: string };

/** Chama a função; erro vira Error com a mensagem em português que ela devolveu. */
export async function pedirReunioes<T = any>(pedido: PedidoReunioes): Promise<T> {
  const { data, error } = await supabase.functions.invoke('commercial-meetings', { body: pedido });
  if (error) {
    let msg = 'Não deu para falar com o servidor. Tente de novo.';
    try {
      const corpo = await (error as any).context?.json?.();
      if (corpo?.error) msg = String(corpo.error);
    } catch { /* corpo não era JSON */ }
    throw new Error(msg);
  }
  if (data && data.ok === false) throw new Error(String(data.error || 'Erro desconhecido.'));
  return data as T;
}

// ---------------------------------------------------------------------------
// Configuração (commercial_script 'reunioes-config')
// ---------------------------------------------------------------------------

export interface ConfigReunioes { contas: string[]; padroes: string[] }
export const DOMINIO_REUNIOES = '@example.com';
export const CONFIG_REUNIOES_PADRAO: ConfigReunioes = {
  contas: ['admin@example.com'],
  padroes: ['& sua agência'],
};

export function useConfigReunioes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['commercial-script', 'reunioes-config'],
    enabled: !!user?.id,
    queryFn: async (): Promise<ConfigReunioes & { salva: boolean }> => {
      const { data, error } = await db.from('commercial_script').select('content').eq('id', 'reunioes-config').maybeSingle();
      if (error) throw error;
      const c = (data?.content || {}) as Partial<ConfigReunioes>;
      const contas = Array.isArray(c.contas) ? c.contas.map(String).filter(Boolean) : [];
      const padroes = Array.isArray(c.padroes) ? c.padroes.map(String).filter(Boolean) : [];
      return {
        contas: contas.length ? contas : CONFIG_REUNIOES_PADRAO.contas,
        padroes: padroes.length ? padroes : CONFIG_REUNIOES_PADRAO.padroes,
        salva: !!data,
      };
    },
  });
}

export function useSalvarConfigReunioes() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (cfg: ConfigReunioes) => {
      const { data, error } = await db
        .from('commercial_script')
        .upsert({ id: 'reunioes-config', content: cfg, updated_by: user?.id ?? null })
        .select('id');
      if (error) throw error;
      // RLS barrando o UPDATE não dá erro: volta 0 linhas.
      if (!data?.length) throw new Error('sem permissão para editar a configuração');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['commercial-script', 'reunioes-config'] });
      toast.success('Configuração salva. Vale a partir da próxima rodada.');
    },
    onError: (e: Error) => toast.error(`Não consegui salvar: ${e.message}`),
  });
}

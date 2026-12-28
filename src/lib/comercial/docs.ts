import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

/**
 * Documentos do Comercial (tabela commercial_docs) — o equivalente às
 * coleções do Firestore do Agência Hub, de onde as telas vieram:
 *   useColecao(c)        ≈ useCollection(collection(db, c))
 *   useDocumento(c, id)  ≈ useDoc(doc(db, c, id))
 *   salvar(c, id, obj)   ≈ setDoc(..., { merge: false })  (substitui tudo)
 *   atualizar(c, id, p)  ≈ updateDoc(...)                 (junta chaves de 1º nível)
 *   apagar(c, id)        ≈ deleteDoc(...)
 * Datas são strings ISO (use agora()/millis()). Os campos `id`,
 * `criadoEm` e `atualizadoEm` do objeto devolvido vêm da linha da tabela
 * quando o documento não os tiver.
 */

export type Colecao =
  | 'servicos' | 'linhas' | 'config' | 'propostas' | 'links' | 'diagnosticos'
  | 'funil-manual' | 'funil-config' | 'fechamentos';

const db = supabase as any;
const chave = (c: Colecao) => ['commercial-docs', c] as const;

/** Agora em ISO — substitui serverTimestamp(). */
export const agora = () => new Date().toISOString();

/** Milissegundos de uma data ISO, Date ou Timestamp antigo; 0 se não der. */
export function millis(v: unknown): number {
  if (!v) return 0;
  if (typeof v === 'string') { const t = Date.parse(v); return Number.isNaN(t) ? 0 : t; }
  if (v instanceof Date) return v.getTime();
  const o = v as { toMillis?: () => number; seconds?: number };
  if (typeof o.toMillis === 'function') return o.toMillis();
  if (typeof o.seconds === 'number') return o.seconds * 1000;
  return 0;
}

/** Id aleatório de 20 caracteres (como os do Firestore). */
export function novoIdDoc(): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

type Linha = { id: string; data: Record<string, unknown>; created_at: string; updated_at: string };
const paraDoc = <T,>(r: Linha): T => ({
  criadoEm: r.created_at,
  atualizadoEm: r.updated_at,
  ...r.data,
  id: r.id,
}) as T;

/** Todos os documentos de uma coleção (null enquanto carrega). */
export function useColecao<T = Record<string, unknown>>(colecao: Colecao, opts?: { enabled?: boolean }) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: chave(colecao),
    enabled: !!user?.id && (opts?.enabled ?? true),
    queryFn: async (): Promise<T[]> => {
      const { data, error } = await db
        .from('commercial_docs')
        .select('id, data, created_at, updated_at')
        .eq('colecao', colecao)
        .order('updated_at', { ascending: false })
        .limit(2000);
      if (error) throw error;
      return (data as Linha[]).map((r) => paraDoc<T>(r));
    },
  });
  return { data: q.data ?? null, isLoading: q.isLoading, error: q.error, refetch: q.refetch };
}

/** Um documento (null se não existe; undefined enquanto carrega). */
export function useDocumento<T = Record<string, unknown>>(colecao: Colecao, id: string | null | undefined) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [...chave(colecao), 'doc', id],
    enabled: !!user?.id && !!id,
    queryFn: async (): Promise<T | null> => {
      const { data, error } = await db
        .from('commercial_docs')
        .select('id, data, created_at, updated_at')
        .eq('colecao', colecao)
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data ? paraDoc<T>(data as Linha) : null;
    },
  });
  return { data: q.data, isLoading: q.isLoading, hasLoaded: !id || q.isFetched, error: q.error, refetch: q.refetch };
}

/** Limpa o objeto para JSON (tira undefined, funções, Dates viram ISO). */
const json = (o: unknown) => JSON.parse(JSON.stringify(o ?? {}));

/** Escritas — cada uma invalida o cache da coleção para as telas recarregarem. */
export function useDocsComercial() {
  const qc = useQueryClient();
  const recarregar = useCallback((c: Colecao) => qc.invalidateQueries({ queryKey: chave(c) }), [qc]);

  const salvar = useCallback(async (colecao: Colecao, id: string, obj: Record<string, unknown>) => {
    const { id: _ignora, ...resto } = json(obj);
    const { data, error } = await db
      .from('commercial_docs')
      .upsert({ colecao, id, data: resto }, { onConflict: 'colecao,id' })
      .select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('sem permissão para gravar');
    await recarregar(colecao);
  }, [recarregar]);

  const atualizar = useCallback(async (colecao: Colecao, id: string, parcial: Record<string, unknown>) => {
    const { data, error } = await db.rpc('commercial_doc_patch', { p_colecao: colecao, p_id: id, p_patch: json(parcial) });
    if (error) throw error;
    if (data !== true) throw new Error('documento não encontrado ou sem permissão');
    await recarregar(colecao);
  }, [recarregar]);

  const apagar = useCallback(async (colecao: Colecao, id: string) => {
    const { error } = await db.from('commercial_docs').delete().eq('colecao', colecao).eq('id', id);
    if (error) throw error;
    await recarregar(colecao);
  }, [recarregar]);

  return { salvar, atualizar, apagar, recarregar };
}

import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { tituloDaProposta } from '@/lib/comercial/exportar';
import { VisualizadorProposta } from '@/components/comercial/VisualizadorProposta';
import type { DadosDeck } from '@/components/comercial/DeckProposta';

const ERRO_DE_REDE = 'Não deu para abrir a proposta agora. Confira a internet e recarregue a página.';

/** A mensagem `{ erro }` que a função devolve com 404/410 (o supabase-js põe o corpo em error.context). */
async function erroDaFuncao(error: unknown): Promise<string> {
  try {
    const ctx = (error as { context?: { json?: () => Promise<{ erro?: string }> } })?.context;
    if (ctx?.json) {
      const corpo = await ctx.json();
      if (corpo?.erro) return corpo.erro;
    }
  } catch {
    // corpo não era JSON ou já foi lido
  }
  return ERRO_DE_REDE;
}

/**
 * O link de visualização da proposta que o comercial manda ao lead — sem
 * login. Não lê a tabela: pergunta à função `commercial-proposal-public`, que
 * confere o token (7 dias por padrão) e devolve só o que o deck mostra.
 */
export default function PropostaPublica() {
  const { token = '' } = useParams();
  const [estado, setEstado] = useState<{ dados?: DadosDeck; expiraEm?: string; erro?: string } | null>(null);

  useEffect(() => {
    let ativo = true;
    setEstado(null);
    supabase.functions.invoke('commercial-proposal-public', { body: { token } })
      .then(async ({ data, error }) => {
        const novo = error
          ? { erro: await erroDaFuncao(error) }
          : data?.dados ? data : { erro: data?.erro || 'Não deu para abrir a proposta.' };
        if (ativo) setEstado(novo);
      })
      .catch(() => { if (ativo) setEstado({ erro: ERRO_DE_REDE }); });
    return () => { ativo = false; };
  }, [token]);

  if (!estado) {
    return (
      <div className="min-h-screen bg-[#07070C] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#F58634]" />
      </div>
    );
  }
  if (estado.erro || !estado.dados) {
    return (
      <div className="min-h-screen bg-[#07070C] flex items-center justify-center text-center px-6">
        <div className="max-w-sm space-y-2">
          <img src="/comercial/logo-agencia-branco.png" alt="Sua Agência" className="h-9 w-auto mx-auto mb-6" />
          <p className="text-white font-bold">Proposta indisponível</p>
          <p className="text-sm text-[#9A98AE]">{estado.erro}</p>
        </div>
      </div>
    );
  }
  return <VisualizadorProposta dados={estado.dados} titulo={tituloDaProposta(estado.dados.restaurante, estado.dados.decisor)} />;
}

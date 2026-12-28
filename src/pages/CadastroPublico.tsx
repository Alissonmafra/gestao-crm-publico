import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2, Send, ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { FormularioCadastro } from '@/components/comercial/FormularioCadastro';
import { CAMPOS_CADASTRO, limparCadastro, validarCadastro, type DadosCadastro } from '@/lib/comercial/fechamento';

const ERRO_DE_REDE = 'Não conseguimos abrir o cadastro agora. Confira a internet e recarregue a página.';

/** A mensagem `{ erro }` que a função devolve com 4xx (o supabase-js põe o corpo em error.context). */
async function erroDaFuncao(error: unknown, padrao = ERRO_DE_REDE): Promise<string> {
  try {
    const ctx = (error as { context?: { json?: () => Promise<{ erro?: string }> } })?.context;
    if (ctx?.json) {
      const corpo = await ctx.json();
      if (corpo?.erro) return corpo.erro;
    }
  } catch {
    // corpo não era JSON ou já foi lido
  }
  return padrao;
}

type Info = { nome?: string; linha?: string; jaEnviado?: boolean };

/**
 * O link de cadastro que o comercial manda depois do "sim" (/cadastro/:token),
 * sem login. Não lê tabela nenhuma: a função commercial-closing-public confere
 * o token e devolve só o nome e a linha; o envio grava o cadastro num lugar
 * que só a gestão do Comercial lê. Dá para reenviar até o fechamento ser
 * concluído (o último envio vale).
 */
export default function CadastroPublico() {
  const { token = '' } = useParams();
  const [info, setInfo] = useState<Info | null>(null);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const [valores, setValores] = useState<DadosCadastro>({});
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    supabase.functions.invoke('commercial-closing-public', { body: { token } })
      .then(async ({ data, error }) => {
        if (!ativo) return;
        if (error) setErroLink(await erroDaFuncao(error));
        else if (data?.erro) setErroLink(data.erro);
        else setInfo(data as Info);
      })
      .catch(() => { if (ativo) setErroLink(ERRO_DE_REDE); });
    return () => { ativo = false; };
  }, [token]);

  const enviar = async () => {
    if (enviando) return;
    const achados = validarCadastro(valores);
    setErros(achados);
    if (Object.keys(achados).length) {
      setFalha('Confira os campos destacados antes de enviar.');
      const primeiro = CAMPOS_CADASTRO.find((c) => achados[c.id]);
      if (primeiro) document.getElementById(`campo-${primeiro.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setFalha(null);
    setEnviando(true);
    try {
      const { data, error } = await supabase.functions.invoke('commercial-closing-public', {
        body: { token, dados: limparCadastro(valores) },
      });
      if (error) { setFalha(await erroDaFuncao(error, 'Não conseguimos enviar agora. Tente de novo em instantes.')); return; }
      if (data?.erros) { setErros(data.erros); setFalha('Confira os campos destacados antes de enviar.'); return; }
      if (!data?.ok) { setFalha(data?.erro || 'Não conseguimos enviar agora. Tente de novo em instantes.'); return; }
      setEnviado(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setFalha('Não conseguimos enviar agora. Tente de novo em instantes — se persistir, fale com a nossa equipe.');
    } finally {
      setEnviando(false);
    }
  };

  if (!info && !erroLink) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#F58634]" />
      </main>
    );
  }

  if (erroLink || !info) {
    return (
      <Moldura>
        <div className="text-center py-12">
          <AlertTriangle className="w-7 h-7 text-slate-300 mx-auto mb-3" />
          <p className="font-bold text-slate-700">Cadastro indisponível</p>
          <p className="text-sm text-slate-400 mt-1 max-w-sm mx-auto">{erroLink}</p>
        </div>
      </Moldura>
    );
  }

  if (enviado) {
    return (
      <Moldura>
        <div className="text-center py-10">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-7 h-7 text-emerald-500" />
          </div>
          <p className="text-xl font-bold text-slate-900">Cadastro recebido com sucesso!</p>
          <p className="text-sm text-slate-500 mt-2 max-w-md mx-auto">
            Nossa equipe já foi avisada. O próximo passo é o contrato para assinatura — você recebe tudo pelo e-mail e pelo WhatsApp informados.
          </p>
        </div>
      </Moldura>
    );
  }

  return (
    <Moldura titulo="Cadastro de cliente">
      <div className="space-y-2 mb-6">
        <p className="text-sm font-bold text-slate-700">
          {info.nome ? `${info.nome}, seja bem-vindo!` : 'Seja bem-vindo!'} É um prazer ter você como parceiro — nossa jornada começa aqui.
        </p>
        <p className="text-sm text-slate-500">
          Este formulário reúne os dados para o seu cadastro e para o contrato de prestação de serviços{info.linha ? ` (${info.linha})` : ''}. Leva menos de 5 minutos.
        </p>
        {info.jaEnviado && (
          <p className="text-sm text-[#C2410C] bg-[#FFD3B0]/40 rounded-2xl px-4 py-3">
            Já recebemos um cadastro por este link. Se enviar de novo, o novo substitui o anterior.
          </p>
        )}
      </div>

      <FormularioCadastro valores={valores} erros={erros}
        onMudar={(patch) => {
          setValores((v) => ({ ...v, ...patch }));
          setErros((e) => {
            const novo = { ...e };
            for (const k of Object.keys(patch)) delete novo[k];
            return novo;
          });
        }} />

      <div className="mt-8 rounded-2xl bg-slate-50 px-5 py-4 space-y-2">
        <p className="text-[11px] uppercase font-black tracking-widest text-slate-400 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5" /> Privacidade dos seus dados
        </p>
        <p className="text-[12px] text-slate-500 leading-relaxed">
          Os dados informados servem para identificar e contatar o contratante, elaborar o contrato, emitir cobranças e notas fiscais e entregar os serviços.
        </p>
        <p className="text-[12px] text-slate-500 leading-relaxed">
          O tratamento se dá na forma do artigo 7º, inciso V, da Lei 13.709/2018 (LGPD) — execução de contrato. As informações são confidenciais e ficam restritas à diretoria e às áreas responsáveis.
        </p>
      </div>

      {falha && <p className="mt-5 text-sm text-red-600 bg-red-50 rounded-2xl px-4 py-3">{falha}</p>}

      <Button onClick={enviar} disabled={enviando}
        className="mt-6 w-full h-12 rounded-2xl font-bold text-sm bg-[#F58634] hover:bg-[#C2410C] text-white shadow-lg shadow-[#F58634]/20">
        {enviando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
        {enviando ? 'Enviando…' : 'Enviar cadastro'}
      </Button>
      <p className="text-[11px] text-slate-400 text-center mt-3">
        Ao enviar, você confirma que as informações são verdadeiras e autoriza o uso delas para o contrato e a emissão das cobranças.
      </p>
    </Moldura>
  );
}

function Moldura({ children, titulo }: { children: React.ReactNode; titulo?: string }) {
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="bg-[#07070C]">
        <div className="max-w-3xl mx-auto px-4 md:px-8 h-16 md:h-20 flex items-center">
          <img src="/comercial/logo-agencia-branco.png" alt="Sua Agência" className="h-7 md:h-8 w-auto" />
        </div>
      </header>
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-8 md:py-12">
        <div className="bg-white rounded-[2rem] shadow-xl shadow-slate-200/50 p-6 md:p-10">
          {titulo && <h1 className="text-2xl md:text-3xl font-bold text-slate-900 mb-4">{titulo}</h1>}
          {children}
        </div>
        <p className="text-[11px] text-slate-400 text-center mt-6">
          Sua Agência · seus dados trafegam de forma segura e ficam restritos à nossa equipe
        </p>
      </div>
    </main>
  );
}

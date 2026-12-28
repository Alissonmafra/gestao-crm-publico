// O supabase-js só expõe uma mensagem genérica ("Edge Function returned a
// non-2xx status code") em error.message quando uma edge function responde
// com status de erro — a mensagem real fica no corpo da resposta, acessível
// via error.context (um Response). Isso extrai a mensagem real quando
// possível, caindo pro fallback se o corpo não for JSON ou já tiver sido
// consumido.
export async function extractFunctionErrorMessage(error: any, fallback: string): Promise<string> {
  try {
    if (error?.context?.json) {
      const body = await error.context.json();
      if (body?.error) return body.error;
    }
  } catch {
    // corpo não era JSON ou já foi consumido — usa o fallback
  }
  return error?.message || fallback;
}

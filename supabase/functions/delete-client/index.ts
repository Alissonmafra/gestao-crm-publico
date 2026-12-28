import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { accountId } = await req.json();
    if (!accountId) throw new Error('accountId is required');

    console.log('Deleting client account:', accountId);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // Verificar se conta existe
    const { data: account, error: accErr } = await supabase
      .from('accounts')
      .select('id, name')
      .eq('id', accountId)
      .maybeSingle();
    if (accErr) throw accErr;
    if (!account) throw new Error('Conta não encontrada');

    // Limpar tabelas com FK NO ACTION (não cascateiam automaticamente)
    // Profiles: desvincular
    const { error: e1 } = await supabase
      .from('profiles')
      .update({ default_account_id: null })
      .eq('default_account_id', accountId);
    if (e1) console.warn('profiles default_account_id update warning:', e1.message);

    const { error: e2 } = await supabase
      .from('profiles')
      .update({ account_id: null })
      .eq('account_id', accountId);
    if (e2) console.warn('profiles account_id update warning:', e2.message);

    // Preservar histórico da agência: agency_clients, agency_tasks e agency_task_series
    // têm FK ON DELETE SET NULL, então serão apenas desvinculados automaticamente
    // ao deletar a account. NÃO apagar essas linhas.


    const { error: delErr } = await supabase
      .from('accounts')
      .delete()
      .eq('id', accountId);
    if (delErr) {
      console.error('Error deleting account:', delErr);
      throw new Error(`Falha ao excluir conta: ${delErr.message}`);
    }

    console.log('Account deleted:', accountId);

    return new Response(
      JSON.stringify({ success: true, accountId, name: account.name }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in delete-client function:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

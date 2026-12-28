import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.84.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const authHeader = req.headers.get('Authorization');

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Configuração do servidor incompleta');
    }

    if (!authHeader?.startsWith('Bearer ')) {
      throw new Error('Não autorizado');
    }

    // Admin client para operações administrativas
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Valida o JWT do requisitante pelas claims assinadas, sem consultar a sessão em /user.
    // Isso evita falso "session_not_found" em sessões que já foram renovadas no navegador.
    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: authError } = await supabaseAdmin.auth.getClaims(token);
    const requestingUserId = claimsData?.claims?.sub;

    if (authError || !requestingUserId) {
      console.error('Erro de autenticação:', authError);
      throw new Error('Não autorizado');
    }

    const { action, targetUserId, newPassword, fullName } = await req.json();

    console.log(`Ação: ${action}, Usuário requisitante: ${requestingUserId}, Usuário alvo: ${targetUserId}`);

    // Validar que não está tentando fazer ação em si mesmo para delete
    if (action === 'delete' && requestingUserId === targetUserId) {
      throw new Error('Você não pode excluir a si mesmo');
    }

    // Buscar perfil do usuário alvo
    const { data: targetProfile, error: targetProfileError } = await supabaseAdmin
      .from('profiles')
      .select('account_id, email')
      .eq('id', targetUserId)
      .single();

    if (targetProfileError || !targetProfile) {
      console.error('Erro ao buscar perfil do alvo:', targetProfileError);
      throw new Error('Membro não encontrado');
    }

    // Verificar se o requisitante é staff da agência
    const { data: staffRecord } = await supabaseAdmin
      .from('agency_staff')
      .select('id, role')
      .eq('user_id', requestingUserId)
      .eq('is_active', true)
      .single();

    let hasPermission = false;

    if (staffRecord) {
      console.log(`Requisitante é staff da agência: ${staffRecord.id}, role: ${staffRecord.role}`);
      
      // Admin ou owner da agência tem acesso total
      if (staffRecord.role === 'admin' || staffRecord.role === 'owner') {
        hasPermission = true;
        console.log('Staff é admin/owner, tem permissão total');
      } else {
        // Colaborador: verificar se tem permissão específica sobre essa account
        const { data: permission } = await supabaseAdmin
          .from('staff_client_permissions')
          .select('id, can_team')
          .eq('staff_id', staffRecord.id)
          .eq('account_id', targetProfile.account_id)
          .single();
        
        if (permission && permission.can_team) {
          hasPermission = true;
          console.log('Staff tem permissão can_team para esta account');
        }
      }
    } else {
      // Não é staff - verificar se são da mesma account
      const { data: requestingProfile, error: reqProfileError } = await supabaseAdmin
        .from('profiles')
        .select('account_id')
        .eq('id', requestingUserId)
        .single();

      if (reqProfileError || !requestingProfile) {
        console.error('Erro ao buscar perfil do requisitante:', reqProfileError);
        throw new Error('Perfil não encontrado');
      }

      hasPermission = requestingProfile.account_id === targetProfile.account_id;
      console.log(`Mesma account: ${hasPermission}`);
    }

    if (!hasPermission) {
      throw new Error('Você não tem permissão para gerenciar este membro');
    }

    // Executar ação
    if (action === 'delete') {
      // Deletar usuário (o profile será deletado automaticamente via cascade)
      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(targetUserId);

      if (deleteError) {
        console.error('Erro ao deletar usuário:', deleteError);
        throw new Error('Erro ao excluir membro');
      }

      console.log(`Usuário ${targetUserId} excluído com sucesso`);

      return new Response(
        JSON.stringify({ success: true, message: 'Membro excluído com sucesso' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );

    } else if (action === 'change-password') {
      if (!newPassword || newPassword.length < 6) {
        return new Response(
          JSON.stringify({ error: 'A senha deve ter no mínimo 6 caracteres' }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Atualizar senha do usuário
      const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
        targetUserId,
        { password: newPassword }
      );

      if (updateError) {
        console.error('Erro ao atualizar senha:', updateError);
        const raw = (updateError.message || '').toLowerCase();
        let friendly = updateError.message || 'Erro ao alterar senha';
        if (raw.includes('pwned') || raw.includes('compromised') || raw.includes('weak_password') || raw.includes('leaked') || raw.includes('known to be weak') || raw.includes('easy to guess')) {
          friendly = 'Esta senha foi encontrada em vazamentos públicos de dados. Escolha uma senha mais forte (misture letras maiúsculas, minúsculas, números e símbolos).';
        } else if (raw.includes('should be at least') || raw.includes('at least')) {
          friendly = 'A senha é muito curta. Use ao menos 8 caracteres.';
        } else if (raw.includes('same as')) {
          friendly = 'A nova senha não pode ser igual à senha atual.';
        }
        return new Response(
          JSON.stringify({ error: friendly, raw: updateError.message }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log(`Senha do usuário ${targetUserId} alterada com sucesso`);

      return new Response(
        JSON.stringify({ success: true, message: 'Senha alterada com sucesso' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );



    } else if (action === 'update-name') {
      if (typeof fullName !== 'string' || !fullName.trim()) {
        throw new Error('Nome inválido');
      }

      const { error: updateError } = await supabaseAdmin
        .from('profiles')
        .update({ full_name: fullName.trim() })
        .eq('id', targetUserId);

      if (updateError) {
        console.error('Erro ao atualizar nome:', updateError);
        throw new Error('Erro ao atualizar nome');
      }

      console.log(`Nome do usuário ${targetUserId} atualizado com sucesso`);

      return new Response(
        JSON.stringify({ success: true, message: 'Nome atualizado com sucesso' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );

    } else {
      throw new Error('Ação inválida');
    }

  } catch (error: any) {
    console.error('Erro na função manage-team-member:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Erro interno do servidor' }),
      { 
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});

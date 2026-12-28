import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Verificar autenticação
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Não autorizado' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user: requestingUser }, error: authError } = await supabaseAdmin.auth.getUser(token);
    
    if (authError || !requestingUser) {
      console.error('Auth error:', authError);
      return new Response(
        JSON.stringify({ error: 'Não autorizado' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verificar se é super admin
    const { data: isAdmin } = await supabaseAdmin
      .from('user_roles')
      .select('id')
      .eq('user_id', requestingUser.id)
      .eq('role', 'admin')
      .single();

    if (!isAdmin) {
      return new Response(
        JSON.stringify({ error: 'Apenas super admins podem adicionar funcionários da agência' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { name, email, password, role, permissions, whatsappPhone, notifyWhatsapp } = await req.json();

    // Validar campos
    if (!name || !email || !password) {
      return new Response(
        JSON.stringify({ error: 'Campos obrigatórios: name, email, password' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (password.length < 6) {
      return new Response(
        JSON.stringify({ error: 'A senha deve ter no mínimo 6 caracteres' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const staffRole = role || 'colaborador';
    if (!['owner', 'admin', 'colaborador'].includes(staffRole)) {
      return new Response(
        JSON.stringify({ error: 'Role inválido. Use: owner, admin ou colaborador' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verificar se já existe funcionário com este email
    const { data: existingStaff } = await supabaseAdmin
      .from('agency_staff')
      .select('id')
      .eq('email', email)
      .single();

    if (existingStaff) {
      return new Response(
        JSON.stringify({ error: 'Já existe um funcionário com este email' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verificar se usuário já existe no auth
    const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
    const existingUser = existingUsers?.users?.find(u => u.email === email);

    let userId: string;

    if (existingUser) {
      userId = existingUser.id;
      console.log('Usuário existente encontrado:', userId);
    } else {
      // Criar novo usuário
      console.log('Criando novo usuário:', email);
      const { data: newUser, error: createUserError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: name,
        },
      });

      if (createUserError) {
        console.error('Error creating user:', createUserError);
        return new Response(
          JSON.stringify({ error: createUserError.message || 'Erro ao criar usuário' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!newUser?.user) {
        return new Response(
          JSON.stringify({ error: 'Erro ao criar usuário - resposta inválida' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      userId = newUser.user.id;
      console.log('Usuário criado:', userId);
    }

    // Criar registro em agency_staff
    const { data: staffRecord, error: staffError } = await supabaseAdmin
      .from('agency_staff')
      .insert({
        user_id: userId,
        name,
        email,
        role: staffRole,
        is_active: true,
        whatsapp_phone: (whatsappPhone || '').replace(/\D/g, '') || null,
        notify_whatsapp: notifyWhatsapp ?? true,
      })
      .select('id')
      .single();

    if (staffError) {
      console.error('Error creating agency_staff:', staffError);
      return new Response(
        JSON.stringify({ error: 'Erro ao criar registro de funcionário' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Se for owner ou admin da agência, adicionar em user_roles como admin
    if (staffRole === 'owner' || staffRole === 'admin') {
      const { error: roleError } = await supabaseAdmin
        .from('user_roles')
        .upsert({
          user_id: userId,
          role: 'admin',
        }, { onConflict: 'user_id,role' });

      if (roleError) {
        console.error('Error adding user_role:', roleError);
        // Não falhar, o usuário já foi criado
      }
    }

    // Gravar permissões por cliente (se fornecidas)
    if (Array.isArray(permissions) && permissions.length > 0) {
      const permissionRows = permissions.map((p: any) => ({
        staff_id: staffRecord.id,
        account_id: p.accountId,
        can_dashboard: p.canDashboard ?? true,
        can_leads: p.canLeads ?? true,
        can_kanban: p.canKanban ?? true,
        can_whatsapp: p.canWhatsapp ?? false,
        can_campaigns: p.canCampaigns ?? false,
        can_calendar: p.canCalendar ?? true,
        can_files: p.canFiles ?? true,
        can_funnel_config: p.canFunnelConfig ?? false,
        can_team: p.canTeam ?? false,
      }));

      const { error: permError } = await supabaseAdmin
        .from('staff_client_permissions')
        .insert(permissionRows);

      if (permError) {
        console.error('Error saving permissions:', permError);
        // Não falhar, o usuário já foi criado
      } else {
        console.log(`${permissionRows.length} permissões salvas`);
      }
    }

    console.log('Funcionário criado com sucesso:', staffRecord.id);

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Funcionário adicionado com sucesso',
        staffId: staffRecord.id,
        userId 
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: 'Erro interno do servidor' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

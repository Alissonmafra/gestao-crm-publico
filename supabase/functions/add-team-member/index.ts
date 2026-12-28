import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    // Create admin client with service role key
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // Verify the requesting user is authenticated
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Não autorizado' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get the requesting user
    const token = authHeader.replace('Bearer ', '');
    const { data: { user: requestingUser }, error: authError } = await supabaseAdmin.auth.getUser(token);
    
    if (authError || !requestingUser) {
      console.error('Auth error:', authError);
      return new Response(
        JSON.stringify({ error: 'Não autorizado' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { fullName, email, password, accountId } = await req.json();

    // Validate required fields
    if (!fullName || !email || !password || !accountId) {
      return new Response(
        JSON.stringify({ error: 'Campos obrigatórios: fullName, email, password, accountId' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Validate password length
    if (password.length < 6) {
      return new Response(
        JSON.stringify({ error: 'A senha deve ter no mínimo 6 caracteres' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Permission: agency staff admin/owner bypass, collaborator with can_team,
    // or owner/admin in account_users for the target account.
    let hasPermission = false;

    const { data: staffRecord } = await supabaseAdmin
      .from('agency_staff')
      .select('id, role')
      .eq('user_id', requestingUser.id)
      .eq('is_active', true)
      .maybeSingle();

    if (staffRecord) {
      if (staffRecord.role === 'admin' || staffRecord.role === 'owner') {
        hasPermission = true;
      } else {
        const { data: permission } = await supabaseAdmin
          .from('staff_client_permissions')
          .select('can_team')
          .eq('staff_id', staffRecord.id)
          .eq('account_id', accountId)
          .maybeSingle();
        if (permission?.can_team) hasPermission = true;
      }
    }

    if (!hasPermission) {
      // Qualquer membro vinculado à própria conta pode convidar colegas de time
      // (não só owner/admin) — o cliente deve ter autonomia pra montar o time dele.
      const { data: requestingUserAccount } = await supabaseAdmin
        .from('account_users')
        .select('role')
        .eq('user_id', requestingUser.id)
        .eq('account_id', accountId)
        .maybeSingle();
      if (requestingUserAccount) {
        hasPermission = true;
      }
    }

    if (!hasPermission) {
      return new Response(
        JSON.stringify({ error: 'Você não tem permissão para adicionar membros a esta conta' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if user already exists with this email
    const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
    const existingUser = existingUsers?.users?.find(u => u.email === email);

    if (existingUser) {
      // Check if user is already in this account
      const { data: existingMembership } = await supabaseAdmin
        .from('account_users')
        .select('id')
        .eq('user_id', existingUser.id)
        .eq('account_id', accountId)
        .single();

      if (existingMembership) {
        return new Response(
          JSON.stringify({ error: 'Este usuário já é membro desta conta' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Add existing user to account
      const { error: addMemberError } = await supabaseAdmin
        .from('account_users')
        .insert({
          user_id: existingUser.id,
          account_id: accountId,
          role: 'member',
        });

      if (addMemberError) {
        console.error('Error adding member:', addMemberError);
        return new Response(
          JSON.stringify({ error: 'Erro ao adicionar membro à conta' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Update profile with account_id if not set
      await supabaseAdmin
        .from('profiles')
        .update({ account_id: accountId })
        .eq('id', existingUser.id)
        .is('account_id', null);

      console.log('Existing user added to account:', existingUser.id);

      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'Usuário existente adicionado à conta',
          userId: existingUser.id 
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create new user in auth
    console.log('Creating new user:', email);
    const { data: newUser, error: createUserError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true, // Auto-confirm email
      user_metadata: {
        full_name: fullName,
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

    const userId = newUser.user.id;
    console.log('User created:', userId);

    // Get the account to find the organization_id
    const { data: account } = await supabaseAdmin
      .from('accounts')
      .select('id')
      .eq('id', accountId)
      .single();

    // Get requesting user's profile to get organization_id
    const { data: reqUserProfile } = await supabaseAdmin
      .from('profiles')
      .select('organization_id')
      .eq('id', requestingUser.id)
      .single();

    // Create profile for the new user
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert({
        id: userId,
        email,
        full_name: fullName,
        account_id: accountId,
        default_account_id: accountId,
        organization_id: reqUserProfile?.organization_id,
        role: 'user',
      });

    if (profileError) {
      console.error('Error creating profile:', profileError);
      // Don't fail completely, user is already created
    }

    // Create account_users entry
    const { error: accountUserError } = await supabaseAdmin
      .from('account_users')
      .insert({
        user_id: userId,
        account_id: accountId,
        role: 'member',
      });

    if (accountUserError) {
      console.error('Error creating account_users entry:', accountUserError);
      return new Response(
        JSON.stringify({ error: 'Erro ao vincular usuário à conta' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Team member created successfully:', userId);

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Membro adicionado com sucesso',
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

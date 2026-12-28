import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { name, email, password, slug, applyOnboarding } = await req.json();

    console.log('Creating client:', { name, email, slug });

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });

    // 1) Verificar se conta com esse slug já existe
    const { data: existingAccount } = await supabase
      .from('accounts')
      .select('id, slug')
      .eq('slug', slug)
      .maybeSingle();

    if (existingAccount) {
      throw new Error(`Já existe um cliente com o nome "${name}". Por favor, escolha outro nome.`);
    }

    // 2) Criar conta
    const { data: account, error: accError } = await supabase
      .from('accounts')
      .insert({
        name,
        slug,
        owner_email: email,
        plan: 'enterprise', // Todos os clientes têm acesso completo
      })
      .select()
      .single();

    if (accError) {
      console.error('Error creating account:', accError);
      throw new Error(`Failed to create account: ${accError.message}`);
    }

    console.log('Account created:', account.id);

    // 3) Verificar se usuário já existe (paginando todas as páginas)
    const findUserByEmail = async (targetEmail: string) => {
      const target = targetEmail.toLowerCase();
      let page = 1;
      const perPage = 1000;
      while (true) {
        const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
        if (error) throw error;
        const found = data.users.find((u: any) => (u.email || '').toLowerCase() === target);
        if (found) return found;
        if (!data.users.length || data.users.length < perPage) return null;
        page++;
        if (page > 50) return null; // safety
      }
    };
    const existingUser = await findUserByEmail(email);
    
    let userId: string;
    
    if (existingUser) {
      console.log('User already exists, using existing:', existingUser.id);
      userId = existingUser.id;
    } else {
      // Criar novo usuário
      const { data: userData, error: userError } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: name,
        }
      });

      if (userError) {
        console.error('Error creating user:', userError);
        await supabase.from('accounts').delete().eq('id', account.id);
        throw new Error(`Failed to create user: ${userError.message}`);
      }

      userId = userData.user!.id;
      console.log('User created:', userId);
    }

    // 4) Criar organização
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .insert({
        name: name,
      })
      .select()
      .single();

    if (orgError) {
      console.error('Error creating organization:', orgError);
      // Rollback
      if (!existingUser) {
        await supabase.auth.admin.deleteUser(userId);
      }
      await supabase.from('accounts').delete().eq('id', account.id);
      throw new Error(`Failed to create organization: ${orgError.message}`);
    }

    console.log('Organization created:', org.id);

    // 5) Profile - usar UPSERT para evitar conflitos
    const { error: profileError } = await supabase
      .from('profiles')
      .upsert({
        id: userId,
        email: email,
        full_name: name,
        organization_id: org.id,
        account_id: account.id,
        default_account_id: account.id,
        role: 'user',
      }, {
        onConflict: 'id'
      });

    if (profileError) {
      console.error('Error creating/updating profile:', profileError);
      // Rollback
      await supabase.from('organizations').delete().eq('id', org.id);
      if (!existingUser) {
        await supabase.auth.admin.deleteUser(userId);
      }
      await supabase.from('accounts').delete().eq('id', account.id);
      throw new Error(`Failed to create/update profile: ${profileError.message}`);
    }

    console.log('Profile created/updated');

    // 6) Vínculo usuário ↔ conta (owner) - verificar se já existe
    const { data: existingLink } = await supabase
      .from('account_users')
      .select('id')
      .eq('account_id', account.id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!existingLink) {
      const { error: accUserError } = await supabase
        .from('account_users')
        .insert({
          account_id: account.id,
          user_id: userId,
          role: 'owner',
        });

      if (accUserError) {
        console.error('Error creating account_users:', accUserError);
        // Rollback
        await supabase.from('profiles').delete().eq('id', userId);
        await supabase.from('organizations').delete().eq('id', org.id);
        if (!existingUser) {
          await supabase.auth.admin.deleteUser(userId);
        }
        await supabase.from('accounts').delete().eq('id', account.id);
        throw new Error(`Failed to create account_users: ${accUserError.message}`);
      }

      console.log('Account user link created');
    } else {
      console.log('Account user link already exists');
    }

    // 7) Criar funil padrão + etapas padrão (apenas se não existirem)
    let pipelineId: string | null = null;
    const { data: existingPipeline } = await supabase
      .from('pipelines')
      .select('id')
      .eq('account_id', account.id)
      .eq('is_active', true)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (existingPipeline?.id) {
      pipelineId = existingPipeline.id;
    } else {
      const { data: newPipeline, error: pipelineError } = await supabase
        .from('pipelines')
        .insert({
          account_id: account.id,
          name: 'Funil de Vendas',
          is_default: true,
          is_active: true,
        })
        .select('id')
        .single();

      if (pipelineError) {
        console.error('Error creating default pipeline:', pipelineError);
      } else {
        pipelineId = newPipeline?.id ?? null;
      }
    }

    if (pipelineId) {
      const { data: existingStages } = await supabase
        .from('pipeline_stages')
        .select('id')
        .eq('pipeline_id', pipelineId)
        .limit(1);

      if (!existingStages || existingStages.length === 0) {
        const defaultStages = [
          { name: 'Novo Lead', order_index: 0, color: '#2563eb', stage_type: 'normal' },
          { name: 'Qualificado', order_index: 1, color: '#8b5cf6', stage_type: 'normal' },
          { name: 'Proposta', order_index: 2, color: '#e11d48', stage_type: 'normal' },
          { name: 'Negociação', order_index: 3, color: '#f97316', stage_type: 'normal' },
          { name: 'Ganho', order_index: 4, color: '#16a34a', stage_type: 'ganho' },
          { name: 'Perdido', order_index: 5, color: '#ef4444', stage_type: 'perdido' },
        ];

        const stagesToInsert = defaultStages.map(stage => ({
          ...stage,
          account_id: account.id,
          organization_id: org.id,
          pipeline_id: pipelineId,
        }));

        const { error: stagesError } = await supabase
          .from('pipeline_stages')
          .insert(stagesToInsert);

        if (stagesError) {
          console.error('Error creating pipeline stages:', stagesError);
          console.warn('Pipeline stages creation failed but continuing');
        } else {
          console.log('Pipeline stages created');
        }
      } else {
        console.log('Pipeline stages already exist, skipping creation');
      }
    }

    // 8) Onboarding automático (opcional)
    let onboardingTasksCreated = 0;
    if (applyOnboarding) {
      try {
        const { data: tpl } = await supabase
          .from('agency_task_templates')
          .select('id')
          .eq('is_onboarding', true)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();
        if (tpl) {
          const { data: items } = await supabase
            .from('agency_task_template_items')
            .select('*')
            .eq('template_id', tpl.id)
            .order('order_index');

          const today = new Date();
          const inserts = (items || []).map((it: any) => {
            const due = new Date(today);
            due.setDate(due.getDate() + (it.due_offset_days || 0));
            return {
              title: it.title,
              description: it.description,
              area: it.area,
              priority: it.priority,
              recurrence: it.recurrence,
              template_id: tpl.id,
              account_id: account.id,
              start_date: today.toISOString().slice(0, 10),
              due_date: due.toISOString().slice(0, 10),
            };
          });
          if (inserts.length > 0) {
            const { data: tasks } = await supabase
              .from('agency_tasks')
              .insert(inserts)
              .select('id');
            // checklists
            const checklistRows: any[] = [];
            (items || []).forEach((it: any, idx: number) => {
              const list = (it.checklist || []) as { label: string }[];
              list.forEach((c, ci) => {
                if (tasks?.[idx]) {
                  checklistRows.push({
                    task_id: tasks[idx].id,
                    label: c.label,
                    order_index: ci,
                  });
                }
              });
            });
            if (checklistRows.length > 0) {
              await supabase.from('agency_task_checklist').insert(checklistRows);
            }
            onboardingTasksCreated = inserts.length;
          }
        }
      } catch (e) {
        console.error('Onboarding template error:', e);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        account,
        userId,
        onboardingTasksCreated,
        message: 'Cliente criado com sucesso!',
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error in create-client function:', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : String(error),
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});

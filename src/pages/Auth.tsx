import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { RequestTimeoutError, withTimeout, withTimeoutRetry } from '@/lib/withTimeout';
import agenciaLogo from '@/assets/agencia-ads-logo-new.png';

const LOGIN_TIMEOUT_MS = 12_000;

export default function Auth() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const { user, loading: authLoading } = useAuth();
  const { currentAccountId, setCurrentAccount } = useCurrentAccount();
  const navigate = useNavigate();

  // Redirecionar se já estiver logado e tiver account
  useEffect(() => {
    if (!authLoading && user && currentAccountId) {
      navigate('/');
    }
  }, [user, currentAccountId, authLoading, navigate]);

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) {
      toast.error('Informe seu email');
      return;
    }
    setForgotLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      });
      if (error) throw error;
      toast.success('Se o email estiver cadastrado, você vai receber um link para redefinir a senha.');
      setForgotMode(false);
    } catch (error: any) {
      toast.error(error.message || 'Erro ao solicitar redefinição de senha');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !password) {
      toast.error('Preencha email e senha');
      return;
    }

    setLoading(true);

    try {
      // 1. Fazer login
      const { data, error } = await withTimeoutRetry(
        () =>
          supabase.auth.signInWithPassword({
            email,
            password,
          }),
        LOGIN_TIMEOUT_MS,
        'O acesso demorou mais que o esperado.',
      );
      
      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          toast.error('Email ou senha incorretos');
        } else {
          toast.error(error.message);
        }
        return;
      }

      const user = data.user;

      // 2a. Se também é funcionário ativo da agência, mandar para seleção de cliente
      const { data: staffData, error: staffError } = await withTimeout(
        supabase
          .from('agency_staff')
          .select('id')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .maybeSingle(),
        LOGIN_TIMEOUT_MS,
      );

      if (staffError) throw staffError;

      if (staffData) {
        // Limpar conta anterior em cache para forçar seleção
        localStorage.removeItem('currentAccount');
        toast.success('Login realizado com sucesso!');
        navigate('/selecionar-cliente');
        return;
      }

      // 2. Verificar se tem CRM vinculado (account_users)
      const { data: accountLink, error: linkError } = await withTimeout(
        supabase
          .from('account_users')
          .select(`
            account_id,
            accounts!inner(id, name, slug)
          `)
          .eq('user_id', user.id)
          .maybeSingle(),
        LOGIN_TIMEOUT_MS,
      );

      if (linkError) {
        toast.error('Erro ao carregar dados. Tente novamente.');
        await supabase.auth.signOut();
        return;
      }

      if (!accountLink) {
        toast.error('Seu usuário ainda não está vinculado a um CRM da Sua Agência. Entre em contato com a equipe.');
        await supabase.auth.signOut();
        return;
      }

      // 3. Setar a conta e navegar para o dashboard
      const account = accountLink.accounts;
      setCurrentAccount({
        id: account.id,
        name: account.name,
        slug: account.slug,
      });

      toast.success('Login realizado com sucesso!');
      navigate('/');
      
    } catch (error) {
      if (error instanceof RequestTimeoutError) {
        toast.error('A conexão demorou mais que o esperado. Tente novamente.');
      } else {
        toast.error('Ocorreu um erro. Tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#1E1E1F] p-4">
      <div className="flex flex-col items-center gap-6 w-full max-w-md">
        <div className="bg-white rounded-2xl px-10 py-8 shadow-lg">
          <img
            src={agenciaLogo}
            alt="Sua Agência - Assessoria de Marketing"
            className="max-w-xs w-full h-auto"
          />
        </div>
        <Card className="w-full shadow-lg">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-bold text-center">
            {forgotMode ? 'Esqueci minha senha' : 'Portal do Cliente'}
          </CardTitle>
          <CardDescription className="text-center">
            {forgotMode ? 'Informe seu email para receber o link de redefinição.' : 'Entre com as credenciais fornecidas pela Sua Agência'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {forgotMode ? (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="forgotEmail">Email</Label>
                <Input
                  id="forgotEmail"
                  type="email"
                  placeholder="seu@email.com"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <Button type="submit" className="w-full bg-cta hover:bg-cta-hover text-cta-foreground font-semibold" disabled={forgotLoading}>
                {forgotLoading ? 'Enviando...' : 'Enviar link de redefinição'}
              </Button>
              <button
                type="button"
                onClick={() => setForgotMode(false)}
                className="w-full text-center text-sm text-muted-foreground hover:text-primary hover:underline"
              >
                Voltar para o login
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Senha</Label>
                    <button
                      type="button"
                      onClick={() => { setForgotEmail(email); setForgotMode(true); }}
                      className="text-xs text-muted-foreground hover:text-primary hover:underline"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full bg-cta hover:bg-cta-hover text-cta-foreground font-semibold"
                  disabled={loading}
                >
                  {loading ? 'Entrando...' : 'Entrar'}
                </Button>
              </form>
              <div className="mt-6 text-center">
                <p className="text-sm text-muted-foreground mb-2">
                  Não possui acesso? Entre em contato com a Sua Agência.
                </p>
                <Link
                  to="/admin-login"
                  className="text-sm text-muted-foreground hover:text-primary hover:underline"
                >
                  É administrador? Acessar painel
                </Link>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

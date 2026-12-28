import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { RequestTimeoutError, withTimeout, withTimeoutRetry } from '@/lib/withTimeout';
import agenciaLogo from '@/assets/agencia-ads-logo-new.png';

const LOGIN_TIMEOUT_MS = 12_000;

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();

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
      toast.error('Preencha todos os campos');
      return;
    }

    if (password.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres');
      return;
    }

    setLoading(true);

    try {
      const { error, user: currentUser } = await withTimeoutRetry(
        () => signIn(email, password),
        LOGIN_TIMEOUT_MS,
        'O acesso demorou mais que o esperado.',
      );
      
      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          toast.error('Email ou senha incorretos');
        } else {
          toast.error(error.message);
        }
        setLoading(false);
        return;
      }

      if (!currentUser) {
        toast.error('Erro ao autenticar');
        return;
      }

      // 1. Verificar se é admin (role = 'admin' em user_roles)
      const { data: roleData, error: roleError } = await withTimeout(
        supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', currentUser.id)
          .eq('role', 'admin')
          .maybeSingle(),
        LOGIN_TIMEOUT_MS,
        'Não foi possível confirmar o acesso de administrador.',
      );

      if (roleError) throw roleError;

      if (roleData) {
        toast.success('Login realizado com sucesso!');
        navigate('/admin');
        return;
      }

      // 2. Verificar se é funcionário da agência (agency_staff)
      const { data: staffData, error: staffError } = await withTimeout(
        supabase
          .from('agency_staff')
          .select('id, role, name')
          .eq('user_id', currentUser.id)
          .eq('is_active', true)
          .maybeSingle(),
        LOGIN_TIMEOUT_MS,
        'Não foi possível confirmar o acesso de funcionário.',
      );

      if (staffError) throw staffError;

      if (staffData) {
        toast.success(`Bem-vindo, ${staffData.name}!`);
        
        // Se for owner ou admin da agência, vai direto para /admin
        if (staffData.role === 'owner' || staffData.role === 'admin') {
          navigate('/admin');
        } else {
          // Colaborador vai para tela de seleção de cliente
          navigate('/selecionar-cliente');
        }
        return;
      }

      // 3. Não é admin nem funcionário - acesso negado
      await supabase.auth.signOut();
      toast.error('Este acesso é exclusivo para funcionários Sua Agência.');
    } catch (error) {
      console.error('Erro no login:', error);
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
            {forgotMode ? 'Esqueci minha senha' : 'Área de Funcionários'}
          </CardTitle>
          <CardDescription className="text-center">
            {forgotMode ? 'Informe seu email para receber o link de redefinição.' : 'Entre com suas credenciais para acessar o sistema'}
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
                  placeholder="seuemail@example.com"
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
                    placeholder="seuemail@example.com"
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
                      minLength={6}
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
                  {loading ? 'Carregando...' : 'Entrar'}
                </Button>
              </form>
              <div className="mt-4 text-center text-sm">
                <Link
                  to="/auth"
                  className="text-primary hover:underline"
                >
                  É cliente? Acesse aqui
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

import { useAccessProfile } from '@/hooks/useAccessProfile';

/**
 * Verifica se o usuário logado é um funcionário ativo da agência,
 * independentemente da conta atualmente selecionada.
 */
export function useIsAgencyStaff() {
  const { isStaff, loading, error } = useAccessProfile();
  if (error) console.error('Erro ao verificar equipe da agência:', error);
  return { isStaff, loading };
}

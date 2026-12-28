import { useState, useCallback } from 'react';

interface Account {
  id: string;
  name: string;
  slug: string;
}

const STORAGE_KEY = 'currentAccount';

export function useCurrentAccount() {
  const [currentAccount, setCurrentAccountState] = useState<Account | null>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  });

  const setCurrentAccount = useCallback((account: Account | null) => {
    setCurrentAccountState(account);
    if (account) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const clearCurrentAccount = useCallback(() => {
    setCurrentAccountState(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return {
    currentAccount,
    currentAccountId: currentAccount?.id,
    currentAccountName: currentAccount?.name,
    setCurrentAccount,
    clearCurrentAccount,
  };
}

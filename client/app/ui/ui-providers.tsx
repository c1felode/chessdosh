"use client";

import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, useState, type ReactNode } from "react";
import messages from "../../messages/uz.json";
import { syncAppearance } from "../appearance";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
const ACCOUNT_KEY = "chessdosh.account.v1";
type Account = { accessToken: string; user: { id: string; username: string; role: string; name?: string | null; lang?: string } };
type AccountContextValue = {
  account: Account | null;
  setAccount: (account: Account | null) => void;
  sessionWarning: string;
};
type SessionWarning = { userId: string; message: string } | null;
const AccountContext = createContext<AccountContextValue | null>(null);

function subscribeAccount(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("chessdosh:account", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("chessdosh:account", onChange);
  };
}

function accountSnapshot() {
  try {
    return window.localStorage.getItem(ACCOUNT_KEY) ?? "";
  } catch {
    return "";
  }
}

function parseAccount(raw: string): Account | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const account = value as Partial<Account>;
    if (
      typeof account.accessToken !== "string" ||
      typeof account.user?.id !== "string" ||
      typeof account.user.username !== "string" ||
      typeof account.user.role !== "string"
    ) return null;
    return account as Account;
  } catch {
    return null;
  }
}

export function useAccount() {
  const session = useContext(AccountContext);
  if (!session) throw new Error("UiProviders is missing");
  return session;
}

export function UiProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } } }));
  const rawAccount = useSyncExternalStore(subscribeAccount, accountSnapshot, () => "");
  const account = useMemo(() => parseAccount(rawAccount), [rawAccount]);
  const [warningState, setWarningState] = useState<SessionWarning>(null);
  const sessionWarning = warningState && account && warningState.userId === account.user.id ? warningState.message : "";
  const token = account?.accessToken;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void syncAppearance(token, controller.signal).catch(() => {});
    return () => controller.abort();
  }, [token]);

  const setAccount = useCallback((next: Account | null) => {
    if (next) window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(next));
    else window.localStorage.removeItem(ACCOUNT_KEY);
    window.dispatchEvent(new Event("chessdosh:account"));
  }, []);

  useEffect(() => {
    if (!account) return;

    const controller = new AbortController();
    void fetch(`${API_URL}/me`, {
      headers: { Authorization: `Bearer ${account.accessToken}` },
      signal: controller.signal,
    }).then(async (response) => {
      if (response.status === 401) {
        setAccount(null);
        return;
      }
      if (!response.ok) throw new Error("Hisobni tekshirib bo‘lmadi.");
      const user = await response.json() as Account["user"];
      if (user.id !== account.user.id) {
        setAccount(null);
        throw new Error("Hisob sessiyasi mos kelmadi. Qayta kiring.");
      }
      const currentUser = account.user;
      if (
        user.username !== currentUser.username ||
        user.role !== currentUser.role ||
        user.name !== currentUser.name ||
        user.lang !== currentUser.lang
      ) setAccount({ ...account, user });
      setWarningState(null);
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setWarningState({
        userId: account.user.id,
        message: error instanceof Error ? error.message : "Serverga ulanib bo‘lmadi.",
      });
    });

    return () => controller.abort();
  }, [account, setAccount]);

  const contextValue = useMemo(() => ({ account, setAccount, sessionWarning }), [account, setAccount, sessionWarning]);
  return (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="uz" messages={messages} timeZone="Asia/Tashkent">
        <AccountContext.Provider value={contextValue}>{children}</AccountContext.Provider>
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

"use client";

import { NextIntlClientProvider } from "next-intl";
import { createContext, useContext, useState, type ReactNode } from "react";
import messages from "../../messages/ru.json";

type Account = { accessToken: string; user: { id: string; username: string; role: string } };
const AccountContext = createContext<{ account: Account | null; setAccount: (account: Account | null) => void } | null>(null);

export function useAccount() {
  const session = useContext(AccountContext);
  if (!session) throw new Error("UiProviders is missing");
  return session;
}

export function UiProviders({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  return (
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="Asia/Tashkent">
      <AccountContext.Provider value={{ account, setAccount }}>{children}</AccountContext.Provider>
    </NextIntlClientProvider>
  );
}

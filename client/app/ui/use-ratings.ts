"use client";

import { useEffect, useState } from "react";
import { useAccount } from "./ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
type RatingCategory = "BULLET" | "BLITZ" | "RAPID";
type RatingState = {
  userId: string;
  values: Partial<Record<RatingCategory, number>>;
  error: string;
};

export function useRatings() {
  const { account } = useAccount();
  const [state, setState] = useState<RatingState | null>(null);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    const load = () => {
      void fetch(`${API_URL}/ratings/me`, {
        headers: { Authorization: `Bearer ${account.accessToken}` },
        signal: controller.signal,
      }).then(async (response) => {
        if (!response.ok) {
          const data = await response.json().catch(() => ({})) as { message?: string };
          throw new Error(data.message ?? "Reytinglarni yuklab bo‘lmadi.");
        }
        const rows = await response.json() as Array<{ category: string; value: number }>;
        const values: Partial<Record<RatingCategory, number>> = {};
        for (const row of rows) {
          if ((row.category === "BULLET" || row.category === "BLITZ" || row.category === "RAPID") && Number.isFinite(row.value)) {
            values[row.category] = row.value;
          }
        }
        if (Object.keys(values).length !== 3) throw new Error("Server to‘liq reyting ma’lumotini qaytarmadi.");
        setState({ userId: account.user.id, values, error: "" });
      }).catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          userId: account.user.id,
          values: {},
          error: failure instanceof Error ? failure.message : "Reytinglarni yuklab bo‘lmadi.",
        });
      });
    };

    load();
    window.addEventListener("chessdosh:ratings-updated", load);

    return () => {
      controller.abort();
      window.removeEventListener("chessdosh:ratings-updated", load);
    };
  }, [account]);

  if (!account || state?.userId !== account.user.id) return { ratings: null, error: "" };
  return { ratings: state.values, error: state.error };
}

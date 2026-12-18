"use client";

import { useQuery } from "@tanstack/react-query";
import { useAccount } from "./ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
type RatingCategory = "BULLET" | "BLITZ" | "RAPID";

export function useRatings() {
  const { account } = useAccount();
  const query = useQuery({
    queryKey: ["ratings", account?.user.id],
    enabled: !!account,
    queryFn: async ({ signal }) => {
      if (!account) throw new Error("Hisobga kiring.");
      const response = await fetch(`${API_URL}/ratings/me`, {
        headers: { Authorization: `Bearer ${account.accessToken}` },
        signal,
      });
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
      return values;
    },
  });
  return { ratings: query.data ?? null, error: query.error?.message ?? "" };
}

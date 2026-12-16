"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "./ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
export type Friend = { id: string; username: string };
export type FriendRequest = { id: string; user: Friend | null };
type FriendState = {
  userId: string;
  friends: Friend[];
  incoming: FriendRequest[];
  error: string;
};

async function readResponse<T>(response: Response, fallback: string): Promise<T> {
  const data = await response.json().catch(() => ({})) as { message?: string };
  if (!response.ok) throw new Error(data.message ?? fallback);
  return data as T;
}

async function loadFriendData(token: string, signal?: AbortSignal) {
  const headers = { Authorization: `Bearer ${token}` };
  const [friendsResponse, incomingResponse] = await Promise.all([
    fetch(`${API_URL}/friends`, { headers, signal }),
    fetch(`${API_URL}/friends/incoming`, { headers, signal }),
  ]);
  const [friends, incoming] = await Promise.all([
    readResponse<Friend[]>(friendsResponse, "Do‘stlar ro‘yxatini yuklab bo‘lmadi."),
    readResponse<FriendRequest[]>(incomingResponse, "So‘rovlarni yuklab bo‘lmadi."),
  ]);
  return { friends, incoming };
}

export function useFriends() {
  const { account } = useAccount();
  const [state, setState] = useState<FriendState | null>(null);

  const refresh = useCallback(async () => {
    if (!account) return;
    try {
      const { friends, incoming } = await loadFriendData(account.accessToken, AbortSignal.timeout(7000));
      setState({ userId: account.user.id, friends, incoming, error: "" });
    } catch (failure) {
      setState({
        userId: account.user.id,
        friends: [],
        incoming: [],
        error: failure instanceof Error ? failure.message : "Do‘stlar ma’lumotini yuklab bo‘lmadi.",
      });
    }
  }, [account]);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    void loadFriendData(account.accessToken, controller.signal).then(({ friends, incoming }) => {
      setState({ userId: account.user.id, friends, incoming, error: "" });
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      setState({
        userId: account.user.id,
        friends: [],
        incoming: [],
        error: failure instanceof Error ? failure.message : "Do‘stlar ma’lumotini yuklab bo‘lmadi.",
      });
    });
    return () => controller.abort();
  }, [account]);

  if (!account || state?.userId !== account.user.id) {
    return { friends: [] as Friend[], incoming: [] as FriendRequest[], error: "", loading: !!account, refresh };
  }
  return { friends: state.friends, incoming: state.incoming, error: state.error, loading: false, refresh };
}

export async function sendFriendRequest(token: string, username: string) {
  return readResponse<{ id: string }>(await fetch(`${API_URL}/friends/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ username }),
    signal: AbortSignal.timeout(7000),
  }), "Do‘stlik so‘rovi yuborilmadi.");
}

export async function acceptFriendRequest(token: string, requesterId: string) {
  return readResponse<{ id: string }>(await fetch(`${API_URL}/friends/${encodeURIComponent(requesterId)}/accept`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(7000),
  }), "So‘rovni qabul qilib bo‘lmadi.");
}

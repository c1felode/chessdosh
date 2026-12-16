"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, Check, ChevronDown, CircleUserRound, Clock3, Crown, Mail, MessageCircle,
  Search, Send, Shield, Swords, UserMinus, UserPlus, Users, X,
} from "lucide-react";
import { mockFriends } from "../../src/data/catalog";
import { Button } from "../ui/button";
import { useAccount } from "../ui/ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
type Friend = { id: string; username: string; rating: number; rapid: number; blitz: number; bullet: number; online: boolean; country: string };
type Incoming = { id: string; user: { id: string; username: string } | null };
type Tab = "all" | "online" | "requests";

const friendFixtures: Friend[] = mockFriends;
const initialRequests: Incoming[] = [
  { id: "request-1", user: { id: "requester-1", username: "ZilolaKnight" } },
  { id: "request-2", user: { id: "requester-2", username: "Bekzod_200" } },
];

export default function FriendsPage() {
  const { account } = useAccount();
  const router = useRouter();
  const [friends, setFriends] = useState<Friend[]>(friendFixtures);
  const [incoming, setIncoming] = useState(initialRequests);
  const [outgoing, setOutgoing] = useState<string[]>(["KnightRunner"]);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!account) return;
    const headers = { Authorization: `Bearer ${account.accessToken}` };
    void Promise.all([
      fetch(`${API_URL}/friends`, { headers }).then(async (response) => {
        if (!response.ok) throw new Error("Do‘stlar ro‘yxatini yuklab bo‘lmadi.");
        return response.json() as Promise<Array<{ id: string; username: string }>>;
      }),
      fetch(`${API_URL}/friends/incoming`, { headers }).then(async (response) => {
        if (!response.ok) throw new Error("So‘rovlarni yuklab bo‘lmadi.");
        return response.json() as Promise<Incoming[]>;
      }),
    ]).then(([rows, requests]) => {
      const actual = rows.map((row) => {
        const fixture = friendFixtures.find((item) => item.username === row.username);
        return fixture ? { ...fixture, id: row.id } : {
          id: row.id, username: row.username, rating: 800, rapid: 800, blitz: 800, bullet: 800, online: false, country: "🇺🇿",
        };
      });
      setFriends(actual);
      setIncoming(requests);
      setError("");
    }).catch((failure: Error) => setError(failure.message));
  }, [account]);

  const visibleFriends = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("uz-UZ");
    return friends.filter((friend) =>
      (tab !== "online" || friend.online) &&
      (!normalized || friend.username.toLocaleLowerCase("uz-UZ").includes(normalized)),
    );
  }, [friends, query, tab]);

  async function sendRequest() {
    const name = query.trim();
    if (!name) return;
    setError("");
    if (account) {
      try {
        const response = await fetch(`${API_URL}/friends/request`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.accessToken}` },
          body: JSON.stringify({ username: name }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "So‘rov yuborilmadi.");
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "So‘rov yuborilmadi.");
        return;
      }
    }
    setOutgoing((current) => current.includes(name) ? current : [name, ...current]);
    setNotice(`${name} foydalanuvchisiga do‘stlik so‘rovi yuborildi.`);
    setQuery("");
  }

  async function acceptRequest(request: Incoming) {
    if (!request.user) return;
    if (account) {
      try {
        const response = await fetch(`${API_URL}/friends/${encodeURIComponent(request.user.id)}/accept`, {
          method: "POST",
          headers: { Authorization: `Bearer ${account.accessToken}` },
        });
        if (!response.ok) {
          const data = await response.json();
          throw new Error(data.message ?? "So‘rovni qabul qilib bo‘lmadi.");
        }
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "So‘rovni qabul qilib bo‘lmadi.");
        return;
      }
    }
    const fixture = friendFixtures.find((item) => item.username === request.user?.username);
    setFriends((current) => current.some((friend) => friend.username === request.user?.username)
      ? current
      : [...current, fixture ?? { id: request.user!.id, username: request.user!.username, rating: 800, rapid: 800, blitz: 800, bullet: 800, online: false, country: "🇺🇿" }]);
    setIncoming((current) => current.filter((item) => item.id !== request.id));
    setNotice(`${request.user.username} do‘stlar ro‘yxatiga qo‘shildi.`);
  }

  function challenge(friend: Friend) {
    router.push(`/play/friend?friend=${encodeURIComponent(friend.id)}`);
  }

  function removeFriend(friend: Friend) {
    setFriends((current) => current.filter((item) => item.id !== friend.id));
    setNotice(`${friend.username} ushbu ko‘rinishdan olib tashlandi.`);
  }

  const onlineCount = friends.filter((friend) => friend.online).length;
  return (
    <div className="route-page friends-page">
      <header className="page-heading friends-heading">
        <div><p className="eyebrow">JAMOA MAYDONI</p><h1>Do‘stlar</h1><p className="muted">Do‘stlaringiz bilan o‘ynang, natijalarni kuzating va yangi raqiblar toping.</p></div>
        <div className="friends-count-card"><Users size={18} /><div><strong>{friends.length}</strong><span>do‘st</span></div><i /> <div><strong>{onlineCount}</strong><span>onlayn</span></div></div>
      </header>

      <div className="friends-layout-page">
        <main className="friends-main">
          <section className="card friend-actions-card">
            <div className="section-heading"><div><p className="eyebrow">YANGI ALOQA</p><h2>Do‘stlaringizni taklif qiling</h2></div><span className="action-icon friend"><UserPlus size={19} /></span></div>
            <div className="friend-actions-grid">
              <button onClick={() => document.getElementById("friend-search")?.focus()}><span><Search size={17} /></span><strong>O‘yinchi qidirish</strong><small>Taxallus bo‘yicha toping</small><ArrowRight size={16} /></button>
              <Link href="/play/friend"><span><Send size={17} /></span><strong>Taklif havolasi</strong><small>Partiyaga birga kiring</small><ArrowRight size={16} /></Link>
            </div>
          </section>

          <section className="card friend-list-card">
            <div className="section-heading">
              <div><p className="eyebrow">SIZNING JAMOANGIZ</p><h2>O‘yinchilar</h2></div>
              <div className="friend-sort">Faollik bo‘yicha <ChevronDown size={15} /></div>
            </div>
            <div className="friend-search-row">
              <Search size={18} />
              <input id="friend-search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter") void sendRequest();
              }} placeholder="Ism yoki foydalanuvchi nomi bo‘yicha qidiring" />
              {query && <button className="icon-button" aria-label="Qidiruvni tozalash" onClick={() => setQuery("")}><X size={15} /></button>}
              <button className="ui-button ui-button-secondary friend-search-action" onClick={() => void sendRequest()}><UserPlus size={15} /> So‘rov</button>
            </div>
            <div className="segmented-tabs" role="tablist" aria-label="Do‘stlar filtri">
              <button className={tab === "all" ? "active" : ""} onClick={() => setTab("all")} role="tab" aria-selected={tab === "all"}>Barcha do‘stlar <span>{friends.length}</span></button>
              <button className={tab === "online" ? "active" : ""} onClick={() => setTab("online")} role="tab" aria-selected={tab === "online"}>Onlayn <span>{onlineCount}</span></button>
              <button className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")} role="tab" aria-selected={tab === "requests"}>So‘rovlar <span>{incoming.length + outgoing.length}</span></button>
            </div>
            {notice && <p className="inline-notice" role="status"><Check size={15} />{notice}<button className="icon-button" aria-label="Xabarni yopish" onClick={() => setNotice("")}><X size={14} /></button></p>}
            {error && <p className="error" role="alert">{error}</p>}

            {tab === "requests" ? (
              <div className="request-list">
                <h3>Kiruvchi so‘rovlar <span>{incoming.length}</span></h3>
                {incoming.map((request) => request.user && (
                  <div className="request-row" key={request.id}>
                    <div className="avatar">{request.user.username.slice(0, 1)}</div><div className="request-info"><strong>{request.user.username}</strong><small>Do‘st bo‘lishni xohlaydi</small></div>
                    <Button onClick={() => void acceptRequest(request)}><Check size={15} /> Qabul qilish</Button>
                    <button className="icon-button" aria-label="Rad etish" onClick={() => setIncoming((current) => current.filter((item) => item.id !== request.id))}><X size={16} /></button>
                  </div>
                ))}
                {!incoming.length && <div className="empty-state"><Mail size={21} /><strong>Yangi so‘rov yo‘q</strong><small>Yuborilgan so‘rovlar shu yerda ko‘rinadi.</small></div>}
                <h3 className="outgoing-heading">Yuborilgan so‘rovlar <span>{outgoing.length}</span></h3>
                {outgoing.map((name) => <div className="outgoing-row" key={name}><CircleUserRound size={17} /><strong>{name}</strong><span><Clock3 size={13} /> Kutilmoqda</span></div>)}
              </div>
            ) : (
              <div className="friend-rows">
                {visibleFriends.map((friend) => (
                  <article className="friend-row" key={friend.id}>
                    <div className="friend-avatar-wrap"><div className="avatar friend-avatar">{friend.username.slice(0, 1).toUpperCase()}</div><span className={`presence-dot${friend.online ? " online" : ""}`} /></div>
                    <div className="friend-identity"><div><strong>{friend.username}</strong><span className="country-flag">{friend.country}</span></div><small>{friend.online ? "Hozir onlayn" : "Yaqinda faol bo‘lgan"}</small></div>
                    <div className="friend-ratings"><span><b>RAP</b>{friend.rapid}</span><span><b>BLZ</b>{friend.blitz}</span><span><b>BUL</b>{friend.bullet}</span></div>
                    <div className="friend-row-actions">
                      <button className="icon-button" aria-label={`${friend.username} ga xabar`} onClick={() => setNotice(`${friend.username} bilan xabarlar tez orada yoqiladi.`)}><MessageCircle size={17} /></button>
                      <button className="icon-button challenge-icon" aria-label={`${friend.username} ni chaqirish`} onClick={() => challenge(friend)}><Swords size={17} /></button>
                      <button className="icon-button" aria-label="Qo‘shimcha amallar" onClick={() => removeFriend(friend)}><UserMinus size={17} /></button>
                    </div>
                  </article>
                ))}
                {!visibleFriends.length && <div className="empty-state"><Search size={21} /><strong>O‘yinchi topilmadi</strong><small>Nomini tekshiring yoki so‘rov yuboring.</small></div>}
              </div>
            )}
          </section>
        </main>

        <aside className="friends-rail">
          <section className="card friend-stats-card">
            <div className="section-heading"><div><p className="eyebrow">DO‘STLAR ORASIDA</p><h2>Reyting jadvali</h2></div><Crown size={18} className="text-accent" /></div>
            <div className="friend-league-mode"><Shield size={15} /> Blits reytingi <ChevronDown size={14} /></div>
            {friends.slice().sort((a, b) => b.blitz - a.blitz).slice(0, 4).map((friend, index) => (
              <div className="friend-leader-row" key={friend.id}><span className="leader-rank">{String(index + 1).padStart(2, "0")}</span><span className="avatar tiny">{friend.username.slice(0, 1)}</span><strong>{friend.username}</strong><b>{friend.blitz}</b></div>
            ))}
            <Link href="/leagues" className="full-width-link">To‘liq jadval <ArrowRight size={15} /></Link>
          </section>
          <section className="invite-promo">
            <div className="invite-promo-icon"><Users size={20} /></div><p className="eyebrow">HAMJAMOANI KENGAYTIRING</p>
            <h3>Yaxshi partiya — do‘st bilan</h3><p>Taklif havolasini yuboring va birga taxtaga o‘tiring.</p>
            <Link className="ui-button ui-button-primary wide-button" href="/play/friend">Do‘stni chaqirish <ArrowRight size={16} /></Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRight, Check, ChevronDown, Mail, Search, Send, Swords, UserPlus, Users, X,
} from "lucide-react";
import { Button } from "../ui/button";
import { useAccount } from "../ui/ui-providers";
import { acceptFriendRequest, sendFriendRequest, useFriends } from "../ui/use-friends";

type Tab = "all" | "requests";

export default function FriendsPage() {
  const { account } = useAccount();
  const router = useRouter();
  const { friends, incoming, error: dataError, loading, refresh } = useFriends();
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const visibleFriends = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("uz-UZ");
    return friends.filter((friend) => !normalized || friend.username.toLocaleLowerCase("uz-UZ").includes(normalized));
  }, [friends, query]);

  async function sendRequest() {
    const name = query.trim();
    if (!name) return;
    setError("");
    if (!account) {
      window.dispatchEvent(new Event("chessdosh:open-auth"));
      return;
    }
    try {
      await sendFriendRequest(account.accessToken, name);
      setNotice(`${name} foydalanuvchisiga so‘rov yuborildi.`);
      setQuery("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "So‘rov yuborilmadi.");
    }
  }

  async function acceptRequest(request: (typeof incoming)[number]) {
    if (!request.user) return;
    if (!account) {
      window.dispatchEvent(new Event("chessdosh:open-auth"));
      return;
    }
    try {
      await acceptFriendRequest(account.accessToken, request.user.id);
      await refresh();
      setNotice(`${request.user.username} do‘stlar ro‘yxatiga qo‘shildi.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "So‘rovni qabul qilib bo‘lmadi.");
    }
  }

  function challenge(friend: (typeof friends)[number]) {
    router.push(`/play/friend?friend=${encodeURIComponent(friend.id)}`);
  }

  return (
    <div className="route-page friends-page">
      <header className="page-heading friends-heading">
        <div><p className="eyebrow">JAMOA MAYDONI</p><h1>Do‘stlar</h1><p className="muted">Do‘stlaringiz bilan o‘ynang, natijalarni kuzating va yangi raqiblar toping.</p></div>
        <div className="friends-count-card"><Users size={18} /><div><strong>{friends.length}</strong><span>do‘st</span></div></div>
      </header>

      <div className="friends-layout-page">
        <main className="friends-main">
          <section className="card friend-actions-card">
            <div className="section-heading"><div><p className="eyebrow">YANGI ALOQA</p><h2>Do‘stlaringizni taklif qiling</h2></div><span className="action-icon friend"><UserPlus size={19} /></span></div>
            <div className="friend-actions-grid">
            <button onClick={() => document.getElementById("friend-search")?.focus()}><span><Search size={17} /></span><strong>Do‘st qidirish</strong><small>Taxallus bo‘yicha so‘rov yuboring</small><ArrowRight size={16} /></button>
              <Link href="/play/friend"><span><Send size={17} /></span><strong>Taklif havolasi</strong><small>Partiyaga birga kiring</small><ArrowRight size={16} /></Link>
            </div>
          </section>

          <section className="card friend-list-card">
            <div className="section-heading">
              <div><p className="eyebrow">SIZNING JAMOANGIZ</p><h2>O‘yinchilar</h2></div>
              <div className="friend-sort">Server ma’lumotlari <ChevronDown size={15} /></div>
            </div>
            <div className="friend-search-row">
              <Search size={18} />
              <input id="friend-search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter") void sendRequest();
              }} placeholder="Do‘stlarni filtrlash yoki foydalanuvchi nomi bilan so‘rov yuborish" />
              {query && <button className="icon-button" aria-label="Qidiruvni tozalash" onClick={() => setQuery("")}><X size={15} /></button>}
              <button className="ui-button ui-button-secondary friend-search-action" onClick={() => void sendRequest()}><UserPlus size={15} /> So‘rov</button>
            </div>
            <div className="segmented-tabs" role="tablist" aria-label="Do‘stlar filtri">
              <button className={tab === "all" ? "active" : ""} onClick={() => setTab("all")} role="tab" aria-selected={tab === "all"}>Barcha do‘stlar <span>{friends.length}</span></button>
              <button className={tab === "requests" ? "active" : ""} onClick={() => setTab("requests")} role="tab" aria-selected={tab === "requests"}>So‘rovlar <span>{incoming.length}</span></button>
            </div>
            {notice && <p className="inline-notice" role="status"><Check size={15} />{notice}<button className="icon-button" aria-label="Xabarni yopish" onClick={() => setNotice("")}><X size={14} /></button></p>}
            {(error || dataError) && <p className="error" role="alert">{error || dataError}</p>}
            {!account && <div className="signin-callout"><span className="callout-icon"><Users size={18} /></span><div><strong>Hisobingizga kiring</strong><small>Do‘stlar ro‘yxati va so‘rovlar serverdan yuklanadi.</small></div><Button onClick={() => window.dispatchEvent(new Event("chessdosh:open-auth"))}>Kirish</Button></div>}

            {tab === "requests" ? (
              <div className="request-list">
                {!account ? <p className="muted">Kirishdan so‘ng so‘rovlaringiz shu yerda ko‘rinadi.</p> : <>
                <h3>Kiruvchi so‘rovlar <span>{incoming.length}</span></h3>
                {incoming.map((request) => request.user && (
                  <div className="request-row" key={request.id}>
                    <div className="avatar">{request.user.username.slice(0, 1)}</div><div className="request-info"><strong>{request.user.username}</strong><small>Do‘st bo‘lishni xohlaydi</small></div>
                    <Button onClick={() => void acceptRequest(request)}><Check size={15} /> Qabul qilish</Button>
                  </div>
                ))}
                {!incoming.length && !loading && <div className="empty-state"><Mail size={21} /><strong>Yangi so‘rov yo‘q</strong><small>Kelgan so‘rovlar shu yerda ko‘rinadi.</small></div>}
                {loading && <p className="muted">So‘rovlar yuklanmoqda…</p>}
                </>}
              </div>
            ) : (
              <div className="friend-rows">
                {visibleFriends.map((friend) => (
                  <article className="friend-row" key={friend.id}>
                    <div className="friend-avatar-wrap"><div className="avatar friend-avatar">{friend.username.slice(0, 1).toUpperCase()}</div></div>
                    <div className="friend-identity"><div><strong>{friend.username}</strong></div><small>Do‘st</small></div>
                    <div className="friend-row-actions">
                      <Button variant="secondary" onClick={() => challenge(friend)}><Swords size={15} /> Chaqirish</Button>
                    </div>
                  </article>
                ))}
                {!visibleFriends.length && !loading && <div className="empty-state"><Search size={21} /><strong>Do‘stlar topilmadi</strong><small>{account ? "Foydalanuvchi nomi bilan so‘rov yuboring." : "Do‘stlaringizni ko‘rish uchun hisobga kiring."}</small></div>}
                {loading && <p className="muted">Do‘stlar yuklanmoqda…</p>}
              </div>
            )}
          </section>
        </main>

        <aside className="friends-rail">
          <section className="card friend-stats-card">
            <div className="section-heading"><div><p className="eyebrow">DO‘STLAR BILAN</p><h2>Partiyaga taklif qiling</h2></div><Swords size={18} className="text-accent" /></div>
            <p className="muted">Taklif xonasini yarating va havolani do‘stlaringizga yuboring. Reyting va onlayn holat server API qo‘shilgach ko‘rsatiladi.</p>
            <Link href="/play/friend" className="full-width-link">Taklif yaratish <ArrowRight size={15} /></Link>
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

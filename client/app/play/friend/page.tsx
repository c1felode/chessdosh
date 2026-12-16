"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Link2, Radio, Share2, Shield,
  Swords, Users, Zap,
} from "lucide-react";
import Link from "next/link";
import { io } from "socket.io-client";
import { mockFriends } from "../../../src/data/catalog";
import { Button } from "../../ui/button";
import { useAccount } from "../../ui/ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
const timeControls = [
  { value: "180+0", label: "3+0 Blits" },
  { value: "300+0", label: "5+0 Blits" },
  { value: "600+0", label: "10+0 Rapid" },
];
type Friend = { id: string; username: string; rating: number; online: boolean };

export default function PlayWithFriendPage() {
  const { account } = useAccount();
  const [friends, setFriends] = useState<Friend[]>(mockFriends);
  const [control, setControl] = useState(timeControls[0].value);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteKind, setInviteKind] = useState<"live" | "demo" | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!account) return;
    void fetch(`${API_URL}/friends`, { headers: { Authorization: `Bearer ${account.accessToken}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error("Do‘stlar ro‘yxatini yuklab bo‘lmadi.");
        return response.json() as Promise<Array<{ id: string; username: string }>>;
      })
      .then((rows) => setFriends(rows.map((row) => {
        const fixture = mockFriends.find((friend) => friend.username === row.username);
        return { id: row.id, username: row.username, rating: fixture?.rating ?? 800, online: fixture?.online ?? false };
      })))
      .catch((failure: Error) => setError(failure.message));
  }, [account]);

  async function createInvite() {
    setError("");
    setBusy(true);
    try {
      const [base, inc] = control.split("+").map(Number);
      let id: string;
      if (account) {
        const response = await fetch(`${API_URL}/games`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.accessToken}` },
          body: JSON.stringify({ base, inc }),
          signal: AbortSignal.timeout(7000),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "Taklif xonasini yaratib bo‘lmadi.");
        if (typeof data.id !== "string") throw new Error("Server taklif kodi qaytarmadi.");
        id = data.id;
        setInviteKind("live");
      } else {
        id = `demo-${crypto.randomUUID()}`;
        setInviteKind("demo");
      }
      const url = new URL("/play", window.location.origin);
      if (account) url.searchParams.set("game", id);
      else url.searchParams.set("invite", id);
      setInviteLink(url.toString());
      setNotice(account ? "O‘yin xonasi yaratildi. Havolani do‘stingizga yuboring." : "Demo havola tayyor. Haqiqiy partiya uchun hisobga kiring.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Taklif yaratilmadi.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setNotice("Taklif havolasi nusxalandi.");
    } catch {
      setError("Havolani nusxalab bo‘lmadi. Uni belgilang va qo‘lda nusxalang.");
    }
  }

  async function shareInvite() {
    if (!inviteLink) return;
    if (!navigator.share) {
      await copyInvite();
      return;
    }
    try {
      await navigator.share({ title: "Chessdosh partiyasi", text: "Men bilan shaxmat o‘ynang!", url: inviteLink });
    } catch (failure) {
      if (failure instanceof Error && failure.name !== "AbortError") setError("Taklifni ulashib bo‘lmadi.");
    }
  }

  async function challengeFriend(friend: Friend) {
    setError("");
    if (!account) {
      window.dispatchEvent(new Event("chessdosh:open-auth"));
      return;
    }
    const [base, inc] = control.split("+").map(Number);
    const connection = io(API_URL, { auth: { token: account.accessToken } });
    setBusy(true);
    connection.on("connect", async () => {
      try {
        const reply = await connection.timeout(5000).emitWithAck("challenge:create", { friendId: friend.id, base, inc }) as
          | { ok: true; challenge: { id: string } }
          | { ok: false; error: { message: string } };
        if (!reply.ok) throw new Error(reply.error.message);
        setNotice(`Taklif ${friend.username} ga yuborildi.`);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Chaqiruv yuborilmadi.");
      } finally {
        setBusy(false);
        connection.disconnect();
      }
    });
    connection.on("connect_error", () => {
      setError("O‘yin serveriga ulanib bo‘lmadi.");
      setBusy(false);
      connection.disconnect();
    });
  }

  return (
    <div className="route-page friend-play-page">
      <div className="page-heading">
        <div><p className="eyebrow">DO‘STLAR BILAN PARTIYA</p><h1>Birga o‘ynang</h1><p className="muted">O‘yin xonasi yarating yoki onlayn do‘stingizni bevosita chaqiring.</p></div>
        <Link className="ui-button ui-button-secondary back-link" href="/friends"><ArrowLeft size={16} /> Do‘stlarga qaytish</Link>
      </div>

      <div className="friend-invite-layout">
        <main className="friend-invite-main">
          <section className="card invite-create-card">
            <div className="invite-card-heading"><span className="invite-create-icon"><Link2 size={21} /></span><div><p className="eyebrow">BIR MARTALIK HAVOLA</p><h2>Do‘stingizni taxtaga taklif qiling</h2></div></div>
            <p className="muted">Xonani oching, havolani yuboring va do‘stingiz qo‘shilgach partiyani boshlang.</p>
            <div className="invite-controls">
              <label htmlFor="friend-time-control">Vaqt nazorati</label>
              <select id="friend-time-control" value={control} onChange={(event) => setControl(event.target.value)}>
                {timeControls.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
              </select>
              <Button disabled={busy} onClick={() => void createInvite()}><Swords size={17} /> {busy ? "Tayyorlanmoqda…" : "Taklif xonasini yaratish"}</Button>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            {notice && <p className="inline-notice" role="status"><Check size={15} />{notice}</p>}
            {inviteLink && (
              <div className="invite-result">
                <div className="invite-link-line"><Link2 size={16} /><input value={inviteLink} readOnly onFocus={(event) => event.target.select()} /><button className="ui-button ui-button-secondary" onClick={() => void copyInvite()}><Copy size={15} /> Nusxa olish</button></div>
                <div className="invite-share-row"><span className={`invite-kind ${inviteKind}`}>{inviteKind === "live" ? <Radio size={13} /> : <Shield size={13} />}{inviteKind === "live" ? "Jonli xona" : "Demo havola"}</span><button className="text-button" onClick={() => void shareInvite()}><Share2 size={15} /> Ulashish</button></div>
              </div>
            )}
          </section>

          <section className="card friend-challenge-card">
            <div className="section-heading"><div><p className="eyebrow">TEZKOR CHAQRUV</p><h2>Do‘stlar ro‘yxati</h2></div><Link href="/friends" className="subtle-link">Barchasi <ArrowRight size={15} /></Link></div>
            <p className="muted">Onlayn do‘stingizga hozir tanlangan vaqt nazorati bilan chaqiruv yuboring.</p>
            <div className="challenge-friend-list">
              {friends.map((friend) => (
                <div className="challenge-friend-row" key={friend.id}>
                  <div className="friend-avatar-wrap"><div className="avatar friend-avatar">{friend.username.slice(0, 1)}</div><span className={`presence-dot${friend.online ? " online" : ""}`} /></div>
                  <div className="request-info"><strong>{friend.username}</strong><small>{friend.online ? "Hozir onlayn" : "Oflayn"} · {friend.rating} reyting</small></div>
                  <Button variant="secondary" disabled={busy || !friend.online} onClick={() => void challengeFriend(friend)}><Swords size={15} /> Chaqirish</Button>
                </div>
              ))}
              {!friends.length && <div className="empty-state"><Users size={20} /><strong>Do‘stlar ro‘yxati bo‘sh</strong><small>Avval yangi o‘yinchilar bilan tanishing.</small><Link href="/friends" className="text-button">O‘yinchilarni topish <ArrowRight size={14} /></Link></div>}
            </div>
          </section>
        </main>

        <aside className="friend-invite-rail">
          <section className="card qr-card">
            <p className="eyebrow">TELEFONDAN QO‘SHILING</p><h2>QR kodni skanerlang</h2>
            <p className="muted">Havolani yaratgandan so‘ng do‘stingiz kodni telefon kamerasi bilan skanerlashi mumkin.</p>
            <div className={`qr-frame${inviteLink ? " ready" : ""}`}>
              {inviteLink ? <QRCodeSVG value={inviteLink} size={156} level="M" includeMargin /> : <div className="qr-placeholder"><div /><div /><div /><span><Zap size={18} /></span></div>}
            </div>
            <button className="ui-button ui-button-secondary wide-button" disabled={!inviteLink} onClick={() => void shareInvite()}><ExternalLink size={15} /> Havolani ulashish</button>
          </section>
          <section className="friend-safety-card"><Shield size={18} /><div><strong>Yopiq va xavfsiz</strong><small>Havola orqali faqat kerakli do‘stingiz xonaga qo‘shiladi.</small></div></section>
        </aside>
      </div>
    </div>
  );
}

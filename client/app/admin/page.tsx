"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check, RefreshCw, School, Search, Shield, ShieldAlert,
  ShieldCheck, Sparkles, UserCheck, Users, X,
} from "lucide-react";
import { API_URL } from "../appearance";
import { Button } from "../ui/button";
import { useAccount } from "../ui/ui-providers";
import { useCatalog } from "../../src/data/use-catalog";

type Role = "STUDENT" | "TEACHER" | "ADMIN";
type AdminUser = {
  id: string;
  username: string;
  name: string;
  role: Role;
  createdAt: string;
};

function roleLabel(role: Role) {
  if (role === "ADMIN") return "Admin";
  if (role === "TEACHER") return "O‘qituvchi";
  return "O‘quvchi";
}

export default function AdminPage() {
  const { account } = useAccount();
  const isAdmin = account?.user.role === "ADMIN";
  const [tab, setTab] = useState<"users" | "puzzles">("users");

  // Users state
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | Role>("ALL");
  const [usersLoading, setUsersLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [usersError, setUsersError] = useState("");

  // Puzzles state
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const { items, error: puzzlesError, loading: puzzlesLoading } = useCatalog("puzzles", revision);

  const loadUsers = useCallback(async (signal?: AbortSignal) => {
    if (!account || account.user.role !== "ADMIN") return;
    setUsersLoading(true);
    setUsersError("");
    try {
      const response = await fetch(`${API_URL}/admin/users`, {
        headers: { Authorization: `Bearer ${account.accessToken}` },
        signal,
      });
      const data = (await response.json()) as AdminUser[] | { message?: string };
      if (!response.ok) {
        throw new Error(!Array.isArray(data) && data.message ? data.message : "Foydalanuvchilarni yuklab bo‘lmadi.");
      }
      setUsers(Array.isArray(data) ? data : []);
    } catch (failure) {
      if (!signal?.aborted) {
        setUsersError(failure instanceof Error ? failure.message : "Foydalanuvchilarni yuklab bo‘lmadi.");
      }
    } finally {
      if (!signal?.aborted) setUsersLoading(false);
    }
  }, [account]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    void loadUsers(controller.signal);
    return () => controller.abort();
  }, [isAdmin, loadUsers]);

  async function changeRole(user: AdminUser, nextRole: "STUDENT" | "TEACHER") {
    if (!account || !isAdmin || user.role === "ADMIN") return;
    setBusyId(user.id);
    setUsersError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/admin/users/${encodeURIComponent(user.id)}/role`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${account.accessToken}`,
        },
        body: JSON.stringify({ role: nextRole }),
        signal: AbortSignal.timeout(7000),
      });
      const data = (await response.json()) as Partial<AdminUser> & { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Rolni o‘zgartirib bo‘lmadi.");
      }
      setUsers((current) =>
        current.map((item) => (item.id === user.id ? { ...item, role: nextRole } : item)),
      );
      setNotice(`${user.username} roli "${roleLabel(nextRole)}" ga o‘zgartirildi.`);
    } catch (failure) {
      setUsersError(failure instanceof Error ? failure.message : "Rolni o‘zgartirib bo‘lmadi.");
    } finally {
      setBusyId(null);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin || !account || saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setSaving(true);
    setStatus("");
    try {
      const response = await fetch(`${API_URL}/puzzles`, {
        method: "POST",
        headers: { Authorization: `Bearer ${account.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: data.get("title"),
          fen: data.get("fen"),
          rating: Number(data.get("rating")),
          solution: String(data.get("solution")).split(",").map((move) => move.trim()).filter(Boolean),
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) throw new Error();
      form.reset();
      setRevision((value) => value + 1);
      setStatus("Masala nashr qilindi.");
    } catch {
      setStatus("Masala saqlanmadi. Pozitsiya, yurishlar va ruxsatni tekshiring.");
    } finally {
      setSaving(false);
    }
  }

  const stats = useMemo(() => ({
    total: users.length,
    students: users.filter((u) => u.role === "STUDENT").length,
    teachers: users.filter((u) => u.role === "TEACHER").length,
    admins: users.filter((u) => u.role === "ADMIN").length,
  }), [users]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== "ALL" && user.role !== roleFilter) return false;
      if (!q) return true;
      return user.username.toLowerCase().includes(q) || user.name.toLowerCase().includes(q);
    });
  }, [users, query, roleFilter]);

  if (!account) {
    return (
      <main className="route-page admin-page">
        <section className="card signin-callout">
          <span className="callout-icon"><ShieldCheck size={18} /></span>
          <div>
            <strong>Admin panelga kirish</strong>
            <small>Davom etish uchun administrator hisobingiz bilan kiring.</small>
          </div>
          <Button onClick={() => window.dispatchEvent(new Event("chessdosh:open-auth"))}>Kirish</Button>
        </section>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="route-page admin-page">
        <section className="card empty-state" style={{ padding: 40 }}>
          <ShieldAlert size={28} />
          <strong>Ruxsat berilmadi</strong>
          <small>Bu sahifa faqat administrator hisobi uchun mavjud.</small>
        </section>
      </main>
    );
  }

  return (
    <main className="route-page admin-page">
      <div className="page-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <p className="eyebrow"><ShieldCheck size={14} /> ADMIN PANEL</p>
          <h1>{tab === "users" ? "Foydalanuvchilarni boshqarish" : "Masalalarni boshqarish"}</h1>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <Button variant={tab === "users" ? "primary" : "secondary"} onClick={() => setTab("users")}>
            <Users size={15} /> Foydalanuvchilar
          </Button>
          <Button variant={tab === "puzzles" ? "primary" : "secondary"} onClick={() => setTab("puzzles")}>
            <Sparkles size={15} /> Masalalar
          </Button>
        </div>
      </div>

      {tab === "users" ? (
        <section className="card league-standings-card">
          <div className="league-stat-strip" style={{ marginBottom: 18 }}>
            <div><span>Jami</span><strong>{stats.total}</strong></div>
            <div><span>O‘quvchilar</span><strong>{stats.students}</strong></div>
            <div><span>O‘qituvchilar</span><strong className="text-success">{stats.teachers}</strong></div>
            <div><span>Adminlar</span><strong>{stats.admins}</strong></div>
          </div>

          <div className="section-heading" style={{ flexWrap: "wrap", gap: 12 }}>
            <div style={{ display: "flex", gap: 8, flex: 1, minWidth: 220, alignItems: "center" }}>
              <Search size={16} className="muted" />
              <input
                type="search"
                placeholder="Nickname bo‘yicha qidirish…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                style={{ flex: 1 }}
              />
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <select
                value={roleFilter}
                onChange={(event) => setRoleFilter(event.target.value as "ALL" | Role)}
                aria-label="Rol bo‘yicha filtr"
              >
                <option value="ALL">Barcha rollar</option>
                <option value="STUDENT">O‘quvchilar</option>
                <option value="TEACHER">O‘qituvchilar</option>
                <option value="ADMIN">Adminlar</option>
              </select>
              <Button variant="secondary" disabled={usersLoading} onClick={() => void loadUsers()}>
                <RefreshCw size={15} /> Yangilash
              </Button>
            </div>
          </div>

          {notice && (
            <p className="inline-notice" role="status">
              <Check size={15} />
              {notice}
              <button className="icon-button" aria-label="Yopish" onClick={() => setNotice("")}><X size={14} /></button>
            </p>
          )}
          {usersError && <p className="error" role="alert">{usersError}</p>}

          <div className="league-table-wrap">
            <table className="league-table">
              <thead>
                <tr>
                  <th>FOYDALANUVCHI</th>
                  <th>ROL</th>
                  <th>QO‘SHILGAN</th>
                  <th>AMAL</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => (
                  <tr key={user.id} className={user.id === account.user.id ? "current-player" : ""}>
                    <td>
                      <div className="table-player">
                        <span className="avatar tiny">{user.username.slice(0, 1).toUpperCase()}</span>
                        <strong>{user.username}</strong>
                        {user.id === account.user.id && <span className="you-tag" style={{ marginLeft: 6 }}>SIZ</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`movement-badge ${user.role === "ADMIN" || user.role === "TEACHER" ? "top" : "member"}`}>
                        {user.role === "ADMIN" ? <ShieldCheck size={13} /> : user.role === "TEACHER" ? <School size={13} /> : <Shield size={13} />}
                        {roleLabel(user.role)}
                      </span>
                    </td>
                    <td className="muted" style={{ fontSize: 13 }}>
                      {new Date(user.createdAt).toLocaleDateString("uz-UZ")}
                    </td>
                    <td>
                      {user.role === "ADMIN" ? (
                        <span className="muted" style={{ fontSize: 13 }}>Himoyalangan</span>
                      ) : user.role === "STUDENT" ? (
                        <Button disabled={busyId === user.id} onClick={() => void changeRole(user, "TEACHER")}>
                          <UserCheck size={15} /> {busyId === user.id ? "Saqlanmoqda…" : "O‘qituvchi qilish"}
                        </Button>
                      ) : (
                        <Button variant="secondary" disabled={busyId === user.id} onClick={() => void changeRole(user, "STUDENT")}>
                          {busyId === user.id ? "Saqlanmoqda…" : "O‘quvchiga tushirish"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {usersLoading && <p className="muted">Foydalanuvchilar yuklanmoqda…</p>}
          {!usersLoading && filtered.length === 0 && (
            <div className="empty-state">
              <Users size={20} />
              <strong>Foydalanuvchi topilmadi</strong>
              <small>Qidiruv so‘zini yoki filtrni o‘zgartirib ko‘ring.</small>
            </div>
          )}
        </section>
      ) : (
        <>
          <form className="card club-form" onSubmit={publish}>
            <label>Masala nomi<input name="title" required maxLength={80} /></label>
            <label>FEN<input name="fen" required maxLength={120} /></label>
            <label>To‘g‘ri birinchi yurishlar (vergul bilan)<input name="solution" placeholder="Qg7" required /></label>
            <label>Reyting<input name="rating" type="number" min="100" max="3000" defaultValue="800" required /></label>
            <button className="ui-button ui-button-primary" disabled={saving}>Nashr qilish</button>
            <p role="status">{status}</p>
          </form>
          {puzzlesLoading && <p>Yuklanmoqda…</p>}
          {puzzlesError && <p role="alert">Katalogni yuklab bo‘lmadi.</p>}
          <ul className="admin-item-list">
            {items.map((item) => (
              <li className="admin-item-row" key={item.id}>
                <strong>{item.title}</strong>
                <span>{item.rating}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight, BookOpen, Database, Eye, EyeOff, FilePlus2, Filter,
  Layers3, Puzzle, ShieldCheck, SlidersHorizontal, Sparkles,
} from "lucide-react";
import Link from "next/link";
import { academyLessons, learningLevels, puzzleLessons } from "../../src/data/catalog";

type Module = "academy" | "puzzles";

export default function AdminPage() {
  const [module, setModule] = useState<Module>("academy");
  const [published, setPublished] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const items = module === "academy" ? academyLessons : puzzleLessons;
  const visible = useMemo(() => items.filter((item) => item.title.toLocaleLowerCase("uz-UZ").includes(query.toLocaleLowerCase("uz-UZ"))), [items, query]);
  const publishedCount = items.filter((item) => published[item.id] ?? item.isPublished).length;

  function togglePublished(id: string) {
    setPublished((current) => ({ ...current, [id]: !(current[id] ?? items.find((item) => item.id === id)?.isPublished) }));
  }

  return (
    <div className="route-page admin-page">
      <div className="page-heading"><div><p className="eyebrow">MAZMUNNI BOSHQARISH</p><h1>O‘qituvchi va admin paneli</h1><p className="muted">Darslar, masalalar va nashr holatini bir joyda boshqaring.</p></div><span className="admin-access"><ShieldCheck size={16} /> Kelajakdagi boshqaruv tuzilmasi</span></div>
      <p className="form-note" role="note">Bu sahifa faqat prototip: nashr holati va o‘zgarishlar serverda saqlanmaydi. MVP da kontent boshqaruvi hali mavjud emas.</p>
      <section className="admin-stats-grid">
        <article className="card admin-stat"><span className="admin-stat-icon violet"><BookOpen size={19} /></span><div><p className="eyebrow">AKADEMIYA</p><strong>50</strong><small>5 bosqich · 10 dars</small></div><Link href="/academy" aria-label="Akademiyani ochish"><ArrowRight size={16} /></Link></article>
        <article className="card admin-stat"><span className="admin-stat-icon amber"><Puzzle size={19} /></span><div><p className="eyebrow">MASALALAR</p><strong>50</strong><small>5 bosqich · 10 masala</small></div><Link href="/puzzles" aria-label="Masalalarni ochish"><ArrowRight size={16} /></Link></article>
        <article className="card admin-stat"><span className="admin-stat-icon green"><Layers3 size={19} /></span><div><p className="eyebrow">LIGALAR</p><strong>—</strong><small>Serverdan olinmaydi</small></div><Link href="/leagues" aria-label="Ligalarni ochish"><ArrowRight size={16} /></Link></article>
      </section>

      <section className="admin-workspace card">
        <div className="section-heading"><div><p className="eyebrow">KONTENT KATALOGI</p><h2>O‘quv materiallari</h2></div><span className="schema-ready"><Database size={15} /> Normalizatsiyalangan sxema</span></div>
        <div className="admin-toolbar">
          <div className="segmented-tabs admin-module-tabs" role="tablist">
            <button className={module === "academy" ? "active" : ""} onClick={() => setModule("academy")} role="tab" aria-selected={module === "academy"}><BookOpen size={15} /> Akademiya <span>50</span></button>
            <button className={module === "puzzles" ? "active" : ""} onClick={() => setModule("puzzles")} role="tab" aria-selected={module === "puzzles"}><Puzzle size={15} /> Masalalar <span>50</span></button>
          </div>
          <label className="admin-search"><Filter size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Sarlavha bo‘yicha filtrlash" /></label>
          <button className="ui-button ui-button-secondary" onClick={() => setNotice("Hozircha nashr holati mahalliy demo sifatida boshqariladi. CRUD endpointlari ulanayotganda yangi kontent yaratish shu panelga qo‘shiladi.")}><FilePlus2 size={15} /> Yangi kontent</button>
        </div>
        {notice && <p className="inline-notice" role="status"><ShieldCheck size={15} />{notice}<button className="text-button" onClick={() => setNotice("")}>Yopish</button></p>}
        <div className="admin-catalog-summary"><span><Sparkles size={15} /> {publishedCount} / {items.length} nashr qilingan</span><span><SlidersHorizontal size={15} /> 5 bosqich · 10 ta elementdan</span></div>
        <div className="admin-item-list">
          {visible.slice(0, 12).map((item) => {
            const isPublished = published[item.id] ?? item.isPublished;
            const level = learningLevels.find((value) => value.id === item.levelId);
            return (
              <article className="admin-item-row" key={item.id}>
                <span className="admin-item-order">{String(item.order).padStart(2, "0")}</span>
                <div className="admin-item-copy"><strong>{item.title}</strong><small>{level?.title} · {item.id}</small></div>
                <code>{item.fen.split(" ")[0].slice(0, 18)}…</code>
                <span className={`publish-badge${isPublished ? " published" : ""}`}>{isPublished ? "Nashr qilingan" : "Qoralama"}</span>
                <button className="icon-button" aria-label={isPublished ? "Nashrdan olish" : "Nashr qilish"} onClick={() => togglePublished(item.id)}>{isPublished ? <Eye size={16} /> : <EyeOff size={16} />}</button>
              </article>
            );
          })}
          {!visible.length && <div className="empty-state"><Filter size={20} /><strong>Kontent topilmadi</strong><small>Boshqa sarlavha bilan qidiring.</small></div>}
        </div>
        {visible.length > 12 && <p className="admin-list-footer">Yana {visible.length - 12} ta element mavjud. Katalog server API bilan ulanganda sahifalab yuklanadi.</p>}
      </section>

      <section className="schema-card">
        <div className="schema-card-head"><Database size={18} /><div><p className="eyebrow">BACKEND UCHUN TAYYOR</p><h2>Kontent ma’lumot modeli</h2></div></div>
        <div className="schema-fields">
          {["id: string", "levelId: string", "order: number", "title: string", "description: string", "fen: string", "pgnMoves: string[]", "isPublished: boolean"].map((field) => <code key={field}>{field}</code>)}
        </div>
        <p>Bu model Academy va Masalalar uchun bir xil. Kelajakda admin CRUD endpointlari shu sxemadan foydalanishi mumkin.</p>
      </section>
    </div>
  );
}

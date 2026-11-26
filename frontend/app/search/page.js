'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../components/LanguageProvider';
import { peek, remember, usePersistedState, useScrollRestore } from '../page-memory';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export default function Search() { const { locale, t } = useLanguage(); const [q, setQ] = usePersistedState('search:q', ''); const [items, setItems] = usePersistedState('search:items', []); const [loading, setLoading] = useState(false);
  useScrollRestore('search', !loading);
  useEffect(() => { if (peek('search:loadedQ', null) === q) return; const timer = setTimeout(() => { setLoading(true); fetch(`${API}/api/contents?search=${encodeURIComponent(q)}`).then((r) => r.json()).then((r) => { setItems(r.data || []); remember('search:loadedQ', q); }).finally(() => setLoading(false)); }, 250); return () => clearTimeout(timer); }, [q]);
  return <main><div className="search-page"><p className="eyebrow">DISCOVER</p><h1>{t("무엇을 볼까요?")}</h1><input className="search-input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("제목, 감독, 출연진으로 검색")} />{loading ? <div className="empty">{t("검색 중...")}</div> : <div className="search-grid">{items.map((item) => <Link className="card" href={`/contents/${item.id}`} key={item.id}><img src={item.poster_url} alt="" /><div className="card-info"><strong>{item.title}</strong><span>★ {Number(item.rating).toFixed(1)}</span></div></Link>)}</div>}</div></main>; }


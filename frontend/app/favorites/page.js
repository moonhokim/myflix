'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../components/LanguageProvider';
import { useToken } from '../components/Login';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export default function Favorites() { const { locale, t } = useLanguage();
  const [token, setToken] = useToken(); const [items, setItems] = useState([]); const [loading, setLoading] = useState(false); const [error, setError] = useState('');
  useEffect(() => {
    if (!token) return;
    let active = true; setLoading(true); setError('');
    fetch(`${API}/api/me/likes`, { headers: { Authorization: `Bearer ${token}` } }).then(async (r) => { if (r.status === 401) { sessionStorage.removeItem('myflix_token'); window.dispatchEvent(new Event('myflix-auth')); if (active) setToken(''); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); } if (!r.ok) throw new Error('좋아요 목록을 불러오지 못했습니다.'); return r.json(); }).then((r) => { if (active) setItems(r.data); }).catch((e) => { if (active) setError(e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);
  return <main><div className="search-page"><p className="eyebrow">MY FAVORITES</p><h1>{t("즐겨찾기")}</h1>{!token && <p className="muted">{t("오른쪽 위의 로그인 버튼으로 로그인해 주세요.")}</p>}{error && <p role="status">{error}</p>}{token && (loading ? <p>{t("불러오는 중...")}</p> : items.length ? <div className="search-grid">{items.map((item) => <Link key={item.id} className="card" href={`/contents/${item.id}`}>{item.poster_url ? <img src={item.poster_url} alt="" /> : <div className="card-placeholder">{t("포스터 없음")}</div>}<div className="card-info"><strong>{item.title}</strong><span>★ {Number(item.rating).toFixed(1)} · {item.type === 'tv' ? '시리즈' : '영화'}</span></div></Link>)}</div> : <p className="muted">{t("아직 즐겨찾기에 추가한 작품이 없습니다.")}</p>)}</div></main>;
}

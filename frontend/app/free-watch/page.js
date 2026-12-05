'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../components/LanguageProvider';
import { peek, usePersistedState, useScrollRestore } from '../page-memory';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// Highest rating first; a newer release breaks ties.
const byRating = (a, b) => Number(b.rating || 0) - Number(a.rating || 0) || (b.release_date || '').localeCompare(a.release_date || '');

function Ranking({ title, type, locale }) {
  const { t } = useLanguage();
  const k = `free-watch:${type}:${locale}`;
  const [items, setItems] = usePersistedState(`${k}:items`, []);
  const [page, setPage] = usePersistedState(`${k}:page`, 1);
  const [nextPage, setNextPage] = usePersistedState(`${k}:next`, 1);
  const [loading, setLoading] = useState(() => !peek(`${k}:items`, []).length);
  useScrollRestore(`free-watch:${type}`, !loading);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    fetch(`${API}/api/free-watch?type=${type}&page=${page}&language=${locale}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Free watch lookup failed');
        return response.json();
      })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        // Sort only the newly loaded page and append it, so 더보기 adds items below the existing list instead of reshuffling it.
        const fresh = [...data.items].sort(byRating);
        setItems((previous) => [...new Map([...previous, ...fresh].map((item) => [item.id, item])).values()]);
        setNextPage(data.nextPage);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError(true);
        setLoading(false);
      });
    return () => controller.abort();
  }, [type, page, loading, locale]);

  function loadMore() {
    setError(false);
    setPage(nextPage);
    setLoading(true);
  }

  return <section className="row-section">
    <h2>{title}</h2>
    {items.length ? <ol className="search-grid">{items.map((item) => (
      <li key={item.id}><Link className="card" href={`/contents/${item.id}`}>
        {item.poster_url ? <img src={item.poster_url} alt="" loading="lazy" />
          : <div className="card-placeholder">{t("포스터 없음")}</div>}
        <div className="card-info"><strong>{item.title}</strong><span>★ {Number(item.rating || 0).toFixed(1)}</span></div>
      </Link></li>
    ))}</ol> : !loading && !error && <p className="muted">{t("현재 확인된 작품이 없습니다.")}</p>}
    {error && <p role="alert" className="notice">{t("무료 시청 추천을 불러오지 못했습니다.")}</p>}
    {loading && <p role="status" className="muted">불러오는 중입니다.</p>}
    {nextPage && !loading && <button className="button secondary" onClick={loadMore}>
      {error ? t('다시 시도') : `${title} · ${t('더보기')}`}
    </button>}
  </section>;
}

export default function FreeWatch() {
  const { locale, t } = useLanguage();
  return <main className="search-page">
    <h1>{t('무료시청 별점순 추천')}</h1>
    <p className="muted">{t("한국의 무료·광고 포함 무료 인기 작품을 TMDB 별점순으로 추천합니다. 시청 정보 제공: JustWatch · TMDB")}</p>
    <Ranking key={`movie-${locale}`} locale={locale} title={t("영화")} type="movie" />
    <Ranking key={`tv-${locale}`} locale={locale} title={t("시리즈")} type="tv" />
  </main>;
}

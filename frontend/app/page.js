'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from './components/LanguageProvider';
import { peek, remember, usePersistedState, useScrollRestore } from './page-memory';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
function Card({ item, t }) {
  const [imageFailed, setImageFailed] = useState(false);
  return <Link className="card" href={`/contents/${item.id}`}>{item.poster_url && !imageFailed ? <img src={item.poster_url} alt="" loading="lazy" onError={() => setImageFailed(true)} /> : <div className="card-placeholder">{t("포스터 없음")}</div>}<div className="card-info"><strong>{item.title}</strong><span>★ {Number(item.rating).toFixed(1)} · {item.type === 'tv' ? t('시리즈') : t('영화')}</span><span>{item.type === 'tv' ? t('첫 방송') : t('개봉')} · {item.release_date || t('날짜 미상')}</span></div></Link>;
}

export default function Home() {
  const { language, locale, t } = useLanguage();
  const k = (name) => `home:${locale}:${name}`;
  const [recent, setRecent] = usePersistedState(k('recent'), []); const [recentError, setRecentError] = useState(''); const [latest, setLatest] = usePersistedState(k('latest'), null); const [latestError, setLatestError] = useState(''); const [genres, setGenres] = usePersistedState(k('genres'), []); const [genreError, setGenreError] = useState(''); const [popular, setPopular] = usePersistedState(k('popular'), null); const [query, setQuery] = usePersistedState('home:query', ''); const [loading, setLoading] = useState(() => !peek(k('popular'), null)); const [error, setError] = useState('');
  useScrollRestore('home', !loading);
  useEffect(() => {
    let active = true;
    // Coming back to the page (e.g. browser back): reuse the data we already have if it is recent.
    const fresh = Boolean(peek(k('popular'), null)) && Date.now() - peek(k('ts'), 0) < 15 * 60 * 1000;
    const refresh = () => fetch(`${API}/api/popular?language=${locale}`).then((response) => response.ok ? response.json() : Promise.reject(new Error('인기 작품을 불러오지 못했습니다.'))).then((result) => { if (active) { setPopular(result.data); remember(k('ts'), Date.now()); setError(''); } }).catch(() => { if (active) setError('인기 작품을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'); }).finally(() => { if (active) setLoading(false); });
    if (!fresh) refresh();
    const refreshGenres = () => fetch(`${API}/api/genres/popular?language=${locale}`).then((response) => response.ok ? response.json() : Promise.reject()).then((result) => { if (active) { setGenres(result.data); setGenreError(result.incomplete ? '일부 장르를 불러오지 못했습니다.' : ''); } }).catch(() => { if (active) setGenreError('장르별 작품을 불러오지 못했습니다.'); });
    const refreshLatest = () => fetch(`${API}/api/latest?language=${locale}`).then((response) => response.ok ? response.json() : Promise.reject()).then((result) => { if (active) { setLatest(result.data); setLatestError(''); } }).catch(() => { if (active) setLatestError('최신 작품을 불러오지 못했습니다.'); });
    const refreshRecent = () => fetch(`${API}/api/contents/recent?language=${locale}`).then((response) => response.ok ? response.json() : Promise.reject()).then((result) => { if (active) { setRecent(result.data); setRecentError(''); } }).catch(() => { if (active) setRecentError('최근 등록 작품을 불러오지 못했습니다.'); });
    if (!fresh) { refreshGenres(); refreshLatest(); refreshRecent(); }
    const timer = setInterval(() => { refresh(); refreshGenres(); refreshLatest(); refreshRecent(); }, 15 * 60 * 1000);
    return () => { active = false; clearInterval(timer); };
  }, [locale]);
  const hasRating = (item) => Number.isFinite(Number(item.rating)) && Number(item.rating) > 0;
  const matches = (item) => hasRating(item) && (!query || `${item.title} ${item.original_title || ''}`.toLowerCase().includes(query.toLowerCase()));
  const genreSections = genres.map(({ id, genre, items }) => ({ id, genre, items })).filter(({ items }) => items.length);
  const ratedPopularMovies = (popular?.movies || []).filter(hasRating);
  const hero = ratedPopularMovies.find((item) => item.backdrop_url) || ratedPopularMovies[0];
  return <main lang={language}>
    <div className="recent-wrap">{recentError && <p className="notice">{t(recentError)}</p>}<Section locale={locale} t={t} title={t("최근 등록작품")} items={recent} matches={matches} key={`${locale}-recent`} section="recent" /></div>
    {hero && <section className="hero" style={{ backgroundImage: `linear-gradient(90deg, #08090d 15%, transparent 70%), linear-gradient(0deg, #08090d, transparent 50%), url(${hero.backdrop_url || hero.poster_url || ""})` }}><div className="hero-copy"><p className="eyebrow">{t("오늘의 추천")}</p><h1>{hero.title}</h1><p className="hero-release">{t("개봉일")} · {hero.release_date || t('날짜 미상')}</p><p>{hero.overview}</p><Link className="button" href={`/contents/${hero.id}`}>{t("상세 보기")}</Link></div></section>}
    <div className="content-wrap"><div className="home-search"><label htmlFor="home-search">{t("작품 찾기")}</label><input id="home-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("제목 검색")} /></div>{error && <div className="notice">{t(error)}</div>}{loading ? <div className="empty">{t("콘텐츠를 불러오는 중입니다...")}</div> : !popular ? null  : <><p className="muted">{t("TMDB 인기 작품은 별점순, 최신 작품은 최신순 · 15분마다 갱신 ·")} <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">{t("TMDB 제공")}</a></p><Section locale={locale} t={t} title={t("인기 영화")} key={`${locale}-popular-movie`} section="popular-movie" items={popular?.movies || []} matches={matches} /><Section locale={locale} t={t} title={t("인기 드라마")} key={`${locale}-popular-tv`} section="popular-tv" items={popular?.tv || []} matches={matches} />{latestError && <p className="notice">{t(latestError)}</p>}<Section locale={locale} t={t} title={t("최신 영화")} key={`${locale}-latest-movie`} section="latest-movie" items={latest?.movies || []} matches={matches} /><Section locale={locale} t={t} title={t("최신 드라마")} key={`${locale}-latest-tv`} section="latest-tv" items={latest?.tv || []} matches={matches} />{genreError && <p className="notice">{t(genreError)}</p>}{genreSections.length > 0 && <div className="genre-heading"><p className="eyebrow">BY GENRE</p><h2>{t("장르별 추천")}</h2><p className="muted">{t("장르별 TMDB 인기 영화 20편을 별점순으로 모아봤어요.")}</p></div>}{genreSections.map(({ id, genre, items }) => <Section locale={locale} t={t} key={`${locale}-${id}`} title={genre} items={items} matches={matches} section="genre" genre={id} />)}</>}</div></main>;
}
function Section({ title, items, t, matches, section, genre, locale }) {
  const base = `home:${locale}:${section}:${genre || ''}`;
  const [extra, setExtra] = usePersistedState(`${base}:extra`, []);
  const [page, setPage] = usePersistedState(`${base}:page`, 2);
  const [loading, setLoading] = useState(false);
  const [finished, setFinished] = usePersistedState(`${base}:finished`, false);
  const [failed, setFailed] = useState(false);
  // Latest rows: newest release first. Every other row: highest rating first (newer release breaks ties).
  const byDate = (a, b) => (b.release_date || '').localeCompare(a.release_date || '');
  const order = section.startsWith('latest-') ? byDate : (a, b) => Number(b.rating) - Number(a.rating) || byDate(a, b);
  // Sort the first batch here and each 더보기 batch when it arrives, so new items are appended below instead of reshuffling the row.
  const visible = [...new Map([...[...items].sort(order), ...extra].map((item) => [item.id, item])).values()].filter(matches);

  async function loadMore() {
    setLoading(true);
    setFailed(false);
    const params = new URLSearchParams({ section, page: String(page), language: locale });
    if (genre) params.set('genre', String(genre));
    const path = section === 'recent' ? `/api/contents/recent?page=${page}&language=${locale}` : `/api/home/more?${params}`;
    try {
      const response = await fetch(`${API}${path}`);
      if (!response.ok) throw new Error('Could not load more');
      const { data } = await response.json();
      setExtra((previous) => [...previous, ...[...data].sort(order)]);
      setFinished(data.length < 20 || page >= 500);
      setPage(page + 1);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  if (!items.length) return null;
  return <section className="row-section">
    <div className="section-title">
      <h2>{title}</h2><span>{visible.length}</span>
      {!finished && <button className="button secondary home-more" type="button" disabled={loading}
        aria-label={`${title} · ${t('더보기')}`} onClick={loadMore}>
        {t(loading ? '불러오는 중…' : failed ? '다시 시도' : '더보기')}
      </button>}
    </div>
    {failed && <p role="alert" className="muted">{t('추가 작품을 불러오지 못했습니다.')}</p>}
    {visible.length ? <div className="card-row">{visible.map((item) => <Card t={t} key={item.id} item={item} />)}</div>
      : <p className="muted">{t('검색 결과가 없습니다.')}</p>}
  </section>;
}

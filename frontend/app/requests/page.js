'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../components/LanguageProvider';
import { usePersistedState, useScrollRestore } from '../page-memory';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function Requests() { const { locale, t } = useLanguage();
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [title, setTitle] = usePersistedState('requests:title', '');
  const [type, setType] = usePersistedState('requests:type', 'movie');
  const [resultLanguage, setLanguage] = useState(null);
  const language = resultLanguage || locale;
  const [results, setResults] = usePersistedState('requests:results', []);
  const [searched, setSearched] = usePersistedState('requests:searched', false);
  const localeSeen = useRef(locale);
  // Language changes clear old results; remounting (browser back) keeps them.
  useEffect(() => { if (localeSeen.current === locale) return; localeSeen.current = locale; setLanguage(null); clearResults(); }, [locale]);
  useScrollRestore('requests', true);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(null);
  const [message, setMessage] = useState('');
  const searchVersion = useRef(0);

  function clearResults() {
    searchVersion.current += 1;
    setResults([]); setSearched(false); setMessage(''); setLoading(false);
  }
  async function search(event) {
    event.preventDefault();
    const query = title.trim();
    if (!query) return;
    const version = ++searchVersion.current;
    setLoading(true); setMessage(''); setResults([]); setSearched(false);
    try {
      const params = new URLSearchParams({ query, type, language });
      const response = await fetch(`${API}/api/tmdb/search?${params}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '검색할 수 없습니다.');
      if (version === searchVersion.current) { setResults(result.data); setSearched(true); }
    } catch (error) {
      if (version === searchVersion.current) setMessage(error.message || '검색 중 오류가 발생했습니다.');
    } finally {
      if (version === searchVersion.current) setLoading(false);
    }
  }
  async function login(event) {
    event.preventDefault(); setLoggingIn(true); setMessage('');
    try {
      const response = await fetch(`${API}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '로그인할 수 없습니다.');
      sessionStorage.setItem('myflix_token', result.access_token); setToken(result.access_token); setPassword(''); setMessage('관리자로 로그인했습니다.');
    } catch (error) { setMessage(error.message || '로그인 중 오류가 발생했습니다.'); }
    finally { setLoggingIn(false); }
  }
  async function request(item) {
    setSubmitting(item.tmdb_id); setMessage('');
    try {
      const response = await fetch(`${API}/api/admin/contents`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ tmdb_id: item.tmdb_id, type: item.type })
      });
      const result = await response.json();
      if (response.status === 401) setToken('');
      if (!response.ok) throw new Error(result.error || '등록할 수 없습니다.');
      const failed = Object.entries(result.integrations || {}).filter(([, status]) => status !== 'success').map(([name]) => name === 'notion' ? '노션' : '메일');
      setMessage(`“${item.title}” 작품이 등록되었습니다.${failed.length ? ` ${failed.join(', ')} 연동은 확인이 필요합니다.` : ''}`);
      setResults([]); setSearched(false);
    } catch (error) { setMessage(error.message || '등록 중 오류가 발생했습니다.'); }
    finally { setSubmitting(null); }
  }
  return <main>
    <div className="search-page"><h1>작품 검색</h1>
      <p className="muted">{t("한국어 제목, 원제 또는 다른 언어로 번역된 제목을 입력하세요. 검색 데이터는 TMDB에서 제공됩니다.")}</p>
      <form onSubmit={search} className="request-form">
        <input className="search-input" required maxLength={100} value={title} onChange={(event) => { setTitle(event.target.value); clearResults(); }} placeholder="작품 제목 (예: 기생충, Parasite, 千と千尋の神隠し)" aria-label={t("작품 제목")} />
        <select aria-label={t("결과 표시 언어")} value={language} onChange={(event) => { setLanguage(event.target.value); clearResults(); }}>
          <option value="ko-KR">결과: 한국어</option>
          <option value="en-US">English</option>
          <option value="ja-JP">日本語</option>
          <option value="zh-CN">简体中文</option>
          <option value="zh-TW">繁體中文</option>
          <option value="es-ES">Español</option>
          <option value="fr-FR">Français</option>
          <option value="de-DE">Deutsch</option>
          <option value="hi-IN">हिन्दी</option>
          <option value="ar-SA">العربية</option>
        </select>
        <select value={type} onChange={(event) => { setType(event.target.value); clearResults(); }} aria-label={t("작품 종류")}><option value="movie">영화</option><option value="tv">{t("드라마")}</option></select>
        <button className="button" type="submit" disabled={loading}>{loading ? '검색 중...' : '검색'}</button>
      </form>
      <p className="muted" role="status" aria-live="polite">{message || (searched && !results.length ? '검색 결과가 없습니다. 다른 제목으로 검색해 주세요.' : '')}</p>
      {results.length > 0 && <div className="request-results"><h2>{t("검색 결과")}</h2><ul>{results.map((item) => <li className="request-result" key={`${item.type}-${item.tmdb_id}`}>
        {item.poster_url ? <img src={item.poster_url} alt="" /> : <div className="request-poster-placeholder" aria-hidden="true">{t("포스터 없음")}</div>}
        <div className="request-result-info"><strong>{item.title}</strong><span>{item.original_title && item.original_title !== item.title ? `${item.original_title} · ` : ''}{item.release_date?.slice(0, 4) || '연도 미상'}</span></div>
        <Link className="button secondary" href={`/contents/tmdb-${item.type}-${item.tmdb_id}`}>{t("상세 보기")}</Link>
        {token && <button className="button" type="button" disabled={!token || submitting !== null} onClick={() => request(item)}>{submitting === item.tmdb_id ? '등록 중...' : '등록하기'}</button>}
      </li>)}</ul></div>}
      {!token && <details><summary>{t("관리자 작품 등록")}</summary>
<form onSubmit={login} className="admin-login"><p>작품을 등록하려면 관리자 계정으로 로그인해 주세요.</p><input type="email" required autoComplete="username" placeholder="관리자 이메일" aria-label="관리자 이메일" value={email} onChange={(event) => setEmail(event.target.value)} /><input type="password" required autoComplete="current-password" placeholder="비밀번호" aria-label="비밀번호" value={password} onChange={(event) => setPassword(event.target.value)} /><button className="button" disabled={loggingIn}>{loggingIn ? '로그인 중...' : '관리자 로그인'}</button></form>
      </details>}
    </div></main>;
}

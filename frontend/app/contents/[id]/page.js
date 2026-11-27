'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../../components/LanguageProvider';
import WatchOptions from '../../components/WatchOptions';
import { useToken } from '../../components/Login';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export default function Detail({ params }) { const [item, setItem] = useState(null); const [error, setError] = useState(''); const [liked, setLiked] = useState(false); const [comment, setComment] = useState(''); const [message, setMessage] = useState(''); const [token, setToken] = useToken(); const [comments, setComments] = useState([]); const [busy, setBusy] = useState(false);
  const { locale, t } = useLanguage();
  useEffect(() => {
    const match = /^tmdb-(movie|tv)-(\d+)$/.exec(params.id);
    const path = match ? `/api/tmdb/${match[1]}/${match[2]}?language=${locale}` : `/api/contents/${encodeURIComponent(params.id)}`;
    let active = true;
    fetch(`${API}${path}`).then((r) => r.ok ? r.json() : Promise.reject(new Error('콘텐츠를 찾을 수 없습니다.'))).then(async (r) => {
      let content = r.data;
      if (!match && content.tmdb_id) {
        try { const response = await fetch(`${API}/api/tmdb/${content.type}/${content.tmdb_id}?language=${locale}`); if (response.ok) { const extra = await response.json(); content = { ...content, providers: extra.data.providers, trailer: extra.data.trailer, rating: extra.data.rating, title: extra.data.title, overview: extra.data.overview, genres: extra.data.genres }; } } catch {}
      }
      if (active) setItem(content);
    }).catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [params.id, locale]);
  useEffect(() => {
    let active = true;
    fetch(`${API}/api/contents/${encodeURIComponent(params.id)}/comments`).then((r) => { if (!r.ok) throw new Error('댓글을 불러오지 못했습니다.'); return r.json(); }).then((r) => { if (active) setComments(r.data); }).catch(() => { if (active) setMessage('댓글을 불러오지 못했습니다.'); });
    return () => { active = false; };
  }, [params.id]);
  useEffect(() => {
    if (!token) { setLiked(false); return; }
    let active = true;
    fetch(`${API}/api/contents/${encodeURIComponent(params.id)}/likes`, { headers: { Authorization: `Bearer ${token}` } }).then(async (r) => { if (r.status === 401) { sessionStorage.removeItem('myflix_token'); window.dispatchEvent(new Event('myflix-auth')); if (active) setToken(''); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); } if (!r.ok) throw new Error('좋아요 상태를 불러오지 못했습니다.'); return r.json(); }).then((r) => { if (active) setLiked(r.liked); }).catch((e) => { if (active) setMessage(e.message); });
    return () => { active = false; };
  }, [params.id, token]);
  if (error) return <div className="center"><p>{error}</p><Link href="/">홈으로</Link></div>; if (!item) return <div className="center">{t("불러오는 중...")}</div>;
  async function toggleLike() {
    if (!token || busy) return; setBusy(true); setMessage('');
    try { const response = await fetch(`${API}/api/contents/${encodeURIComponent(params.id)}/likes`, { method: liked ? 'DELETE' : 'POST', headers: { Authorization: `Bearer ${token}` } }); if (response.status === 401) { sessionStorage.removeItem('myflix_token'); window.dispatchEvent(new Event('myflix-auth')); setToken(''); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); } if (!response.ok) throw new Error('좋아요를 처리할 수 없습니다.'); const result = await response.json(); setLiked(result.liked); } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }
  async function addComment(event) {
    event.preventDefault(); if (!token || !comment.trim() || busy) return; setBusy(true); setMessage('');
    try { const response = await fetch(`${API}/api/contents/${encodeURIComponent(params.id)}/comments`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ text: comment }) }); if (response.status === 401) { sessionStorage.removeItem('myflix_token'); window.dispatchEvent(new Event('myflix-auth')); setToken(''); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); } if (!response.ok) throw new Error('댓글을 등록할 수 없습니다.'); const result = await response.json(); setComments((prev) => [result.data, ...prev]); setComment(''); setMessage('댓글이 등록되었습니다.'); } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }
  return <main><div className="detail-backdrop" style={{ backgroundImage: `linear-gradient(0deg, #08090d 5%, transparent), url(${item.backdrop_url})` }} /><article className="detail">{item.poster_url && <img className="detail-poster" src={item.poster_url} alt="" />}<div className="detail-copy"><p className="eyebrow">{item.type === 'tv' ? 'SERIES' : 'MOVIE'}</p><h1>{item.title}</h1><div className="rating">TMDB 회원 점수 · {item.rating > 0 ? `★ ${Number(item.rating).toFixed(1)} / 10` : t("평가 정보 없음")}</div><p className="muted">{item.type === 'tv' ? t('첫 방송일') : t('개봉일')} · {item.release_date || t('날짜 미상')}</p><div className="tags">{item.genres?.map((genre) => <span key={genre}>{genre}</span>)}</div><p className="overview">{item.overview}</p><p className="muted">{t('감독')} · {item.director || t('정보 없음')}<br />{t('출연')} · {item.cast?.join(', ') || t('정보 없음')}</p><WatchOptions key={params.id} providers={item.providers} trailer={item.trailer} /><div className="actions"><button className="button" onClick={toggleLike} disabled={!token || busy}>{liked ? t("♥ 좋아요 취소") : t("♡ 좋아요")}</button> <Link className="button secondary" href="/favorites">{t('즐겨찾기')}</Link></div>{!token && <p className="muted">{t("오른쪽 위의 로그인 버튼으로 로그인해 주세요.")}</p>}<form className="comment-form" onSubmit={addComment}><input value={comment} maxLength={500} onChange={(event) => setComment(event.target.value)} placeholder={t("이 작품에 대한 생각을 남겨보세요")} aria-label={t("댓글")} disabled={!token || busy} /><button className="button" type="submit" disabled={!token || busy}>{t("댓글 등록")}</button></form><h2>{t("댓글")}</h2>{comments.length ? <ul className="comment-list">{comments.map((entry) => <li key={entry.id}>{entry.body}<time>{new Date(entry.created_at).toLocaleDateString('ko-KR')}</time></li>)}</ul> : <p className="muted">{t("아직 댓글이 없습니다.")}</p>}{message && <p className="muted">{message}</p>}</div></article></main>; }

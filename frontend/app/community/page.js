'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../components/LanguageProvider';
import { useToken } from '../components/Login';
import { peek, remember, usePersistedState, useScrollRestore } from '../page-memory';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const KINDS = { notice: '공지', free: '자유글', request: '요청글', review: '감상평', link: '시청 링크' };
const emptyForm = { kind: 'free', work_title: '', title: '', body: '', url: '' };
const isLong = (text) => text.length > 40 || text.includes('\n');

export default function Community() {
  const { t } = useLanguage();
  const [token, setToken] = useToken();
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = usePersistedState('community:tab', 'all');
  const [items, setItems] = usePersistedState('community:items', []);
  const [page, setPage] = usePersistedState('community:page', 1);
  const [hasMore, setHasMore] = usePersistedState('community:hasMore', false);
  const [loading, setLoading] = useState(false);
  useScrollRestore('community', !loading);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [editingComment, setEditingComment] = useState(null);
  useEffect(() => {
    if (!token) { setIsAdmin(false); return; }
    fetch(`${API}/api/me`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.ok ? r.json() : null).then((r) => setIsAdmin(Boolean(r?.is_admin))).catch(() => setIsAdmin(false));
  }, [token]);
  useEffect(() => {
    if (!viewing) return;
    const onKey = (event) => { if (event.key === 'Escape') setViewing(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewing]);

  const headers = useCallback((json) => ({ ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }), [token]);
  const postsUrl = (pageNumber) => `${API}/api/community/posts?page=${pageNumber}${tab === 'all' || tab === 'comments' ? '' : `&kind=${tab}`}`;
  const commentsUrl = (pageNumber) => `${API}/api/community/comments?page=${pageNumber}`;
  async function fetchJson(url) {
    const r = await fetch(url, { headers: headers(false) });
    if (!r.ok) throw new Error('목록을 불러오지 못했습니다.');
    return (await r.json()).data;
  }
  const asPost = (row) => ({ ...row, type: 'post' });
  const asComment = (row) => ({ ...row, type: 'comment' });
  // One page of results. The "all" tab merges posts and comments by date; notices stay pinned on top.
  async function fetchPage(pageNumber) {
    if (tab === 'comments') { const data = await fetchJson(commentsUrl(pageNumber)); return { items: data.map(asComment), more: data.length >= 20 }; }
    if (tab !== 'all') { const data = await fetchJson(postsUrl(pageNumber)); return { items: data.map(asPost), more: data.length >= 20 }; }
    const [posts, comments] = await Promise.all([fetchJson(postsUrl(pageNumber)), fetchJson(commentsUrl(pageNumber))]);
    const pinned = posts.filter((row) => row.kind === 'notice').map(asPost);
    const regular = posts.filter((row) => row.kind !== 'notice');
    const rest = [...regular.map(asPost), ...comments.map(asComment)].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return { items: [...pinned, ...rest], more: regular.length >= 20 || comments.length >= 20 };
  }

  useEffect(() => {
    let active = true;
    // Coming back (browser back) with the same tab and a recent list: keep what was on screen.
    const loadedToken = peek('community:loadedToken', '');
    const restored = peek('community:loadedTab', null) === tab && Date.now() - peek('community:loadedAt', 0) < 5 * 60 * 1000 && (token === loadedToken || (!token && Boolean(loadedToken)));
    if (restored) return undefined;
    setLoading(true); setMessage(''); setItems([]); setPage(1);
    fetchPage(1).then((r) => { if (active) { setItems(r.items); setHasMore(r.more); remember('community:loadedTab', tab); remember('community:loadedAt', Date.now()); remember('community:loadedToken', token); } })
      .catch((e) => { if (active) setMessage(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab, token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadMore() {
    const next = page + 1; setLoading(true);
    try {
      const r = await fetchPage(next);
      setItems((prev) => [...prev, ...r.items]); setPage(next); setHasMore(r.more);
    } catch (e) { setMessage(e.message); } finally { setLoading(false); }
  }
  function expire() { sessionStorage.removeItem('myflix_token'); window.dispatchEvent(new Event('myflix-auth')); setToken(''); throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.'); }

  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const url = editingId ? `${API}/api/community/posts/${editingId}` : `${API}/api/community/posts`;
      const r = await fetch(url, { method: editingId ? 'PUT' : 'POST', headers: headers(true), body: JSON.stringify(form) });
      if (r.status === 401) expire();
      if (!r.ok) throw new Error(r.status === 400 ? '입력값을 확인해주세요. 시청 링크는 http/https 주소여야 합니다.' : (await r.json().catch(() => ({}))).error || '저장할 수 없습니다.');
      const { data } = await r.json();
      const post = asPost(data);
      if (editingId) setItems((prev) => prev.map((item) => item.type === 'post' && item.id === editingId ? post : item));
      else if (tab === 'all' || tab === data.kind) setItems((prev) => {
        if (data.kind === 'notice') return [post, ...prev];
        const firstRegular = prev.findIndex((entry) => entry.kind !== 'notice');
        const at = firstRegular < 0 ? prev.length : firstRegular;
        return [...prev.slice(0, at), post, ...prev.slice(at)];
      });
      else setTab(data.kind);
      setForm(emptyForm); setEditingId(null);
    } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }
  function startEdit(post) { setEditingId(post.id); setForm({ kind: post.kind, work_title: post.work_title, title: post.title, body: post.body, url: post.url }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  async function saveComment() {
    const { id, text } = editingComment;
    if (!text.trim()) return;
    setMessage('');
    try {
      const r = await fetch(`${API}/api/comments/${id}`, { method: 'PUT', headers: headers(true), body: JSON.stringify({ text }) });
      if (r.status === 401) expire();
      if (!r.ok) throw new Error('저장할 수 없습니다.');
      const { data } = await r.json();
      setItems((prev) => prev.map((item) => item.type === 'comment' && item.id === id ? { ...item, body: data.body } : item));
      setEditingComment(null);
    } catch (e) { setMessage(e.message); }
  }
  async function remove(item) {
    const isComment = item.type === 'comment';
    if (!window.confirm(t(isComment ? '이 댓글을 삭제할까요?' : '이 글을 삭제할까요?'))) return;
    setMessage('');
    try {
      const r = await fetch(isComment ? `${API}/api/comments/${item.id}` : `${API}/api/community/posts/${item.id}`, { method: 'DELETE', headers: headers(false) });
      if (r.status === 401) expire();
      if (!r.ok) throw new Error('삭제할 수 없습니다.');
      setItems((prev) => prev.filter((entry) => !(entry.id === item.id && entry.type === item.type)));
      if (!isComment && editingId === item.id) { setEditingId(null); setForm(emptyForm); }
    } catch (e) { setMessage(e.message); }
  }
  const update = (key) => (event) => setForm((prev) => ({ ...prev, [key]: event.target.value }));
  const date = (value) => new Date(value).toLocaleDateString();

  function Meta({ item }) {
    const isComment = item.type === 'comment';
    return <div className="community-meta">
      {isComment
        ? <><span className="community-badge comment">{t('댓글')}</span>{item.content ? <Link href={`/contents/${item.content.id}`}>{item.content.title}</Link> : <span>—</span>}</>
        : <><span className="community-badge">{item.kind === 'notice' && '📌 '}{t(KINDS[item.kind])}</span>{item.work_title && <strong>{item.work_title}</strong>}</>}
      <span>{date(item.created_at)}{!isComment && item.updated_at !== item.created_at && ` · ${t('수정됨')}`}</span>
    </div>;
  }
  const externalLink = (item) => item.type === 'post' && item.url && <a href={item.url} target="_blank" rel="noopener noreferrer nofollow ugc">{t('링크 열기')} ↗</a>;

  return <main><div className="search-page community">
    <p className="eyebrow">COMMUNITY</p><h1>{t('커뮤니티')}</h1>
    <div className="community-tabs" role="tablist">
      {[['all', '전체 글'], ...Object.entries(KINDS), ['comments', '댓글 모아보기']].map(([key, label]) => <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{t(label)}</button>)}
    </div>
    {!token ? <p className="muted">{t("오른쪽 위의 로그인 버튼으로 로그인해 주세요.")}</p> : <form className="community-form" onSubmit={submit}>
      <h2>{editingId ? t('수정') : t('글쓰기')}</h2>
      <select aria-label={t('유형')} value={form.kind} onChange={update('kind')}>{Object.entries(KINDS).filter(([key]) => key !== 'notice' || isAdmin).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select>
      <input aria-label={t('작품명(선택)')} placeholder={t('작품명(선택)')} maxLength={100} value={form.work_title} onChange={update('work_title')} />
      <input aria-label={t('제목')} placeholder={t('제목')} maxLength={100} value={form.title} onChange={update('title')} required />
      <textarea aria-label={t('내용')} placeholder={t('내용')} maxLength={2000} rows={4} value={form.body} onChange={update('body')} required />
      <input type="url" aria-label={t('시청 링크 URL (http/https)')} placeholder={t('시청 링크 URL (http/https)')} maxLength={500} value={form.url} onChange={update('url')} required={form.kind === 'link'} />
      <div><button className="button" disabled={busy}>{editingId ? t('저장') : t('등록')}</button>{editingId && <button type="button" className="button secondary" onClick={() => { setEditingId(null); setForm(emptyForm); }}>{t('취소')}</button>}</div>
    </form>}
    {message && <p role="alert">{t(message)}</p>}
    {tab !== 'comments' && tab !== 'notice' && <p className="muted">{t('외부 링크는 작성자가 올린 것으로 Myflix가 검증하지 않습니다.')}</p>}
    <ul className="community-list">
      {items.map((item) => {
        const isComment = item.type === 'comment';
        return <li key={`${item.type}-${item.id}`} className={item.kind === 'notice' ? 'is-notice' : ''}>
          <Meta item={item} />
          {!isComment && <h3>{item.title}</h3>}
          {isComment && editingComment?.id === item.id
            ? <div className="community-form"><textarea aria-label={t('내용')} rows={3} maxLength={500} value={editingComment.text} onChange={(event) => setEditingComment({ id: item.id, text: event.target.value })} /><div className="community-actions"><button onClick={saveComment}>{t('저장')}</button><button onClick={() => setEditingComment(null)}>{t('취소')}</button></div></div>
            : <>
              <p className="community-body">{item.body}</p>
              {isLong(item.body) && <button type="button" className="community-view" onClick={() => setViewing(item)}>{t('글보기')}</button>}
              {externalLink(item)}
              {(item.mine || (isAdmin && !isComment)) && <div className="community-actions">{item.mine && <button onClick={() => isComment ? setEditingComment({ id: item.id, text: item.body }) : startEdit(item)}>{t('수정')}</button>}<button onClick={() => remove(item)}>{t('삭제')}</button></div>}
            </>}
        </li>;
      })}
    </ul>
    {viewing && <div className="community-modal" role="presentation" onClick={() => setViewing(null)}>
      <div role="dialog" aria-modal="true" aria-label={viewing.title || t('댓글')} onClick={(event) => event.stopPropagation()}>
        <Meta item={viewing} />
        {viewing.type === 'post' && <h3>{viewing.title}</h3>}
        <p className="community-full">{viewing.body}</p>
        {externalLink(viewing)}
        <div><button type="button" className="button secondary" autoFocus onClick={() => setViewing(null)}>{t('닫기')}</button></div>
      </div>
    </div>}
    {loading && <p>{t('불러오는 중...')}</p>}
    {!loading && !items.length && !message && <p className="muted">{t(tab === 'comments' ? '아직 댓글이 없습니다.' : '아직 글이 없습니다.')}</p>}
    {hasMore && !loading && <button className="button secondary" onClick={loadMore}>{t('더보기')}</button>}
  </div></main>;
}

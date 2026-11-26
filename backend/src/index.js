import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { sampleContents } from './data.js';
import { startLatestSync } from './latest-sync.js';
import { fetchTmdbDetails, fetchPopular, fetchLatest, sendLatestEmail, fetchPopularGenres, fetchWatchProviders, fetchTrailer, searchTmdb, sendRegistrationEmail, syncNotion } from './services.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const supabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY) : null;
const memory = { contents: [...sampleContents], likes: new Set(), comments: [], requests: [], posts: [] };
if (process.env.VERCEL) app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' }));
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({ windowMs: 60 * 1000, limit: 120 }));
const contentSchema = z.object({ tmdb_id: z.coerce.number().int().positive(), type: z.enum(['movie', 'tv']) });
const uiLanguage = z.enum(['ko-KR', 'en-US', 'ja-JP', 'zh-CN']).default('ko-KR');

async function localizeContents(items, language) {
  if (language === 'ko-KR') return items;
  return Promise.all(items.map(async (item) => {
    if (!item.tmdb_id) return item;
    try {
      const localized = await fetchTmdbDetails(item.tmdb_id, item.type, language);
      return localized ? { ...item, title: localized.title, overview: localized.overview, genres: localized.genres } : item;
    } catch {
      return item;
    }
  }));
}

async function getContents(filters = {}) {
  if (supabase) {
    let query = supabase.from('contents').select('*').order('rating', { ascending: false });
    if (filters.type) query = query.eq('type', filters.type);
    if (filters.genre) query = query.contains('genres', [filters.genre]);
    if (filters.search) query = query.or(`title.ilike.%${filters.search}%,director.ilike.%${filters.search}%`);
    const { data, error } = await query;
    if (error) throw error;
    return data;
  }
  return memory.contents.filter((item) => (!filters.type || item.type === filters.type) && (!filters.genre || item.genres.includes(filters.genre)) &&
    (!filters.search || `${item.title} ${item.director} ${item.cast.join(' ')}`.toLowerCase().includes(filters.search.toLowerCase())));
}
async function getContent(id) {
  if (supabase) { const result = await supabase.from('contents').select('*').eq('id', id).single(); if (result.error) throw result.error; return result.data; }
  return memory.contents.find((item) => item.id === id);
}
async function currentUser(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!supabase) return { id: 'demo-user', is_admin: true };
  if (!token) return null;
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) return null;
  const { data: profile } = await supabase.from('profiles').select('is_admin').eq('id', user.id).single();
  return { id: user.id, is_admin: Boolean(profile?.is_admin) };
}
function requireUser(req, res, next) { currentUser(req).then((user) => user ? (req.user = user, next()) : res.status(401).json({ error: '로그인이 필요합니다.' })).catch(next); }

app.get('/api/tmdb/search', async (req, res, next) => {
  try {
    const { query, type, language } = z.object({
      query: z.string().trim().min(1).max(100),
      type: z.enum(['movie', 'tv']),
      language: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/).default('ko-KR')
    }).parse(req.query);
    const data = await searchTmdb(query, type, language);
    if (!data) return res.status(503).json({ error: '작품 검색 서비스를 사용할 수 없습니다.' });
    res.json({ data });
  } catch (error) { next(error); }
});
const popularCache = { data: null, expires: 0 };
app.get('/api/popular', async (req, res, next) => {
  try {
    const language = uiLanguage.parse(req.query.language);
    if (language !== 'ko-KR') {
      const [movies, tv] = await Promise.all([fetchPopular('movie', undefined, 1, language), fetchPopular('tv', undefined, 1, language)]);
      if (!movies || !tv) return res.sendStatus(503);
      return res.json({ data: { movies, tv } });
    }
    if (!popularCache.data || Date.now() >= popularCache.expires) {
      const [movies, tv] = await Promise.all([fetchPopular('movie'), fetchPopular('tv')]);
      if (!movies || !tv) return res.status(503).json({ error: 'TMDB 연결이 설정되지 않았습니다.' });
      popularCache.data = { movies, tv, updated_at: new Date().toISOString() };
      popularCache.expires = Date.now() + 15 * 60 * 1000;
    }
    res.json({ data: popularCache.data });
  } catch (error) { next(error); }
});
const latestCache = { data: null, expires: 0, pending: null };
app.get('/api/free-watch', async (req, res) => {
  const query = z.object({
    type: z.enum(['movie', 'tv']),
    page: z.coerce.number().int().min(1).max(500).default(1),
    language: uiLanguage
  }).safeParse(req.query);
  if (!query.success) return res.status(400).json({ error: '작품 유형 또는 페이지가 올바르지 않습니다.' });
  try {
    const { type, page, language } = query.data;
    const data = await fetchPopular(type, 'KR', page, language);
    if (!data) throw new Error('TMDB is not configured');
    res.json({ data });
  } catch (error) {
    console.error('Free watch lookup failed:', error.message);
    res.status(503).json({ error: '무료 시청 추천을 불러오지 못했습니다.' });
  }
});
async function getLatest() {
  if (!latestCache.data || Date.now() >= latestCache.expires) {
    if (!latestCache.pending) latestCache.pending = Promise.all([fetchLatest('movie'), fetchLatest('tv')]).finally(() => { latestCache.pending = null; });
    const [movies, tv] = await latestCache.pending;
    if (!movies || !tv) throw new Error('TMDB is not configured');
    latestCache.data = { movies, tv, updated_at: new Date().toISOString() };
    latestCache.expires = Date.now() + 15 * 60 * 1000;
  }
  return latestCache.data;
}
app.get('/api/latest', async (req, res, next) => {
  try {
    const language = uiLanguage.parse(req.query.language);
    if (language === 'ko-KR') return res.json({ data: await getLatest() });
    const [movies, tv] = await Promise.all([fetchLatest('movie', 1, language), fetchLatest('tv', 1, language)]);
    if (!movies || !tv) return res.sendStatus(503);
    res.json({ data: { movies, tv } });
  } catch (error) { next(error); }
});
let checkingLatest = false;
async function checkLatestUpdates() {
  if (!supabase || checkingLatest) return;
  checkingLatest = true;
  try {
    const latest = await getLatest();
    const items = [...latest.movies.slice(0, 10), ...latest.tv.slice(0, 10)];
    if (latest.movies.length < 10 || latest.tv.length < 10) throw new Error('Incomplete latest feed');
    const result = await supabase.from('integration_logs').select('id,error_message').eq('service', 'tmdb').eq('operation', 'latest_snapshot').order('id', { ascending: false }).limit(1).maybeSingle();
    if (result.error) throw result.error;
    const ids = items.map((item) => item.id);
    if (!result.data) {
      const initial = await supabase.from('integration_logs').insert({ service: 'tmdb', operation: 'latest_snapshot', status: 'initialized', error_message: JSON.stringify(ids) });
      if (initial.error) throw initial.error;
      return;
    }
    const seen = JSON.parse(result.data.error_message);
    if (!Array.isArray(seen)) throw new Error('Invalid latest snapshot');
    const newItems = items.filter((item) => !seen.includes(item.id));
    if (!newItems.length) return;
    const sent = await sendLatestEmail(newItems);
    if (!sent.sent) throw new Error('Gmail is not configured');
    const next = [...new Set([...ids, ...seen])].slice(0, 1000);
    const updated = await supabase.from('integration_logs').update({ status: 'success', error_message: JSON.stringify(next) }).eq('id', result.data.id);
    if (updated.error) throw updated.error;
  } catch (error) { console.error('Latest updates failed:', error.message); }
  finally { checkingLatest = false; }
}
// Vercel serverless cannot run timers: there the jobs are triggered by Vercel Cron via /api/cron/latest.
const serverless = Boolean(process.env.VERCEL);
const runLatestSync = startLatestSync(supabase, getLatest, { schedule: !serverless });
if (supabase && !serverless) { checkLatestUpdates(); setInterval(checkLatestUpdates, 15 * 60 * 1000).unref(); }
app.get('/api/cron/latest', async (req, res) => {
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'Unauthorized' });
  if (!supabase) return res.json({ skipped: true });
  await checkLatestUpdates();
  await runLatestSync();
  res.json({ ok: true });
});
const genreCache = { data: null, expires: 0, pending: null };
app.get('/api/genres/popular', async (req, res, next) => {
  try {
    const language = uiLanguage.parse(req.query.language);
    if (language !== 'ko-KR') {
      const result = await fetchPopularGenres(undefined, 1, language);
      if (!result) return res.sendStatus(503);
      return res.json({ data: result.sections, incomplete: result.failed > 0 });
    }
    if (!genreCache.data || Date.now() >= genreCache.expires) {
      if (!genreCache.pending) genreCache.pending = fetchPopularGenres().finally(() => { genreCache.pending = null; });
      const result = await genreCache.pending;
      if (!result) return res.status(503).json({ error: 'TMDB 연결이 설정되지 않았습니다.' });
      genreCache.data = result;
      genreCache.expires = Date.now() + (result.failed ? 60 * 1000 : 15 * 60 * 1000);
    }
    res.json({ data: genreCache.data.sections, incomplete: genreCache.data.failed > 0 });
  } catch (error) { next(error); }
});
app.get('/api/tmdb/:type/:id', async (req, res, next) => {
  try {
    const { type, id } = z.object({ type: z.enum(['movie', 'tv']), id: z.coerce.number().int().positive() }).parse(req.params);
    const detail = await fetchTmdbDetails(id, type, uiLanguage.parse(req.query.language));
    if (!detail) return res.status(503).json({ error: 'TMDB 연결이 설정되지 않았습니다.' });
    let registered = null;
    if (supabase) {
      const result = await supabase.from('contents').select('id').eq('tmdb_id', id).eq('type', type).maybeSingle();
      if (result.error) throw result.error;
      registered = result.data?.id || null;
    } else registered = memory.contents.find((item) => item.tmdb_id === id && item.type === type)?.id || null;
    let providers = null;
    try { providers = await fetchWatchProviders(id, type); } catch (error) { console.error('Watch providers lookup failed:', error.message); }
    let trailer = null;
    try { trailer = await fetchTrailer(id, type); } catch (error) { console.error('Trailer lookup failed:', error.message); }
    res.json({ data: { ...detail, id: registered, providers, trailer } });
  } catch (error) { next(error); }
});
app.get('/api/health', (req, res) => res.json({ ok: true, supabase: Boolean(supabase), tmdb: Boolean(process.env.TMDB_API_KEY) }));
app.get('/api/home/more', async (req, res, next) => {
  try {
    const { section, page, genre, language } = z.object({
      section: z.enum(['popular-movie', 'popular-tv', 'latest-movie', 'latest-tv', 'genre']),
      page: z.coerce.number().int().min(2).max(500),
      genre: z.coerce.number().int().positive().optional(),
      language: uiLanguage
    }).parse(req.query);
    if (section === 'genre' && !genre) return res.status(400).json({ error: '장르가 필요합니다.' });
    const [kind, type] = section.split('-');
    const data = kind === 'genre'
      ? (await fetchPopularGenres(genre, page, language))?.sections[0]?.items ?? []
      : await (kind === 'popular' ? fetchPopular(type, undefined, page, language) : fetchLatest(type, page, language));
    if (!data) return res.status(503).json({ error: 'TMDB 연결을 확인해 주세요.' });
    res.json({ data });
  } catch (error) { next(error); }
});
app.get('/api/contents/recent', async (req, res, next) => {
  try {
    const language = uiLanguage.parse(req.query.language);
    const page = z.coerce.number().int().min(1).max(500).default(1).parse(req.query.page);
    const offset = (page - 1) * 20;
    if (supabase) {
      const { data, error } = await supabase.from('contents').select('*').gt('rating', 0).order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 19);
      if (error) throw error;
      return res.json({ data: await localizeContents(data, language) });
    }
    const data = memory.contents.filter((item) => Number(item.rating) > 0).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')).slice(offset, offset + 20);
    res.json({ data: await localizeContents(data, language) });
  } catch (error) { next(error); }
});
app.get('/api/contents', async (req, res, next) => { try { res.json({ data: await getContents({ type: req.query.type, genre: req.query.genre, search: req.query.search }) }); } catch (error) { next(error); } });
app.get('/api/contents/:id', async (req, res, next) => { try { const content = await getContent(req.params.id); content ? res.json({ data: content }) : res.status(404).json({ error: '콘텐츠를 찾을 수 없습니다.' }); } catch (error) { next(error); } });
async function ensureContent(reference) {
  const match = /^tmdb-(movie|tv)-(\d+)$/.exec(reference);
  if (!match) return reference;
  const [, type, rawId] = match;
  const tmdbId = Number(rawId);
  if (!Number.isSafeInteger(tmdbId) || tmdbId < 1) throw new Error('Invalid TMDB ID');
  if (!supabase) {
    let item = memory.contents.find((entry) => entry.tmdb_id === tmdbId && entry.type === type);
    if (!item) { const detail = await fetchTmdbDetails(tmdbId, type); if (!detail) throw new Error('TMDB unavailable'); item = { ...detail, id: `content-${Date.now()}`, created_at: new Date().toISOString() }; memory.contents.push(item); }
    return item.id;
  }
  const existing = await supabase.from('contents').select('id,type').eq('tmdb_id', tmdbId).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) {
    if (existing.data.type !== type) throw new Error('TMDB ID conflicts with another content type');
    return existing.data.id;
  }
  const detail = await fetchTmdbDetails(tmdbId, type);
  if (!detail) throw new Error('TMDB unavailable');
  const inserted = await supabase.from('contents').upsert(detail, { onConflict: 'tmdb_id', ignoreDuplicates: true }).select('id,type').maybeSingle();
  if (inserted.error) throw inserted.error;
  const found = inserted.data || (await supabase.from('contents').select('id,type').eq('tmdb_id', tmdbId).single()).data;
  if (!found || found.type !== type) throw new Error('TMDB ID conflicts with another content type');
  return found.id;
}
async function findContent(reference) {
  const match = /^tmdb-(movie|tv)-(\d+)$/.exec(reference);
  if (!match) return reference;
  if (supabase) {
    const result = await supabase.from('contents').select('id').eq('tmdb_id', Number(match[2])).eq('type', match[1]).maybeSingle();
    if (result.error) throw result.error;
    return result.data?.id || null;
  }
  return memory.contents.find((item) => item.tmdb_id === Number(match[2]) && item.type === match[1])?.id || null;
}
app.get('/api/me/likes', requireUser, async (req, res, next) => {
  try {
    if (supabase) { const result = await supabase.from('likes').select('created_at, contents(*)').eq('user_id', req.user.id).order('created_at', { ascending: false }); if (result.error) throw result.error; return res.json({ data: result.data.map((row) => row.contents).filter(Boolean) }); }
    res.json({ data: memory.contents.filter((item) => memory.likes.has(`${req.user.id}:${item.id}`)) });
  } catch (error) { next(error); }
});
app.get('/api/contents/:id/likes', requireUser, async (req, res, next) => {
  try {
    const id = await findContent(req.params.id);
    if (!id) return res.json({ liked: false });
    if (supabase) { const result = await supabase.from('likes').select('content_id').eq('user_id', req.user.id).eq('content_id', id).maybeSingle(); if (result.error) throw result.error; return res.json({ liked: !!result.data }); }
    res.json({ liked: memory.likes.has(`${req.user.id}:${id}`) });
  } catch (error) { next(error); }
});
app.post('/api/contents/:id/likes', requireUser, async (req, res, next) => {
  try { const id = await ensureContent(req.params.id); if (supabase) { const result = await supabase.from('likes').upsert({ user_id: req.user.id, content_id: id }, { onConflict: 'user_id,content_id' }); if (result.error) throw result.error; } else memory.likes.add(`${req.user.id}:${id}`); res.status(201).json({ liked: true }); } catch (error) { next(error); }
});
app.delete('/api/contents/:id/likes', requireUser, async (req, res, next) => {
  try { const id = await findContent(req.params.id); if (id && supabase) { const result = await supabase.from('likes').delete().match({ user_id: req.user.id, content_id: id }); if (result.error) throw result.error; } else if (id) memory.likes.delete(`${req.user.id}:${id}`); res.json({ liked: false }); } catch (error) { next(error); }
});
app.get('/api/contents/:id/comments', async (req, res, next) => {
  try { const id = await findContent(req.params.id); if (!id) return res.json({ data: [] }); if (supabase) { const result = await supabase.from('comments').select('id,body,created_at').eq('content_id', id).order('created_at', { ascending: false }).limit(100); if (result.error) throw result.error; return res.json({ data: result.data }); } res.json({ data: memory.comments.filter((item) => item.content_id === id).slice().reverse() }); } catch (error) { next(error); }
});
app.post('/api/contents/:id/comments', requireUser, async (req, res, next) => {
  try { const text = z.string().trim().min(1).max(500).parse(req.body.text); const id = await ensureContent(req.params.id); if (supabase) { const result = await supabase.from('comments').insert({ user_id: req.user.id, content_id: id, body: text }).select('id,body,created_at').single(); if (result.error) throw result.error; return res.status(201).json({ data: result.data }); } const comment = { id: `comment-${Date.now()}`, user_id: req.user.id, content_id: id, body: text, created_at: new Date().toISOString() }; memory.comments.push(comment); res.status(201).json({ data: comment }); } catch (error) { next(error); }
});
app.put('/api/comments/:id', requireUser, async (req, res, next) => {
  try {
    const text = z.string().trim().min(1).max(500).parse(req.body.text);
    if (supabase) {
      const result = await supabase.from('comments').update({ body: text }).match({ id: req.params.id, user_id: req.user.id }).select('id,body,created_at').maybeSingle();
      if (result.error) throw result.error;
      return result.data ? res.json({ data: result.data }) : res.status(404).json({ error: '댓글을 찾을 수 없거나 수정 권한이 없습니다.' });
    }
    const comment = memory.comments.find((item) => item.id === req.params.id && item.user_id === req.user.id);
    if (!comment) return res.status(404).json({ error: '댓글을 찾을 수 없거나 수정 권한이 없습니다.' });
    comment.body = text;
    res.json({ data: { id: comment.id, body: comment.body, created_at: comment.created_at } });
  } catch (error) { next(error); }
});
app.delete('/api/comments/:id', requireUser, async (req, res, next) => { try { if (supabase) { const result = await supabase.from('comments').delete().match({ id: req.params.id, user_id: req.user.id }); if (result.error) throw result.error; } else { const index = memory.comments.findIndex((comment) => comment.id === req.params.id && comment.user_id === req.user.id); if (index >= 0) memory.comments.splice(index, 1); } res.status(204).end(); } catch (error) { next(error); } });
app.post('/api/content-requests', async (req, res, next) => { try { const user = req.headers.authorization ? await currentUser(req) : null; if (req.headers.authorization && !user) return res.status(401).json({ error: '로그인이 필요합니다.' }); const input = contentSchema.parse(req.body); const detail = await fetchTmdbDetails(input.tmdb_id, input.type); if (!detail) return res.status(503).json({ error: 'TMDB_API_KEY가 설정되지 않았습니다.' }); if (supabase) { const result = await supabase.from('content_requests').insert({ ...input, requested_by: user?.id || null, payload: detail }).select().single(); if (result.error) throw result.error; return res.status(201).json({ data: result.data }); } const request = { id: `request-${Date.now()}`, ...input, requested_by: user?.id || null, status: 'pending', payload: detail }; memory.requests.push(request); res.status(201).json({ data: request }); } catch (error) { next(error); } });
const adminLoginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, message: { error: '로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.' } });
app.post('/api/auth/login', adminLoginLimit, async (req, res, next) => {
  try {
    if (!supabase) return res.status(503).json({ error: '로그인을 사용할 수 없습니다.' });
    const input = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(1024) }).parse(req.body);
    const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword(input);
    if (error || !data.user || !data.session) return res.status(401).json({ error: '이메일 또는 비밀번호를 확인해 주세요.' });
    const profile = await supabase.from('profiles').upsert({ id: data.user.id }, { onConflict: 'id', ignoreDuplicates: true });
    if (profile.error) throw profile.error;
    res.set('Cache-Control', 'no-store').json({ access_token: data.session.access_token });
  } catch (error) { next(error); }
});
const signupLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, message: { error: '가입 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.' } });
app.post('/api/auth/signup', signupLimit, async (req, res, next) => {
  try {
    if (!supabase) return res.status(503).json({ error: '회원가입을 사용할 수 없습니다.' });
    const input = z.object({ email: z.string().trim().email().max(254), password: z.string().min(8).max(72) }).parse(req.body);
    // Accounts are auto-confirmed (no email verification); they never receive admin rights.
    const created = await supabase.auth.admin.createUser({ email: input.email, password: input.password, email_confirm: true });
    if (created.error) {
      if (created.error.status === 422 || /already|registered|exists/i.test(created.error.message)) return res.status(409).json({ error: '이미 가입된 이메일입니다.' });
      throw created.error;
    }
    const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword(input);
    if (error || !data.session) throw error || new Error('Sign-in after signup failed');
    const profile = await supabase.from('profiles').upsert({ id: data.user.id }, { onConflict: 'id', ignoreDuplicates: true });
    if (profile.error) throw profile.error;
    res.status(201).set('Cache-Control', 'no-store').json({ access_token: data.session.access_token });
  } catch (error) { next(error); }
});
app.post('/api/admin/login', adminLoginLimit, async (req, res, next) => {
  try {
    if (!supabase) return res.status(503).json({ error: '관리자 로그인을 사용할 수 없습니다.' });
    const input = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(1024) }).parse(req.body);
    const authClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await authClient.auth.signInWithPassword(input);
    if (error || !data.user || !data.session) return res.status(401).json({ error: '이메일 또는 비밀번호를 확인해 주세요.' });
    const { data: profile, error: profileError } = await supabase.from('profiles').select('is_admin').eq('id', data.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile?.is_admin) return res.status(403).json({ error: '관리자 권한이 필요합니다.' });
    res.set('Cache-Control', 'no-store').json({ access_token: data.session.access_token });
  } catch (error) { next(error); }
});
app.post('/api/admin/contents', requireUser, async (req, res, next) => {
  try {
    if (!req.user.is_admin) return res.status(403).json({ error: '관리자 권한이 필요합니다.' });
    const input = contentSchema.parse(req.body);
    const content = await fetchTmdbDetails(input.tmdb_id, input.type);
    if (!content) return res.status(503).json({ error: 'TMDB_API_KEY가 설정되지 않았습니다.' });
    let saved;
    if (supabase) {
      const result = await supabase.from('contents').insert(content).select().single();
      if (result.error?.code === '23505') return res.status(409).json({ error: '이미 등록된 작품입니다.' });
      if (result.error) throw result.error;
      saved = result.data;
    } else {
      saved = { ...content, id: `content-${Date.now()}`, created_at: new Date().toISOString() };
      memory.contents.push(saved);
    }
    const integrations = {};
    for (const [service, action] of [['notion', syncNotion], ['gmail', sendRegistrationEmail]]) {
      let errorMessage = null;
      try {
        const result = await action(saved);
        integrations[service] = result.skipped ? 'skipped' : 'success';
      } catch (error) {
        integrations[service] = 'failed';
        errorMessage = error.message;
        console.error(`${service} integration failed:`, errorMessage);
      }
      if (supabase) {
        const log = await supabase.from('integration_logs').insert({ service, operation: 'registration', content_id: saved.id, status: integrations[service], error_message: errorMessage });
        if (log.error) console.error('Integration log failed:', log.error.message);
      }
    }
    res.status(201).json({ data: saved, integrations });
  } catch (error) { next(error); }
});
// Community: aggregated comments and user posts (requests, reviews, watch links).
const PAGE_SIZE = 20;
const postSchema = z.object({
  kind: z.enum(['notice', 'free', 'request', 'review', 'link']),
  work_title: z.string().trim().max(100).default(''),
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(2000),
  url: z.string().trim().max(500).optional().default('')
}).superRefine((value, ctx) => {
  if (value.url) {
    let valid = false;
    try { valid = ['http:', 'https:'].includes(new URL(value.url).protocol); } catch {}
    if (!valid) ctx.addIssue({ code: 'custom', path: ['url'], message: 'invalid url' });
  } else if (value.kind === 'link') ctx.addIssue({ code: 'custom', path: ['url'], message: 'url required' });
});
const pageQuery = z.coerce.number().int().min(1).max(500).default(1);
async function optionalUser(req) { return req.headers.authorization ? currentUser(req) : null; }
const publicPost = (row, user) => ({ id: row.id, kind: row.kind, work_title: row.work_title, title: row.title, body: row.body, url: row.url || '', created_at: row.created_at, updated_at: row.updated_at, mine: Boolean(user && row.user_id === user.id) });

app.get('/api/me', requireUser, (req, res) => res.json({ is_admin: req.user.is_admin }));
app.get('/api/community/comments', async (req, res, next) => {
  try {
    const page = pageQuery.parse(req.query.page);
    const offset = (page - 1) * PAGE_SIZE;
    const user = await optionalUser(req);
    if (supabase) {
      const { data, error } = await supabase.from('comments').select('id,body,created_at,user_id,contents(id,title,type)').order('created_at', { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
      if (error) throw error;
      return res.json({ data: data.map((row) => ({ id: row.id, body: row.body, created_at: row.created_at, content: row.contents || null, mine: Boolean(user && row.user_id === user.id) })) });
    }
    const data = memory.comments.slice().reverse().slice(offset, offset + PAGE_SIZE).map((row) => {
      const content = memory.contents.find((item) => item.id === row.content_id);
      return { id: row.id, body: row.body, created_at: row.created_at, content: content ? { id: content.id, title: content.title, type: content.type } : null, mine: Boolean(user && row.user_id === user.id) };
    });
    res.json({ data });
  } catch (error) { next(error); }
});
app.get('/api/community/posts', async (req, res, next) => {
  try {
    const page = pageQuery.parse(req.query.page);
    const kind = z.enum(['notice', 'free', 'request', 'review', 'link']).optional().parse(req.query.kind || undefined);
    const offset = (page - 1) * PAGE_SIZE;
    const user = await optionalUser(req);
    if (supabase) {
      let query = supabase.from('community_posts').select('*').order('created_at', { ascending: false }).range(offset, offset + PAGE_SIZE - 1);
      query = kind ? query.eq('kind', kind) : query.neq('kind', 'notice');
      const { data, error } = await query;
      if (error) throw error;
      let pinned = [];
      if (!kind && page === 1) {
        const notices = await supabase.from('community_posts').select('*').eq('kind', 'notice').order('created_at', { ascending: true });
        if (notices.error) throw notices.error;
        pinned = notices.data;
      }
      return res.json({ data: [...pinned, ...data].map((row) => publicPost(row, user)) });
    }
    const rows = memory.posts.filter((row) => (kind ? row.kind === kind : row.kind !== 'notice')).slice().reverse().slice(offset, offset + PAGE_SIZE);
    const pinned = !kind && page === 1 ? memory.posts.filter((row) => row.kind === 'notice') : [];
    res.json({ data: [...pinned, ...rows].map((row) => publicPost(row, user)) });
  } catch (error) { next(error); }
});
app.post('/api/community/posts', requireUser, async (req, res, next) => {
  try {
    const input = postSchema.parse(req.body);
    if (input.kind === 'notice' && !req.user.is_admin) return res.status(403).json({ error: '공지는 관리자만 작성할 수 있습니다.' });
    if (supabase) {
      const { data, error } = await supabase.from('community_posts').insert({ ...input, user_id: req.user.id }).select().single();
      if (error) throw error;
      return res.status(201).json({ data: publicPost(data, req.user) });
    }
    const now = new Date().toISOString();
    const post = { id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...input, user_id: req.user.id, created_at: now, updated_at: now };
    memory.posts.push(post);
    res.status(201).json({ data: publicPost(post, req.user) });
  } catch (error) { next(error); }
});
app.put('/api/community/posts/:id', requireUser, async (req, res, next) => {
  try {
    const input = postSchema.parse(req.body);
    if (input.kind === 'notice' && !req.user.is_admin) return res.status(403).json({ error: '공지는 관리자만 수정할 수 있습니다.' });
    const updatedAt = new Date().toISOString();
    if (supabase) {
      const { data, error } = await supabase.from('community_posts').update({ ...input, updated_at: updatedAt }).match({ id: req.params.id, user_id: req.user.id }).select().maybeSingle();
      if (error) throw error;
      return data ? res.json({ data: publicPost(data, req.user) }) : res.status(404).json({ error: '글을 찾을 수 없거나 수정 권한이 없습니다.' });
    }
    const post = memory.posts.find((row) => row.id === req.params.id && row.user_id === req.user.id);
    if (!post) return res.status(404).json({ error: '글을 찾을 수 없거나 수정 권한이 없습니다.' });
    Object.assign(post, input, { updated_at: updatedAt });
    res.json({ data: publicPost(post, req.user) });
  } catch (error) { next(error); }
});
app.delete('/api/community/posts/:id', requireUser, async (req, res, next) => {
  try {
    if (supabase) {
      let query = supabase.from('community_posts').delete().eq('id', req.params.id);
      if (!req.user.is_admin) query = query.eq('user_id', req.user.id);
      const { error } = await query;
      if (error) throw error;
    } else {
      const index = memory.posts.findIndex((row) => row.id === req.params.id && (req.user.is_admin || row.user_id === req.user.id));
      if (index >= 0) memory.posts.splice(index, 1);
    }
    res.status(204).end();
  } catch (error) { next(error); }
});
app.use((error, req, res, next) => { console.error(error); res.status(error.name === 'ZodError' ? 400 : 500).json({ error: error.name === 'ZodError' ? '입력값을 확인해주세요.' : '서버 오류가 발생했습니다.' }); });
if (!serverless) app.listen(port, () => console.log(`Myflix API listening on http://localhost:${port}`));
export default app;


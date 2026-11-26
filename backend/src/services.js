import { google } from 'googleapis';

export async function searchTmdb(query, type, language = 'ko-KR') {
  if (!process.env.TMDB_API_KEY) return null;
  const url = new URL(`https://api.themoviedb.org/3/search/${type}`);
  url.search = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language, query, include_adult: 'false' });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`TMDB search failed: ${response.status}`);
  const data = await response.json();
  return data.results.slice(0, 20).map((item) => ({
    tmdb_id: item.id, type, title: item.title || item.name,
    original_title: item.original_title || item.original_name,
    release_date: item.release_date || item.first_air_date || null,
    poster_url: item.poster_path ? `https://image.tmdb.org/t/p/w92${item.poster_path}` : null
  }));
}

export async function fetchPopular(type, freeRegion, page = 1, language = 'ko-KR') {
  if (!process.env.TMDB_API_KEY) return null;
  const path = freeRegion ? `discover/${type}` : `${type}/popular`;
  const url = new URL(`https://api.themoviedb.org/3/${path}`);
  url.search = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language, page: String(page) });
  if (freeRegion) {
    url.searchParams.set('watch_region', freeRegion);
    url.searchParams.set('with_watch_monetization_types', 'free|ads');
    url.searchParams.set('sort_by', 'popularity.desc');
    url.searchParams.set('include_adult', 'false');
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`TMDB popular failed: ${response.status}`);
  const data = await response.json();
  const items = data.results.slice(0, 20).map((item) => ({
    id: `tmdb-${type}-${item.id}`, tmdb_id: item.id, type,
    title: item.title || item.name, original_title: item.original_title || item.original_name,
    overview: item.overview || '', rating: item.vote_average || 0,
    release_date: item.release_date || item.first_air_date || null,
    poster_url: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null,
    backdrop_url: item.backdrop_path ? `https://image.tmdb.org/t/p/original${item.backdrop_path}` : null
  }));
  return freeRegion ? { items, nextPage: page < Math.min(data.total_pages, 500) ? page + 1 : null } : items;
}

export async function fetchLatest(type, page = 1, language = 'ko-KR') {
  if (!process.env.TMDB_API_KEY) return null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const params = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language, include_adult: 'false', page: String(page), sort_by: type === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc' });
  params.set(type === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte', today);
  if (type === 'tv') params.set('with_genres', '18');
  const response = await fetch(`https://api.themoviedb.org/3/discover/${type}?${params}`);
  if (!response.ok) throw new Error(`TMDB latest failed: ${response.status}`);
  const data = await response.json();
  return data.results.slice(0, 20).map((item) => ({ id: `tmdb-${type}-${item.id}`, tmdb_id: item.id, type, title: item.title || item.name, original_title: item.original_title || item.original_name, release_date: item.release_date || item.first_air_date || null, rating: item.vote_average || 0, poster_url: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null }));
}

export async function sendLatestEmail(items) {
  if (!process.env.GMAIL_CLIENT_ID || !process.env.GMAIL_CLIENT_SECRET || !process.env.GMAIL_REFRESH_TOKEN || !process.env.GMAIL_RECEIVER_EMAIL) return { skipped: true };
  const auth = new google.auth.OAuth2(process.env.GMAIL_CLIENT_ID, process.env.GMAIL_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
  const gmail = google.gmail({ version: 'v1', auth });
  const body = ['최신 작품 목록에 새로 추가된 작품입니다.', '', ...items.map((item) => `${item.type === 'tv' ? '드라마' : '영화'} · ${item.title} (${item.release_date || '날짜 미상'})`), '', 'Myflix에서 상세 정보를 확인하세요.'].join('\n');
  const subject = Buffer.from('Myflix 최신 작품 업데이트').toString('base64');
  const raw = Buffer.from(`To: ${process.env.GMAIL_RECEIVER_EMAIL}\r\nSubject: =?UTF-8?B?${subject}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(body).toString('base64')}`).toString('base64url');
  await gmail.users.messages.send({ userId: 'me', requestBody: { raw } });
  return { sent: true };
}

export async function fetchPopularGenres(genreId, page = 1, language = 'ko-KR') {
  if (!process.env.TMDB_API_KEY) return null;
  const params = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language });
  const genresResponse = await fetch(`https://api.themoviedb.org/3/genre/movie/list?${params}`);
  if (!genresResponse.ok) throw new Error(`TMDB genres failed: ${genresResponse.status}`);
  const { genres } = await genresResponse.json();
  const selected = genreId ? genres.filter(({ id }) => id === genreId) : genres;
  if (!selected.length) return { sections: [], failed: 0 };
  const results = await Promise.allSettled(selected.map(async (genre) => {
    const query = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language, page: String(page), sort_by: 'popularity.desc', with_genres: String(genre.id), include_adult: 'false' });
    const response = await fetch(`https://api.themoviedb.org/3/discover/movie?${query}`);
    if (!response.ok) throw new Error(`TMDB genre ${genre.id} failed: ${response.status}`);
    const data = await response.json();
    return { id: genre.id, genre: genre.name, items: data.results.slice(0, 20).map((item) => ({
      id: `tmdb-movie-${item.id}`, tmdb_id: item.id, type: 'movie', title: item.title,
      original_title: item.original_title, rating: item.vote_average || 0, release_date: item.release_date || null,
      poster_url: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null
    })) };
  }));
  const sections = results.filter((result) => result.status === 'fulfilled').map((result) => result.value);
  if (!sections.length) throw new Error('TMDB genre discovery failed');
  return { sections, failed: results.filter((result) => result.status === 'rejected').length };
}

export async function fetchWatchProviders(tmdbId, type) {
  if (!process.env.TMDB_API_KEY) return null;
  const url = new URL(`https://api.themoviedb.org/3/${type}/${tmdbId}/watch/providers`);
  url.search = new URLSearchParams({ api_key: process.env.TMDB_API_KEY });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`TMDB providers failed: ${response.status}`);
  const data = await response.json();
  const regions = {};
  for (const [code, region] of Object.entries(data.results || {})) {
    if (!/^[A-Z]{2}$/.test(code) || !region) continue;
    const groups = ['free', 'ads', 'flatrate', 'rent', 'buy'].map((category) => ({
      type: category,
      items: (region[category] || []).map((provider) => ({
        id: provider.provider_id,
        name: provider.provider_name
      }))
    })).filter((group) => group.items.length);
    if (groups.length) regions[code] = { link: region.link || null, groups };
  }
  return { ...(regions.KR || { link: null, groups: [] }), regions };
}

export async function fetchTrailer(tmdbId, type) {
  if (!process.env.TMDB_API_KEY) return null;
  const find = async (language) => {
    const params = new URLSearchParams({ api_key: process.env.TMDB_API_KEY, language });
    const response = await fetch(`https://api.themoviedb.org/3/${type}/${tmdbId}/videos?${params}`);
    if (!response.ok) throw new Error(`TMDB videos failed: ${response.status}`);
    const data = await response.json();
    return (data.results || []).filter((video) => video.site === 'YouTube' && video.type === 'Trailer' && /^[a-zA-Z0-9_-]+$/.test(video.key)).sort((a, b) => Number(b.official) - Number(a.official))[0];
  };
  const video = await find('ko-KR') || await find('en-US');
  return video ? `https://www.youtube.com/watch?v=${video.key}` : null;
}

export async function fetchTmdbDetails(tmdbId, type = 'movie', language = 'ko-KR') {
  if (!process.env.TMDB_API_KEY || !tmdbId) return null;
  const media = type === 'tv' ? 'tv' : 'movie';
  const response = await fetch(`https://api.themoviedb.org/3/${media}/${tmdbId}?api_key=${process.env.TMDB_API_KEY}&language=${encodeURIComponent(language)}&append_to_response=credits`);
  if (!response.ok) throw new Error(`TMDB request failed: ${response.status}`);
  const data = await response.json();
  return {
    tmdb_id: data.id, type, title: data.title || data.name, original_title: data.original_title || data.original_name,
    overview: data.overview || '', poster_url: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null,
    backdrop_url: data.backdrop_path ? `https://image.tmdb.org/t/p/original${data.backdrop_path}` : null,
    release_date: data.release_date || data.first_air_date || null, rating: data.vote_average || 0,
    genres: (data.genres || []).map((genre) => genre.name), director: data.credits?.crew?.find((person) => person.job === 'Director')?.name || data.created_by?.map((person) => person.name).join(', ') || '',
    cast: (data.credits?.cast || []).slice(0, 8).map((person) => person.name)
  };
}

export async function syncNotion(content) {
  if (!process.env.NOTION_API_KEY || !process.env.NOTION_DATABASE_ID) return { skipped: true };
  const headers = { Authorization: `Bearer ${process.env.NOTION_API_KEY}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' };
  const query = await fetch(`https://api.notion.com/v1/databases/${process.env.NOTION_DATABASE_ID}/query`, {
    method: 'POST', headers, body: JSON.stringify({ filter: { property: 'TMDB ID', number: { equals: content.tmdb_id } } })
  });
  if (!query.ok) throw new Error(`Notion query failed: ${query.status}`);
  const matches = await query.json();
  if (matches.results.length > 1) throw new Error(`Notion contains duplicate TMDB ID ${content.tmdb_id}`);
  const properties = {
    Name: { title: [{ text: { content: content.title } }] },
    'TMDB ID': { number: content.tmdb_id },
    Type: { rich_text: [{ text: { content: content.type } }] },
    '연도': { number: /^\d{4}/.test(content.release_date || '') ? Number(content.release_date.slice(0, 4)) : null },
    '장르': { rich_text: [{ text: { content: (content.genres || []).join(', ').slice(0, 2000) } }] },
    '감독': { rich_text: [{ text: { content: (content.director || '').slice(0, 2000) } }] },
    '배우': { rich_text: [{ text: { content: (content.cast || []).join(', ').slice(0, 2000) } }] }
  };
  const existing = matches.results[0];
  const existingType = existing?.properties?.Type?.rich_text?.map((entry) => entry.plain_text).join('');
  if (existingType && existingType !== content.type) throw new Error(`Notion TMDB ID has a conflicting type: ${content.tmdb_id}`);
  const response = await fetch(existing ? `https://api.notion.com/v1/pages/${existing.id}` : 'https://api.notion.com/v1/pages', {
    method: existing ? 'PATCH' : 'POST', headers,
    body: JSON.stringify(existing ? { properties } : { parent: { database_id: process.env.NOTION_DATABASE_ID }, properties })
  });
  if (!response.ok) throw new Error(`Notion request failed: ${response.status}`);
  return { synced: true };
}

export async function sendRegistrationEmail(content) {
  if (!process.env.GMAIL_CLIENT_ID || !process.env.GMAIL_CLIENT_SECRET || !process.env.GMAIL_REFRESH_TOKEN || !process.env.GMAIL_RECEIVER_EMAIL) return { skipped: true };
  const auth = new google.auth.OAuth2(process.env.GMAIL_CLIENT_ID, process.env.GMAIL_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
  const gmail = google.gmail({ version: 'v1', auth });
  const body = [`제목: ${content.title}`, `장르: ${(content.genres || []).join(', ')}`, `줄거리: ${content.overview}`, `등록일: ${new Date().toLocaleDateString('ko-KR')}`].join('\n');
  const raw = Buffer.from(`To: ${process.env.GMAIL_RECEIVER_EMAIL}\r\nSubject: =?UTF-8?B?${Buffer.from('Myflix 콘텐츠 등록 알림').toString('base64')}?=\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(body).toString('base64')}`).toString('base64url');
  await gmail.users.messages.send({ userId: 'me', requestBody: { raw } });
  return { sent: true };
}


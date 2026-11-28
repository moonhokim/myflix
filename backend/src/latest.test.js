import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchLatest } from './services.js';

test('latest feed asks TMDB only for rated titles, newest first, 20 per page', async (t) => {
  const oldKey = process.env.TMDB_API_KEY;
  process.env.TMDB_API_KEY = 'test';
  t.after(() => {
    if (oldKey === undefined) delete process.env.TMDB_API_KEY;
    else process.env.TMDB_API_KEY = oldKey;
  });
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ results: Array.from({ length: 21 }, (_, id) => ({ id: id + 1, vote_average: 7 })) })
  }));
  for (const [index, type] of ['movie', 'tv'].entries()) {
    const items = await fetchLatest(type, 2);
    const url = new URL(fetchMock.mock.calls[index].arguments[0]);
    assert.equal(url.pathname, `/3/discover/${type}`);
    assert.equal(url.searchParams.get('sort_by'), type === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc');
    assert.equal(url.searchParams.get('vote_count.gte'), '1');
    assert.equal(url.searchParams.get('vote_average.gte'), '0.1');
    assert.equal(url.searchParams.get('page'), '2');
    assert.equal(items.length, 20);
  }
});

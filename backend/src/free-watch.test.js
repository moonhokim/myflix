import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPopular } from './services.js';

test('queries Korean free and ad-supported rankings for movies and series', async (t) => {
  const oldKey = process.env.TMDB_API_KEY;
  process.env.TMDB_API_KEY = 'test';
  t.after(() => {
    if (oldKey === undefined) delete process.env.TMDB_API_KEY;
    else process.env.TMDB_API_KEY = oldKey;
  });
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => ({
    ok: true, json: async () => ({ total_pages: 3, results: Array.from({ length: 21 }, (_, id) => ({ id: id + 1 })) })
  }));
  for (const [index, type] of ['movie', 'tv'].entries()) {
    const page = index + 2;
    const { items, nextPage } = await fetchPopular(type, 'KR', page);
    const url = new URL(fetchMock.mock.calls[index].arguments[0]);
    assert.equal(url.pathname, `/3/discover/${type}`);
    assert.equal(url.searchParams.get('watch_region'), 'KR');
    assert.equal(url.searchParams.get('with_watch_monetization_types'), 'free|ads');
    assert.equal(url.searchParams.get('sort_by'), 'popularity.desc');
    assert.equal(url.searchParams.get('page'), String(page));
    assert.equal(items.length, 20);
    assert.equal(items[0].id, `tmdb-${type}-1`);
    assert.equal(nextPage, page === 2 ? 3 : null);
  }
});

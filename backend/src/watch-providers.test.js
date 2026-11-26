import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWatchProviders } from './services.js';

test('includes overseas offers without falling back into Korea', async (t) => {
  const previous = process.env.TMDB_API_KEY;
  process.env.TMDB_API_KEY = 'test';
  t.after(() => {
    if (previous === undefined) delete process.env.TMDB_API_KEY;
    else process.env.TMDB_API_KEY = previous;
  });
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({ results: {
      US: { link: 'https://www.themoviedb.org/movie/1/watch?locale=US', ads: [{ provider_id: 1, provider_name: 'Example' }] },
      GB: { link: 'https://www.themoviedb.org/movie/1/watch?locale=GB', rent: [{ provider_id: 2, provider_name: 'Rental' }] }
    } })
  }));
  const offers = await fetchWatchProviders(1, 'movie');
  assert.deepEqual(offers.groups, []);
  assert.equal(offers.regions.US.groups[0].type, 'ads');
  assert.match(offers.regions.US.link, /locale=US$/);
  assert.equal(offers.regions.GB.groups[0].type, 'rent');
});

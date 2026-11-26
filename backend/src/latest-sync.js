import { fetchTmdbDetails, syncNotion } from './services.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A single worker is expected per deployment. Existing entries are never removed.
export function startLatestSync(db, getLatest, { schedule = true } = {}) {
  if (!db) return null;
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    const failures = [];
    let success = 0;
    try {
      const feed = await getLatest();
      const items = [...feed.movies.slice(0, 10), ...feed.tv.slice(0, 10)];
      for (const item of items) {
        try {
          const detail = await fetchTmdbDetails(item.tmdb_id, item.type);
          if (!detail) throw new Error('TMDB not configured');
          const found = await db.from('contents').select('id,type').eq('tmdb_id', detail.tmdb_id).maybeSingle();
          if (found.error) throw found.error;
          if (found.data && found.data.type !== detail.type) throw new Error('Conflicting TMDB type');
          let saved;
          if (found.data) {
            const updated = await db.from('contents').update({ ...detail, updated_at: new Date().toISOString() }).eq('id', found.data.id).eq('type', detail.type).select().single();
            if (updated.error) throw updated.error;
            saved = updated.data;
          } else {
            const inserted = await db.from('contents').insert(detail).select().single();
            if (inserted.error) throw inserted.error;
            saved = inserted.data;
          }
          const notion = await syncNotion(saved);
          if (notion.skipped) throw new Error('Notion not configured');
          success++;
        } catch (error) {
          failures.push(`${item.type}:${item.tmdb_id} ${error.message}`);
          console.error('Latest sync item failed:', item.type, item.tmdb_id, error.message);
        }
        await delay(750);
      }
      const log = await db.from('integration_logs').insert({ service: 'latest_sync', operation: 'refresh', status: failures.length ? 'failed' : 'success', error_message: failures.length ? failures.join('\n').slice(0, 4000) : null });
      if (log.error) throw log.error;
      console.log(`Latest sync: ${success} succeeded, ${failures.length} failed`);
    } catch (error) { console.error('Latest sync failed:', error.message); }
    finally { running = false; }
  }
  if (schedule) { run(); setInterval(run, 15 * 60 * 1000).unref(); }
  return run;
}

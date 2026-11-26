import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { sampleContents } from './data.js';
import { syncNotion } from './services.js';
dotenv.config({ path: '.env.local' });
dotenv.config();
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('Supabase credentials are required');
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const mode = process.argv[2];
if (mode === 'seed') {
  const rows = sampleContents.map(({ id, ...content }) => content);
  const { error } = await db.from('contents').upsert(rows, { onConflict: 'tmdb_id', ignoreDuplicates: true });
  if (error) throw error;
  console.log(`Sample dataset processed: ${rows.length} entries`);
} else if (mode === 'notion') {
  if (!process.env.NOTION_API_KEY || !process.env.NOTION_DATABASE_ID) throw new Error('Notion credentials are required');
  let offset = 0;
  let failures = 0;
  for (;;) {
    const { data, error } = await db.from('contents').select('*').order('id').range(offset, offset + 99);
    if (error) throw error;
    for (const content of data) {
      try { await syncNotion(content); console.log(`Synced: ${content.title}`); }
      catch (error) { failures++; console.error(`Failed ${content.tmdb_id}: ${error.message}`); }
    }
    if (data.length < 100) break;
    offset += data.length;
  }
  if (failures) process.exitCode = 1;
} else throw new Error('Use seed or notion');

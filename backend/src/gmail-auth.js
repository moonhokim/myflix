import dotenv from 'dotenv';
import { google } from 'googleapis';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

dotenv.config({ path: '.env.local' });
if (!process.env.GMAIL_CLIENT_ID || !process.env.GMAIL_CLIENT_SECRET) throw new Error('Gmail client ID and secret are required');
const state = randomBytes(32).toString('hex');
const server = createServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const redirect = `http://127.0.0.1:${server.address().port}/oauth2callback`;
const auth = new google.auth.OAuth2(process.env.GMAIL_CLIENT_ID, process.env.GMAIL_CLIENT_SECRET, redirect);
const { codeVerifier, codeChallenge } = await auth.generateCodeVerifierAsync();
const url = auth.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: ['https://www.googleapis.com/auth/gmail.send'], state, code_challenge_method: 'S256', code_challenge: codeChallenge });
console.log('Open this URL to authorize Gmail sending:');
console.log(url);
const timer = setTimeout(() => { console.error('Authorization timed out.'); server.close(); }, 600000);
server.on('request', async (req, res) => {
  const callback = new URL(req.url, redirect);
  if (callback.pathname !== '/oauth2callback' || callback.searchParams.get('state') !== state) { res.writeHead(400); res.end('Invalid request'); return; }
  try {
    if (callback.searchParams.has('error')) throw new Error('Google authorization was declined');
    const { tokens } = await auth.getToken({ code: callback.searchParams.get('code'), codeVerifier });
    if (!tokens.refresh_token) throw new Error('Google did not return a refresh token');
    let env = await readFile('.env.local', 'utf8');
    if (/^GMAIL_REFRESH_TOKEN=.*$/m.test(env)) env = env.replace(/^GMAIL_REFRESH_TOKEN=.*$/m, `GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`);
    else env += `\nGMAIL_REFRESH_TOKEN=${tokens.refresh_token}\n`;
    await writeFile('.env.local', env, 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Gmail authorization complete. You may close this window.');
    console.log('Gmail refresh token saved successfully.');
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Authorization failed. Return to Codex.');
    console.error('Authorization failed:', error.message); process.exitCode = 1;
  } finally { clearTimeout(timer); server.close(); }
});

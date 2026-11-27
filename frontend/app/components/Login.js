'use client';
import { useEffect, useState } from 'react';
import { useLanguage } from './LanguageProvider';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const getToken = () => typeof window === 'undefined' ? '' : sessionStorage.getItem('myflix_token') || '';
// Token shared by every page; stays in sync with the login panel in the header.
export function useToken() {
  const [token, setToken] = useState('');
  useEffect(() => {
    const sync = () => { try { setToken(getToken()); } catch { setToken(''); } };
    sync();
    window.addEventListener('myflix-auth', sync);
    return () => window.removeEventListener('myflix-auth', sync);
  }, []);
  return [token, setToken];
}
export default function Login({ onLogin }) {
  const { t } = useLanguage();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const [signup, setSignup] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch(`${API}/api/auth/${signup ? 'signup' : 'login'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || (signup ? '가입할 수 없습니다.' : '로그인할 수 없습니다.'));
      sessionStorage.setItem('myflix_token', data.access_token); window.dispatchEvent(new Event('myflix-auth')); setPassword(''); onLogin(data.access_token);
    } catch (error) { setMessage(error.message || '로그인할 수 없습니다.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="admin-login"><p>{t("좋아요와 댓글을 사용하려면 로그인해 주세요.")}</p><input type="email" autoComplete="username" aria-label={t("이메일")} placeholder={t("이메일")} value={email} onChange={(e) => setEmail(e.target.value)} required /><input type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} aria-label={t("비밀번호")} placeholder={t("비밀번호")} value={password} onChange={(e) => setPassword(e.target.value)} required /><button className="button" disabled={busy}>{busy ? t("처리 중...") : signup ? t("회원가입") : t("로그인")}</button><button type="button" className="button secondary" onClick={() => { setSignup(!signup); setMessage(""); }}>{signup ? t("로그인으로 돌아가기") : t("회원가입")}</button>{signup && <p>{t("비밀번호는 8자 이상이어야 합니다.")}</p>}{message && <p role="alert">{t(message)}</p>}</form>;
}

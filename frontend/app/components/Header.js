'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { homeLanguages } from '../home-language.mjs';
import { useLanguage } from './LanguageProvider';
import Login, { useToken } from './Login';

export default function Header() {
  const { language, chooseLanguage, t } = useLanguage();
  const [token] = useToken();
  const [open, setOpen] = useState(false);
  const panel = useRef(null);
  useEffect(() => { if (token) setOpen(false); }, [token]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    const onClick = (event) => { if (panel.current && !panel.current.contains(event.target)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, [open]);
  function logout() { try { sessionStorage.removeItem('myflix_token'); } catch {} window.location.reload(); }
  return <header className="site-header"><nav className="nav" aria-label={t('주 메뉴')}>
    <Link className="logo" href="/" aria-label={`Myflix · ${t('홈')}`}>Myf<span>lix</span></Link>
    <div className="nav-links"><Link href="/">{t('홈')}</Link><Link href="/free-watch">{t('무료시청')}</Link><Link href="/requests">{t('작품 검색')}</Link><Link href="/favorites">{t('즐겨찾기')}</Link><Link href="/community">{t('커뮤니티')}</Link></div>
    <select className="nav-language" aria-label={t('언어')} value={language} onChange={(event) => chooseLanguage(event.target.value)}>
      {Object.entries(homeLanguages).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
    </select>
    <div className="nav-auth" ref={panel}>
      {token
        ? <button type="button" className="nav-logout" onClick={logout}>{t('로그아웃')}</button>
        : <button type="button" className="nav-login" aria-expanded={open} onClick={() => setOpen(!open)}>{t('로그인')}</button>}
      {open && !token && <div className="login-panel"><Login onLogin={() => setOpen(false)} /></div>}
    </div>
  </nav></header>;
}

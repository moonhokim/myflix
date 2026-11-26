'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { homeLanguages } from '../home-language.mjs';
import { useLanguage } from './LanguageProvider';

export default function Header() {
  const { language, chooseLanguage, t } = useLanguage();
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    const sync = () => { try { setLoggedIn(Boolean(sessionStorage.getItem('myflix_token'))); } catch { setLoggedIn(false); } };
    sync(); window.addEventListener('myflix-auth', sync);
    return () => window.removeEventListener('myflix-auth', sync);
  }, []);
  function logout() { try { sessionStorage.removeItem('myflix_token'); } catch {} window.location.reload(); }
  return <header className="site-header"><nav className="nav" aria-label={t('주 메뉴')}>
    <Link className="logo" href="/" aria-label={`Myflix · ${t('홈')}`}>Myf<span>lix</span></Link>
    <div className="nav-links"><Link href="/">{t('홈')}</Link><Link href="/free-watch">{t('무료시청')}</Link><Link href="/requests">{t('작품 검색')}</Link><Link href="/favorites">{t('즐겨찾기')}</Link><Link href="/community">{t('커뮤니티')}</Link></div>
    {loggedIn && <button type="button" className="nav-logout" onClick={logout}>{t('로그아웃')}</button>}
    <select className="nav-language" aria-label={t('언어')} value={language} onChange={(event) => chooseLanguage(event.target.value)}>
      {Object.entries(homeLanguages).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
    </select>
  </nav></header>;
}

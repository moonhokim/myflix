'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { homeText, homeLanguages } from '../home-language.mjs';

const LanguageContext = createContext(null);
const locales = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN' };

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState('ko');
  useEffect(() => {
    try {
      const saved = localStorage.getItem('myflix-home-language');
      if (Object.hasOwn(homeLanguages, saved)) setLanguage(saved);
    } catch {}
  }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  function chooseLanguage(value) {
    setLanguage(value);
    try { localStorage.setItem('myflix-home-language', value); } catch {}
  }

  return <LanguageContext.Provider value={{
    language, locale: locales[language], chooseLanguage, t: (label) => homeText(language, label)
  }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}

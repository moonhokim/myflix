import './globals.css';
import Header from './components/Header';
import { LanguageProvider } from './components/LanguageProvider';

export const metadata = { title: 'Myflix', description: '영화와 드라마 추천 서비스' };
export default function RootLayout({ children }) { return <html lang="ko"><body><LanguageProvider><Header />{children}</LanguageProvider></body></html>; }


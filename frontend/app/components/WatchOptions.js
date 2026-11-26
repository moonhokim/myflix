import { useState } from 'react';
import { useLanguage } from './LanguageProvider';

const countryNames = new Intl.DisplayNames(['ko'], { type: 'region' });
const labels = { free: '무료', ads: '광고 포함 무료', flatrate: '구독', rent: '대여', buy: '구매' };

export default function WatchOptions({ providers, trailer }) {
  const { language, t } = useLanguage();
  const countryNames = new Intl.DisplayNames([language], { type: 'region' });
  const [country, setCountry] = useState('KR');
  const regions = providers?.regions || (providers ? { KR: providers } : {});
  const overseas = Object.keys(regions).filter((code) => code !== 'KR')
    .sort((a, b) => countryNames.of(a).localeCompare(countryNames.of(b), language));
  const { groups = [], link } = regions[country] || {};
  const hasFree = groups.some(({ type }) => type === 'free' || type === 'ads');

  return <section className="watch-info">
    <h2>{t("시청 가능한 곳")}</h2>
    <label>
      {t('시청 국가')}{' '}
      <select value={country} onChange={(event) => setCountry(event.target.value)}>
        {['KR', ...overseas].map((code) => <option key={code} value={code}>{countryNames.of(code)}</option>)}
      </select>
    </label>
    {!providers ? <p className="muted">{t("시청 정보를 불러오지 못했습니다.")}</p> : <>
      {!hasFree && <p className="muted">{t("이 국가에서 확인된 무료 시청 옵션이 없습니다.")}</p>}
      {groups.map(({ type, items }) => <div key={type}>
        <p className="muted">{t(labels[type])}</p>
        <div className="tags">{items.map(({ id, name }) => <span key={id}>{name}</span>)}</div>
      </div>)}
      {link && <a className="button secondary" href={link} target="_blank" rel="noreferrer">
        {t(hasFree ? '무료 시청 옵션 보기 ↗' : '시청 옵션 보기 ↗')}
      </a>}
      <p className="muted">{t("시청 정보 제공: JustWatch · TMDB. 재생 가능 여부는 실제 접속 국가와 제공처 조건에 따라 달라집니다.")}</p>
    </>}
    {trailer ? <a className="button secondary" href={trailer} target="_blank" rel="noreferrer">{t("▶ 트레일러 보기")}</a>
      : <p className="muted">{t("트레일러 정보가 없습니다.")}</p>}
  </section>;
}

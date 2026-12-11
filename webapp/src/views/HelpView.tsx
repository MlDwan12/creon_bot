import { useTranslation } from 'react-i18next';
import SupportLink from '../components/SupportLink';
import { tList } from '../i18n';
import s from './HelpView.module.css';

/** Кабинет заказчика: как устроена реклама в Fixum и частые вопросы. Креатору то же — «Обучение». */

/** Видеоуроки: ролик и обложка — в статике (public/learn/advertiser-<key>.mp4 и .jpg, scripts/demo/record.mjs). */
const VIDEOS = ['create', 'track', 'stats'];
export default function HelpView() {
  const { t } = useTranslation();
  const faq = t('help.faq', { returnObjects: true }) as unknown as {
    q: string;
    a: string;
  }[];
  return (
    <main className={s.page}>
      <h1>{t('help.title')}</h1>
      <ol className={s.steps}>
        {tList('onboarding.advertiser.steps').map((step, i) => (
          <li key={step}>
            <span className={s.num} aria-hidden="true">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      <h2 className="section-title">{t('help.videosTitle')}</h2>
      {/* <details> — как частые вопросы; preload="none" — ролик грузится, только когда нажали «играть» */}
      {VIDEOS.map((key) => (
        <details key={key} className={s.faq}>
          <summary>{t(`help.videos.${key}`)}</summary>
          <video
            className={s.video}
            src={`/learn/advertiser-${key}.mp4`}
            poster={`/learn/advertiser-${key}.jpg`}
            controls
            playsInline
            preload="none"
            aria-label={t(`help.videos.${key}`)}
          />
        </details>
      ))}

      <h2 className="section-title">{t('help.faqTitle')}</h2>
      {/* <details> — раскрывается сам, без кода и с клавиатуры */}
      {faq.map((f) => (
        <details key={f.q} className={s.faq}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}

      <SupportLink />
    </main>
  );
}

import { useEffect, useState } from 'react';
import { markLessonSeen } from '../api';
import { useTranslation } from 'react-i18next';
import { tList } from '../i18n';
import s from './LearnView.module.css';

/**
 * Уроки для креаторов: тексты — в словаре (learn.lessons.<key>), ролик и обложка — в статике
 * (public/learn/<key>.mp4 и .jpg, их пишет scripts/demo/record.mjs).
 * ponytail: список в коде, без админки — пока уроков несколько и меняются они редко.
 */
const LESSONS = ['take', 'shoot', 'submit', 'timing', 'withdraw', 'rules'];

export default function LearnView() {
  const { t } = useTranslation();
  /** Раскрыт один урок за раз — список короткий, видно все заголовки; -1 — все свёрнуты. */
  const [open, setOpen] = useState(0);
  // пункт «Прочитать урок» в чек-листе «Старт» (CreatorHome) — открыл «Обучение», значит прочитал
  // на сервере — отметка общая для мини-аппа и сайта; не дошло — отметится при следующем открытии
  useEffect(() => {
    markLessonSeen().catch(() => {});
  }, []);
  return (
    <main className={s.learn}>
      <header className={s.head}>
        <h1>{t('learn.title')}</h1>
        <p>{t('learn.subtitle')}</p>
      </header>

      {LESSONS.map((key, i) => (
        <section key={key} className={s.lesson}>
          <button
            id={`lesson-${key}`}
            type="button"
            className={s.lessonHead}
            aria-expanded={open === i}
            aria-controls={`lesson-body-${key}`}
            onClick={() => setOpen(open === i ? -1 : i)}
          >
            <span
              className={open === i ? `${s.num} ${s.on}` : s.num}
              aria-hidden="true"
            >
              {i + 1}
            </span>
            <span className={s.lessonTitle}>
              {t(`learn.lessons.${key}.title`)}
            </span>
            <svg
              className={open === i ? `${s.chevron} ${s.up}` : s.chevron}
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          {open === i && (
            <div
              id={`lesson-body-${key}`}
              className={s.lessonBody}
              role="region"
              aria-labelledby={`lesson-${key}`}
            >
              <ul className={s.keys}>
                {tList(`learn.lessons.${key}.keys`).map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
              {/* playsInline — иначе iPhone открывает ролик во весь экран; preload="none" — 30 МБ
                  уроков не грузятся, пока не нажали «играть» */}
              <video
                className={s.video}
                src={`/learn/${key}.mp4`}
                poster={`/learn/${key}.jpg`}
                controls
                playsInline
                preload="none"
                aria-label={t(`learn.lessons.${key}.title`)}
              />
              <p>{t(`learn.lessons.${key}.text`)}</p>
            </div>
          )}
        </section>
      ))}
    </main>
  );
}

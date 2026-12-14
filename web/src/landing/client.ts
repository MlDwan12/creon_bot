import './landing.css';
import { playDeal } from './deal';

/**
 * Единственный скрипт лендинга и юридических страниц: сцена сделки на первом экране и ссылки на бота — из /api/web/config (у прода и
 * дев-стенда боты разные, а сборка одна). Не ответил API — ссылки остаются на /login, там бот тоже есть.
 */
const scene = document.querySelector<HTMLElement>('.deal');
if (scene) playDeal(scene);

fetch('/api/web/config')
  .then((r) => (r.ok ? r.json() : null))
  .then((c: { botUrl: string | null } | null) => {
    if (c?.botUrl)
      document
        .querySelectorAll<HTMLAnchorElement>('a[data-bot]')
        .forEach((a) => (a.href = c.botUrl!));
  })
  .catch(() => {});

// Проверка вёрстки мини-аппа: все экраны трёх ролей на ширинах телефонов.
// Ищет горизонтальную прокрутку, текст, который не влезает в свой блок, элементы за краем экрана
// и наложенные друг на друга кнопки и ссылки. Пишет отчёт и скриншоты в scripts/demo/out/layout.
// Запуск — на демо-данных, как запись уроков (README): node scripts/demo/layout-check.mjs [ширина…]
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../package.json'));
const { chromium } = require('playwright');
process.loadEnvFile(join(here, '../../.env'));
const WEBAPP = process.env.DEMO_WEBAPP_URL ?? 'http://localhost:5173';
const DEMO_DB =
  process.env.DEMO_DATABASE_URL ??
  'postgresql://creon:creon@localhost:5442/creon_bot_demo';
const out = join(here, 'out/layout');
const WIDTHS = process.argv.slice(2).map(Number).filter(Boolean);
if (!WIDTHS.length) WIDTHS.push(320, 375, 390, 430);

// id — из seed.ts (RESTART IDENTITY, всё создаётся по порядку): пользователи — 6 брендов, героиня (7);
// заказы 1–9 опубликованы, 10 — на проверке; ролики 23 — на проверке, 24 — итог холда, 1 — одобрен
const ROLES = {
  creator: {
    user: { id: 9100000001, first_name: 'Алина', username: 'alina_demo' },
    paths: [
      '/',
      '/orders/2',
      '/orders/9',
      '/submissions',
      '/balance',
      '/profile',
      '/profile/advertiser',
      '/learn',
      '/report',
      '/support',
      '/privacy',
      '/terms',
    ],
  },
  advertiser: {
    user: { id: 9200000001, first_name: 'Зерно' },
    paths: [
      '/my-orders',
      '/my-orders/new',
      '/my-orders/2/edit',
      '/my-orders/9/review',
      '/my-orders/2/review',
      '/stats',
      '/help',
      '/account',
      '/creators/7',
    ],
  },
  moderator: {
    user: { id: 1, first_name: 'Ирина' },
    paths: [
      ...['', 'videos', 'orders', 'holds', 'reviews', 'reports', 'links'].map(
        (t) => (t ? `/mod?tab=${t}` : '/mod'),
      ),
      '/mod/orders',
      '/mod/orders/10',
      '/mod/orders/9',
      '/mod/videos/23',
      '/mod/videos/24',
      '/mod/videos/1',
      '/mod/payouts',
      '/mod/users',
      '/mod/creators/7',
      '/mod/me',
      '/mod/stats',
      '/mod/what-works',
      '/mod/support',
    ],
  },
};

function appUrl(path, user) {
  const fields = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ ...user, language_code: 'ru' }),
  };
  const check = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData')
    .update(process.env.BOT_TOKEN)
    .digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  const init = new URLSearchParams({ ...fields, hash }).toString();
  const params = new URLSearchParams({
    tgWebAppData: init,
    tgWebAppVersion: '8.0',
    tgWebAppPlatform: 'ios',
  });
  return `${WEBAPP}${path}#${params}`;
}

/** Выполняется в странице: список проблем вёрстки. */
function inspect() {
  const W = document.documentElement.clientWidth;
  const found = [];
  const name = (el) => {
    const cls = [...el.classList]
      .map((c) => c.replace(/^_|_[a-z0-9]{5}$/gi, ''))
      .join('.');
    const text = (el.innerText || el.getAttribute('aria-label') || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 50);
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${text ? ` «${text}»` : ''}`;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    // ≤ 1px — подписи только для экранного чтеца (.visually-hidden)
    return (
      r.width > 1 &&
      r.height > 1 &&
      st.visibility !== 'hidden' &&
      st.display !== 'none' &&
      Number(st.opacity) > 0.05
    );
  };
  // внутри горизонтальной прокрутки (ряды чипов) за край выходить можно
  const inScroller = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX;
      if (ox === 'auto' || ox === 'scroll') return true;
    }
    return false;
  };
  const ownText = (el) =>
    [...el.childNodes].some(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim(),
    );

  if (document.documentElement.scrollWidth > W + 1)
    found.push(
      `горизонтальная прокрутка страницы: ${document.documentElement.scrollWidth} > ${W}`,
    );

  const all = [...document.querySelectorAll('body *')].filter(
    (el) =>
      !['svg', 'path', 'video', 'img', 'canvas'].includes(
        el.tagName.toLowerCase(),
      ) &&
      !el.closest('svg') &&
      visible(el),
  );
  for (const el of all) {
    const st = getComputedStyle(el);
    // текст шире своего блока (обрезка с «…» — намеренная)
    if (
      ownText(el) &&
      el.scrollWidth > el.clientWidth + 1 &&
      el.clientWidth > 0 &&
      st.textOverflow !== 'ellipsis' &&
      !['auto', 'scroll'].includes(st.overflowX) &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
    )
      found.push(
        `текст не влезает (${el.scrollWidth} > ${el.clientWidth}px): ${name(el)}`,
      );
    const r = el.getBoundingClientRect();
    // за краем — только самый внешний блок, без каждой его строки и ячейки
    const pr = el.parentElement?.getBoundingClientRect();
    if (
      (r.right > W + 1 || r.left < -1) &&
      !(pr && (pr.right > W + 1 || pr.left < -1)) &&
      !inScroller(el) &&
      st.position !== 'fixed'
    )
      found.push(
        `за краем экрана (${Math.round(r.left)}…${Math.round(r.right)} при ширине ${W}): ${name(el)}`,
      );
  }

  // наложение кнопок, ссылок и полей друг на друга — в одном слое (фиксированная панель — свой слой)
  const layer = (el) => {
    for (let p = el; p; p = p.parentElement) {
      const pos = getComputedStyle(p).position;
      if (pos === 'fixed' || pos === 'sticky') return p;
    }
    return null;
  };
  const controls = all.filter((el) =>
    el.matches('button, a, input, textarea, select, [role="button"]'),
  );
  for (let i = 0; i < controls.length; i++)
    for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i];
      const b = controls[j];
      if (a.contains(b) || b.contains(a) || layer(a) !== layer(b)) continue;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) found.push(`наложение: ${name(a)} и ${name(b)}`);
    }
  // одна причина — одна строка: дубли от вложенных блоков схлопываются
  return [...new Set(found)];
}

execFileSync(
  'yarn',
  ['-s', 'ts-node', '--transpile-only', 'scripts/demo/seed.ts'],
  {
    cwd: join(here, '../..'),
    env: { ...process.env, DATABASE_URL: DEMO_DB },
    stdio: 'inherit',
  },
);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const report = [];
try {
  for (const [role, { user, paths }] of Object.entries(ROLES))
    for (const width of WIDTHS) {
      const context = await browser.newContext({
        viewport: { width, height: 800 },
        deviceScaleFactor: 2,
        locale: 'ru-RU',
        timezoneId: 'Europe/Moscow',
        reducedMotion: 'reduce',
        isMobile: true,
        hasTouch: true,
      });
      await context.addInitScript((r) => {
        try {
          localStorage.setItem('fixum:startHidden', '1');
          localStorage.setItem('modOnboarding.v1', '1');
          if (r !== 'moderator') localStorage.setItem('role', r);
        } catch {}
      }, role);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      for (const path of paths) {
        await page.goto(appUrl(path, user));
        await page.waitForLoadState('networkidle');
        await page
          .getByText('Загрузка…')
          .first()
          .waitFor({ state: 'detached', timeout: 8000 })
          .catch(() => {});
        await page.waitForTimeout(400);
        const problems = await page.evaluate(inspect);
        const landed =
          new URL(page.url()).pathname + new URL(page.url()).search;
        if (landed !== path)
          problems.unshift(`открылся другой экран: ${landed}`);
        problems.push(...errors.splice(0).map((e) => `ошибка страницы: ${e}`));
        const shot = `${role}${path.replace(/[/?=]/g, '_')}-${width}.png`;
        await page.screenshot({ path: join(out, shot), fullPage: true });
        report.push({ role, path, width, shot, problems });
        console.log(
          `${problems.length ? '✗' : '✓'} ${role} ${path} @${width}${problems.length ? ` — ${problems.length}` : ''}`,
        );
      }
      await context.close();
    }
} finally {
  await browser.close();
}

// отчёт: проблема → на каких ширинах
const lines = [];
for (const [role, { paths }] of Object.entries(ROLES))
  for (const path of paths) {
    const byProblem = new Map();
    for (const r of report.filter((r) => r.role === role && r.path === path))
      for (const p of r.problems)
        byProblem.set(p, [...(byProblem.get(p) ?? []), r.width]);
    if (!byProblem.size) continue;
    lines.push(`## ${role} ${path}`);
    for (const [p, ws] of byProblem) lines.push(`- [${ws.join(', ')}] ${p}`);
    lines.push('');
  }
writeFileSync(
  join(out, 'report.md'),
  lines.join('\n') || 'Проблем не найдено\n',
);
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`\nОтчёт: ${join(out, 'report.md')}`);

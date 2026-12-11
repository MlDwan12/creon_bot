// Записывает обучающие ролики креатора: сцена stage.html, в ней мини-апп с демо-данными (seed.ts).
// Как запустить — scripts/demo/README.md. Ролики — scripts/demo/out/<урок>.mp4.
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { writeMusic } from './music.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out'); // кадры и музыка — рабочие файлы
// ролики и обложки — сразу в статику мини-аппа: их показывает «Обучение» (LearnView)
const learnDir = join(here, '../../webapp/public/learn');
process.loadEnvFile(join(here, '../../.env'));
const WEBAPP = process.env.DEMO_WEBAPP_URL ?? 'http://localhost:5173';
const DEMO_DB =
  process.env.DEMO_DATABASE_URL ??
  'postgresql://creon:creon@localhost:5442/creon_bot_demo';
const HERO_TELEGRAM_ID = 9100000001; // как в seed.ts
// id заказа «Зерно»: seed.ts создаёт заказы по порядку с RESTART IDENTITY — он второй
const ZERNO_ORDER = 2;
const FPS = 30;

/** initData героини, подписанный BOT_TOKEN, — как его выдаёт Telegram (src/auth/init-data.util.ts). */
function initData() {
  const fields = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({
      id: HERO_TELEGRAM_ID,
      first_name: 'Алина',
      username: 'alina_demo',
      language_code: 'ru',
    }),
  };
  const check = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData')
    .update(process.env.BOT_TOKEN)
    .digest();
  const hash = createHmac('sha256', secret).update(check).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

/** Адрес мини-аппа с параметрами запуска Telegram в #: SDK считает, что открыт в Telegram (iOS, светлая тема). */
function appUrl(path) {
  const theme = {
    bg_color: '#ffffff',
    text_color: '#000000',
    hint_color: '#8e8e93',
    link_color: '#2481cc',
    button_color: '#2481cc',
    button_text_color: '#ffffff',
  };
  const hash = new URLSearchParams({
    tgWebAppData: initData(),
    tgWebAppVersion: '8.0',
    tgWebAppPlatform: 'ios',
    tgWebAppThemeParams: JSON.stringify(theme),
  });
  return `${WEBAPP}${path}#${hash}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Шаги сценария: палец, подписи, прокрутка. Жмём настоящей мышью в точку на сцене: телефон
 * увеличен transform'ом, и собственный click Playwright промахивается внутри такого iframe.
 */
function director(page) {
  const app = page.frameLocator('#app');
  const frame = () => page.frame({ url: (u) => u.href.startsWith(WEBAPP) });
  const stage = (fn, ...args) =>
    page.evaluate(([fn, args]) => window.stage[fn](...args), [fn, args]);
  const center = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const rect = (l) =>
    l.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    });

  /** Рамка элемента мини-аппа в координатах сцены (с учётом увеличения телефона). */
  async function box(locator, inStage = false) {
    await locator.waitFor();
    const r = await rect(locator);
    if (inStage) return r;
    const f = await page.locator('#app').evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, k: b.width / el.offsetWidth };
    });
    return {
      x: f.x + r.x * f.k,
      y: f.y + r.y * f.k,
      width: r.width * f.k,
      height: r.height * f.k,
    };
  }

  /** Ждём, пока прокрутка мини-аппа остановится. */
  async function settle() {
    let last = -1;
    for (let i = 0; i < 40; i++) {
      const y = await frame().evaluate(() => scrollY);
      if (y === last) return;
      last = y;
      await sleep(80);
    }
  }

  /** Элемент не виден целиком — плавно прокручиваем к нему, палец в это время «листает». */
  async function scrollTo(locator, block = 'center') {
    await locator.waitFor();
    const visible = await locator.evaluate((el) => {
      // кнопка действия и вкладки закреплены внизу — видны всегда
      if (el.closest('.bottom-bar, nav')) return true;
      const r = el.getBoundingClientRect();
      // снизу их же место: поверх контента
      return r.top >= 60 && r.bottom <= innerHeight - 110;
    });
    if (visible && block === 'center') return;
    // ponytail: прокрутка — только всего документа; появятся прокручиваемые блоки — искать их предка
    const before = await frame().evaluate(() => scrollY);
    const target = await locator.evaluate((el, block) => {
      const r = el.getBoundingClientRect();
      const top =
        block === 'start'
          ? r.top - 16
          : r.top + r.height / 2 - (innerHeight - 110) / 2;
      const max = document.documentElement.scrollHeight - innerHeight;
      return Math.max(0, Math.min(max, scrollY + top));
    }, block);
    if (Math.abs(target - before) < 8) return;
    const up = target > before;
    await stage('move', 640, up ? 1500 : 1050, 400);
    await Promise.all([
      frame().evaluate((top) => scrollTo({ top, behavior: 'smooth' }), target),
      stage('move', 640, up ? 1050 : 1500, 750),
    ]);
    await settle();
    await sleep(250);
  }

  return {
    app,
    stage,
    sleep,
    caption: (step, total, text) => stage('caption', step, total, text),
    scrollTo,
    /** Прокрутить на `dy` пикселей мини-аппа (жест пальцем вверх/вниз). */
    async swipe(dy) {
      const up = dy > 0;
      await stage('move', 640, up ? 1550 : 1050, 450);
      await Promise.all([
        frame().evaluate((dy) => scrollBy({ top: dy, behavior: 'smooth' }), dy),
        stage('move', 640, up ? 1050 : 1550, 900),
      ]);
      await settle();
      await sleep(300);
    },
    /** `inStage` — элемент самой сцены (окно подтверждения Telegram), а не мини-аппа. */
    async tap(locator, { after = 700, inStage = false } = {}) {
      if (!inStage) await scrollTo(locator);
      const { x, y } = center(await box(locator, inStage));
      await stage('move', x, y);
      await sleep(180);
      await Promise.all([stage('press'), page.mouse.click(x, y)]);
      await sleep(after);
    },
    /** Вставить текст в поле с курсором одним куском — как из буфера обмена. */
    paste: (text) => page.keyboard.insertText(text),
    /** Печатает в поле, где курсор (после tap). */
    async type(text, delay = 55) {
      await page.keyboard.type(text, { delay });
      await sleep(400);
    },
    /** Карточка-утверждение во весь кадр поверх телефона: заголовок и перечёркнутые пункты. */
    async slide(card, ms = 4200) {
      await stage('hideFinger');
      await stage('slide', card);
      await sleep(ms);
      await stage('hideCards');
      await sleep(700);
    },
    async spot(locator, ms = 1800, pad = 10) {
      await scrollTo(locator);
      await stage('spot', await box(locator), pad);
      await sleep(ms);
      await stage('unspot');
      await sleep(350);
    },
  };
}

/** Сценарии уроков. Тексты — для креатора, коротко: подпись читают за 2–3 секунды. */
const LESSONS = {
  take: {
    path: '/',
    title: 'Как взять заказ',
    text: 'Выберите задание и забронируйте его — меньше минуты',
    async run(d) {
      const { app } = d;
      await d.caption(
        1,
        4,
        'Во вкладке «Заказы» — задания с оплатой за просмотры',
      );
      await d.sleep(1400);
      await d.swipe(520);
      await d.sleep(500);
      await d.swipe(-520);

      await d.caption(2, 4, 'Выберите заказ и откройте его');
      await d.sleep(900);
      await d.tap(
        app.getByText('Кофейня «Зерно»: ролик про новый раф').first(),
        {
          after: 1200,
        },
      );

      await d.caption(
        3,
        4,
        'Смотрите ставку за 1000 просмотров и остаток бюджета',
      );
      await d.sleep(500);
      await d.spot(app.locator('main header').first(), 2200);
      await d.tap(app.getByRole('radio', { name: /10/ }).first(), {
        after: 300,
      });
      await d.spot(app.locator('section[aria-labelledby="calc-title"]'), 2000);
      await d.caption(3, 4, 'Прочитайте задание и требования к ролику');
      await d.scrollTo(
        app.getByText('Задание', { exact: true }).first(),
        'start',
      );
      await d.sleep(2600);

      await d.caption(4, 4, 'Нажмите «Откликнуться» — заказ за вами на 7 дней');
      await d.sleep(800);
      await d.tap(app.getByRole('button', { name: 'Откликнуться' }), {
        after: 900,
      });
      await d.spot(app.getByRole('status').first(), 2400);
    },
    end: {
      title: 'Заказ ваш!',
      points: [
        'Выбрали задание в каталоге',
        'Проверили ставку и требования',
        'Откликнулись — 7 дней на ролик',
      ],
      next: { label: 'Урок 2', text: 'Как снять ролик под требования' },
    },
  },

  shoot: {
    path: `/orders/${ZERNO_ORDER}`,
    title: 'Как снять ролик под требования',
    text: 'Всё, что нужно для съёмки, — в карточке заказа',
    async run(d) {
      const { app } = d;
      const req = (text) => app.getByRole('listitem').filter({ hasText: text });
      await d.caption(1, 3, 'В карточке заказа — формат ролика');
      await d.sleep(900);
      await d.spot(app.locator('main header [class*="tags"]'), 1800, 8);
      await d.spot(req('Вертикальное'), 1500, 8);
      await d.spot(req('15–45 сек'), 1500, 8);

      await d.caption(
        2,
        3,
        'Требования заказчика — пунктами. Не выполнили — модератор отклонит',
      );
      await d.sleep(600);
      await d.spot(req('Название «Зерно»'), 2000, 8);
      await d.spot(req('Без чужой музыки'), 2000, 8);

      await d.caption(3, 3, 'Посмотрите примеры и снимите в том же духе');
      await d.sleep(600);
      await d.spot(
        app
          .locator('section')
          .filter({ has: app.getByRole('heading', { name: 'Хотим так' }) }),
        3000,
      );
    },
    end: {
      title: 'Можно снимать',
      points: [
        'Формат — как в заказе',
        'Все требования выполнены',
        'Стиль — как в примерах',
      ],
      next: { label: 'Урок 3', text: 'Как сдать ролик и получить оплату' },
    },
  },

  submit: {
    path: '/submissions',
    title: 'Как сдать ролик и получить оплату',
    text: 'Опубликовали видео и набрали просмотры — отправьте его на проверку',
    async run(d) {
      const { app } = d;
      await d.caption(1, 4, 'Откройте «Мои отклики» и найдите заказ в работе');
      await d.sleep(1200);
      await d.spot(app.locator('article').first(), 2000);
      await d.tap(app.getByRole('link', { name: 'Отправить видео' }).first(), {
        after: 1200,
      });

      await d.caption(2, 4, 'Вставьте ссылку на опубликованный ролик');
      await d.sleep(600);
      // «Вставить ссылку»: буфер в iframe headless-браузеру не дают — кнопка ставит курсор в поле,
      // и ссылка вставляется одним куском (посимвольно нельзя: экран узнаёт ролик на середине и прячет поле)
      await d.tap(app.getByRole('button', { name: 'Вставить ссылку' }), {
        after: 250,
      });
      await d.paste(
        'https://www.tiktok.com/@alina.daily/video/7581234567890123456',
      );
      await d.sleep(500);
      await d.spot(app.locator('form [class*="video-card"]').first(), 1800);

      await d.caption(3, 4, 'Укажите просмотры — как сейчас в публикации');
      const views = app.locator('#views');
      await d.tap(views, { after: 300 });
      await d.type('18400', 110);
      await d.sleep(500);
      await d.spot(app.locator('form [class*="reserve"]').first(), 2600);

      await d.caption(4, 4, 'Отметьте пункты проверки и отправьте ролик');
      const boxes = app.locator('fieldset input[type="checkbox"]');
      const n = await boxes.count();
      for (let i = 0; i < n; i++) await d.tap(boxes.nth(i), { after: 120 });
      await d.sleep(400);
      await d.tap(app.getByRole('button', { name: 'Отправить на проверку' }), {
        after: 1100,
      });
      await d.spot(app.getByRole('status').first(), 2800);
    },
    end: {
      title: 'Ролик на проверке',
      points: [
        'Оплата за порог просмотров уже в резерве',
        'Модератор проверит ролик и зафиксирует просмотры',
        'Через 5 дней холда деньги можно вывести',
      ],
      next: { label: 'Урок 4', text: 'Когда сдавать ролик' },
    },
  },

  timing: {
    path: `/orders/${ZERNO_ORDER}`,
    title: 'Когда сдавать ролик',
    text: 'Почему не стоит ждать больших цифр',
    async run(d) {
      const { app } = d;
      await d.caption(1, 3, 'Бюджет заказа общий на всех креаторов');
      await d.sleep(900);
      await d.spot(app.locator('main header [class*="free"]'), 2600, 8);

      await d.caption(2, 3, 'Кончится бюджет — заказ закроется сам');
      await d.sleep(500);
      await d.tap(d.stageBack, { inStage: true, after: 1000 });
      const flow = app.getByText('Флоу: скетч про понедельник в офисе').first();
      await d.scrollTo(flow);
      await d.sleep(500);
      await d.tap(flow, { after: 1200 });
      await d.spot(app.locator('main header [class*="free"]'), 2800, 8);

      await d.caption(
        3,
        3,
        'Набрали порог — сдавайте сразу, не ждите больших цифр',
      );
      await d.sleep(500);
      await d.spot(
        app.locator('section[aria-labelledby="calc-title"] p').last(),
        3000,
      );
    },
    end: {
      title: 'Сдавайте вовремя',
      points: [
        'Бюджет общий и кончается',
        'Платим за просмотры на момент проверки',
        'Сдали сразу — успели получить оплату',
      ],
      next: { label: 'Урок 5', text: 'Как вывести деньги' },
    },
  },

  withdraw: {
    path: '/profile',
    title: 'Как вывести деньги',
    text: 'Укажите кошелёк USDT и отправьте заявку на вывод',
    async run(d) {
      const { app } = d;
      await d.caption(1, 4, 'В «Профиле» — ваш баланс и кошелёк для выплат');
      await d.sleep(1200);
      await d.spot(app.locator('a[href="/balance"]').first(), 2000);

      await d.caption(2, 4, 'Добавьте кошелёк USDT в сети TRC20');
      await d.tap(
        app.getByRole('button', { name: 'Добавить кошелёк USDT TRC20' }),
        {
          after: 600,
        },
      );
      const wallet = app.getByPlaceholder('T…');
      await d.tap(wallet, { after: 300 });
      // корректный по контрольной сумме адрес из sha256("fixum demo wallet") — ничей
      await d.type('THh2whsJeYNnrx3jnYZFBP4aWXhK1fgVoj', 35);
      await d.tap(app.getByRole('button', { name: 'Сохранить' }), {
        after: 1000,
      });

      await d.caption(
        3,
        4,
        'Откройте баланс: здесь сумма к выводу и деньги в холде',
      );
      await d.tap(app.locator('a[href="/balance"]').first(), { after: 1300 });
      await d.spot(app.locator('main section').first(), 2400);

      await d.caption(4, 4, 'Нажмите «Вывести» и подтвердите адрес');
      await d.tap(app.getByRole('button', { name: 'Вывести', exact: true }), {
        after: 1200,
      });
      await d.tap(d.stagePopupOk, { after: 1200, inStage: true });
      await d.spot(app.getByRole('status').first(), 2800);
    },
    end: {
      title: 'Заявка отправлена',
      points: [
        'Кошелёк сохранён в профиле',
        'Менеджер переведёт USDT на ваш адрес',
        'Бот пришлёт уведомление о выплате',
      ],
      next: { label: 'Урок 6', text: 'Правила площадки' },
    },
  },

  rules: {
    path: `/orders/${ZERNO_ORDER}`,
    title: 'Правила площадки',
    text: 'Два правила, чтобы ролики принимали, а деньги приходили',
    async run(d) {
      const { app } = d;
      await d.caption(1, 3, 'Не оставляйте контакты');
      await d.slide({
        title: 'Не оставляйте контакты в роликах и комментариях',
        items: ['@ник в соцсетях', 'Номер телефона', 'Ссылки на мессенджеры'],
      });

      await d.caption(2, 3, 'Вопросы и оплата — через поддержку Fixum');
      await d.sleep(600);
      await d.tap(app.getByRole('link', { name: /написать менеджеру/ }), {
        after: 1300,
      });
      await d.spot(app.locator('textarea'), 2600);

      await d.caption(3, 3, 'Только свои ролики');
      await d.slide({
        title: 'Чужие и перезалитые ролики не принимаются',
        items: [
          'Чужой ролик',
          'Перезалив со своего аккаунта',
          'Нарезка чужих видео',
        ],
      });
    },
    end: {
      title: 'Вы готовы брать заказы',
      points: [
        'Общение — через поддержку Fixum',
        'Только свои ролики',
        'Заказы ждут в каталоге',
      ],
    },
  },
};

/**
 * Кадры — через CDP screencast (JPEG с отметкой времени): встроенная запись Playwright пишет
 * VP8 с низким битрейтом, текст в ней мылится. Кадры приходят по изменениям — длительности берём
 * из отметок, ffmpeg раскладывает их в ровные 30 к/с.
 */
async function startCapture(page, dir) {
  mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(dir, `${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, t: metadata.timestamp });
    void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 92,
    maxWidth: 1080,
    maxHeight: 1920,
  });
  return async () => {
    await cdp.send('Page.stopScreencast');
    const end = Date.now() / 1000;
    const list = frames
      .map((f, i) => {
        const next = frames[i + 1]?.t ?? end;
        return `file '${f.file}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`;
      })
      .join('\n');
    // последний кадр — ещё раз: иначе concat не учтёт длительность последнего
    const txt = join(dir, 'frames.txt');
    writeFileSync(
      txt,
      `ffconcat version 1.0\n${list}\nfile '${frames.at(-1).file}'\n`,
    );
    return { txt, seconds: end - frames[0].t, count: frames.length };
  };
}

async function record(browser, key, music) {
  const lesson = LESSONS[key];
  const context = await browser.newContext({
    viewport: { width: 1080, height: 1920 },
    deviceScaleFactor: 1,
    locale: 'ru-RU',
    timezoneId: 'Europe/Moscow',
  });
  // чек-лист «Старт» в каталоге скрыт — у героини он уже пройден наполовину и отвлекает
  await context.addInitScript(() => {
    try {
      localStorage.setItem('fixum:startHidden', '1');
      localStorage.setItem('role', 'creator');
    } catch {}
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.warn('[страница]', e.message));
  await page.goto(pathToFileURL(join(here, 'stage.html')).href);
  await page.evaluate(() => document.fonts.ready);

  const n = Object.keys(LESSONS).indexOf(key) + 1;
  const tmp = join(out, `.frames-${key}`);
  rmSync(tmp, { recursive: true, force: true });
  await page.evaluate(
    ([url, tag]) => window.stage.open(url, tag),
    [appUrl(lesson.path), `· Урок ${n}`],
  );
  await page.evaluate((c) => window.stage.titleCard(c), {
    lesson: n,
    title: lesson.title,
    text: lesson.text,
  });
  // мини-апп грузится под заставкой
  await page.frameLocator('#app').locator('main').first().waitFor();
  await sleep(1500);

  const stop = await startCapture(page, tmp);
  await sleep(3000);
  await page.evaluate(() => window.stage.hideCards());
  await sleep(700);
  const d = director(page);
  d.stagePopupOk = page.locator('#popup-btns button[data-type="ok"]');
  d.stageBack = page.locator('#tg-left');
  await lesson.run(d);
  await d.stage('hideFinger');
  await sleep(500);
  await page.evaluate((c) => window.stage.endCard(c), lesson.end);
  await sleep(4200);
  const { txt, seconds, count } = await stop();
  await context.close();

  const file = join(learnDir, `${key}.mp4`);
  const fadeAt = Math.max(0, seconds - 2.5).toFixed(2);
  execFileSync(
    'ffmpeg',
    [
      ...['-y', '-loglevel', 'error'],
      ...['-f', 'concat', '-safe', '0', '-i', txt],
      ...['-i', music],
      ...['-vf', `fps=${FPS},format=yuv420p`],
      ...['-af', `afade=in:d=1.5,afade=out:st=${fadeAt}:d=2.5`],
      ...[
        '-c:v',
        'libx264',
        '-preset',
        'slow',
        '-crf',
        '20',
        '-profile:v',
        'high',
      ],
      ...['-c:a', 'aac', '-b:a', '160k'],
      ...['-t', seconds.toFixed(2), '-movflags', '+faststart', file],
    ],
    { stdio: 'inherit' },
  );
  rmSync(tmp, { recursive: true, force: true });
  // обложка плеера — заставка урока, пока ролик не запущен
  execFileSync('ffmpeg', [
    ...['-y', '-loglevel', 'error', '-ss', '1.5', '-i', file],
    ...['-frames:v', '1', '-vf', 'scale=540:-1', '-q:v', '4'],
    join(learnDir, `${key}.jpg`),
  ]);
  console.log(`${file}: ${seconds.toFixed(1)} с, ${count} кадров`);
}

// уроки идут сценарием: 2-й сдаёт ролик по отклику из 1-го — поэтому каждый раз чистые
// демо-данные и все уроки по порядку
execFileSync(
  'yarn',
  ['-s', 'ts-node', '--transpile-only', 'scripts/demo/seed.ts'],
  {
    cwd: join(here, '../..'),
    env: { ...process.env, DATABASE_URL: DEMO_DB },
    stdio: 'inherit',
  },
);
mkdirSync(out, { recursive: true });
mkdirSync(learnDir, { recursive: true });
const music = join(out, 'music.wav');
writeMusic(music, 90);
const browser = await chromium.launch();
try {
  for (const k of Object.keys(LESSONS)) await record(browser, k, music);
} finally {
  await browser.close();
}

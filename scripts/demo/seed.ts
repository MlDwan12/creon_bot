/**
 * Демо-данные для записи обучающих роликов (scripts/demo/README.md): живой каталог, история
 * креатора, деньги к выводу. Только для отдельной демо-базы — сначала очищает все таблицы.
 *   DATABASE_URL=…/creon_bot_demo yarn ts-node --transpile-only scripts/demo/seed.ts
 * Бренды и люди вымышленные. Деньги — по правилам src/orders/budget.ts (целые центы).
 */
import { PrismaPg } from '@prisma/adapter-pg';
import {
  Cabinet,
  type Order,
  OrderCategory,
  OrderStatus,
  PayoutStatus,
  PrismaClient,
  SubmissionStatus,
  VideoOrientation,
  VideoPlatform,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { payoutFor } from '../../src/orders/budget';
import { termsOf } from '../../src/orders/order-status';

const url = process.env.DATABASE_URL ?? '';
// защита от запуска на рабочей базе: сид стирает всё
if (!/_demo(\?|$)/.test(url))
  throw new Error('Нужна демо-база: DATABASE_URL должен кончаться на _demo');

/** Telegram ID героини уроков — им подписывает initData record.mjs. */
export const HERO_TELEGRAM_ID = 9100000001;

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url }),
});
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const usd = (v: number) => Math.round(v * 100);
const code = () => randomBytes(9).toString('base64url');
const { TIKTOK, INSTAGRAM, YOUTUBE, X } = VideoPlatform;

/** Ссылка на ролик площадки — свой вид у каждой: так в отчёте и статистике разные площадки. */
function videoUrlFor(platform: VideoPlatform, n: number) {
  const id = String(n).padStart(4, '0');
  if (platform === INSTAGRAM)
    return `https://www.instagram.com/reel/DemoReel${id}/`;
  if (platform === YOUTUBE)
    return `https://www.youtube.com/shorts/demoShrt${id.slice(1)}`;
  if (platform === X)
    return `https://x.com/demo_creator/status/18700000000000${id}`;
  return `https://www.tiktok.com/@demo.creator/video/73990000000000${id}`;
}

async function main() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );

  const brands = await Promise.all(
    ['Зерно', 'FitBox', 'Lumi', 'PixelPlay', 'Флоу', 'Homey'].map((name, i) =>
      prisma.user.create({
        data: {
          telegramId: 9200000001 + i,
          firstName: name,
          cabinet: Cabinet.ADVERTISER,
          advertiserAt: ago(60),
          createdAt: ago(70),
        },
      }),
    ),
  );
  const [zerno, fitbox, lumi, pixel, flow, homey] = brands;

  const hero = await prisma.user.create({
    data: {
      telegramId: HERO_TELEGRAM_ID,
      firstName: 'Алина',
      username: 'alina_demo',
      cabinet: Cabinet.CREATOR,
      lessonSeenAt: ago(30),
      language: 'ru',
      createdAt: ago(45),
    },
  });
  const others = await Promise.all(
    ['Максим', 'Даша', 'Егор', 'Вика', 'Тимур', 'Соня'].map((firstName, i) =>
      prisma.user.create({
        data: {
          telegramId: 9100000002 + i,
          firstName,
          cabinet: Cabinet.CREATOR,
          createdAt: ago(50 - i),
        },
      }),
    ),
  );

  type OrderSeed = {
    advertiserId: number;
    title: string;
    description: string;
    category: OrderCategory;
    platforms: VideoPlatform[];
    cpm: number;
    budget: number;
    minViews: number;
    maxPayout?: number;
    durations: [number, number];
    requirements: string[];
    daysAgo: number;
    deadlineDays: number;
    status?: OrderStatus;
    targetUrl?: string;
  };
  const orderSeeds: OrderSeed[] = [
    {
      advertiserId: homey.id,
      title: 'Homey: умная лампа — распаковка и первый запуск',
      description:
        'Распакуйте лампу, подключите её к телефону и покажите 2–3 сценария: будильник-рассвет, ' +
        'режим «кино», управление голосом. Честные впечатления приветствуются.',
      category: OrderCategory.TECH,
      platforms: [YOUTUBE, X],
      cpm: 2.5,
      budget: 2000,
      minViews: 2000,
      maxPayout: 150,
      durations: [30, 90],
      requirements: ['Покажите приложение Homey на экране телефона'],
      daysAgo: 0.6,
      deadlineDays: 21,
    },
    {
      advertiserId: zerno.id,
      title: 'Кофейня «Зерно»: ролик про новый раф',
      description:
        'Снимите короткий ролик о том, как вы пробуете новый лавандовый раф в «Зерне». ' +
        'Лёгкий тон, живые эмоции, крупный план напитка. Название кофейни — в кадре или голосом.',
      category: OrderCategory.FOOD,
      platforms: [TIKTOK, INSTAGRAM],
      cpm: 1.5,
      budget: 600,
      minViews: 1000,
      maxPayout: 60,
      durations: [15, 45],
      requirements: [
        'Название «Зерно» в кадре или голосом',
        'Без чужой музыки с авторскими правами',
      ],
      daysAgo: 0.25,
      deadlineDays: 14,
    },
    {
      advertiserId: fitbox.id,
      title: 'FitBox: тренировка дома за 15 минут',
      description:
        'Покажите короткую домашнюю тренировку с резинками FitBox: 3–4 упражнения, ' +
        'подсказки по технике, результат после занятия.',
      category: OrderCategory.FITNESS,
      platforms: [TIKTOK, YOUTUBE],
      cpm: 2,
      budget: 1500,
      minViews: 1000,
      maxPayout: 120,
      durations: [30, 60],
      requirements: ['Резинки FitBox видны в кадре'],
      daysAgo: 1.2,
      deadlineDays: 20,
    },
    {
      advertiserId: lumi.id,
      title: 'Lumi: утренний уход за кожей',
      description:
        'Расскажите о своём утреннем уходе и добавьте в него сыворотку Lumi. ' +
        'Покажите текстуру и как кожа выглядит после.',
      category: OrderCategory.BEAUTY,
      platforms: [INSTAGRAM, TIKTOK],
      cpm: 1.8,
      budget: 900,
      minViews: 500,
      durations: [20, 60],
      requirements: ['Дневной свет, без фильтров на лице'],
      daysAgo: 2,
      deadlineDays: 12,
    },
    {
      advertiserId: pixel.id,
      title: 'PixelPlay: первые впечатления от новой игры',
      description:
        'Сыграйте первые 10 минут в «Звёздный рейд» и снимите реакцию: что понравилось, ' +
        'что удивило. Запись экрана плюс вы в углу кадра.',
      category: OrderCategory.GAMING,
      platforms: [YOUTUBE, TIKTOK],
      cpm: 1.2,
      budget: 2500,
      minViews: 1000,
      maxPayout: 100,
      durations: [30, 120],
      requirements: ['Название игры звучит в начале ролика'],
      daysAgo: 3,
      deadlineDays: 25,
    },
    {
      advertiserId: flow.id,
      title: 'Флоу: скетч про понедельник в офисе',
      description:
        'Смешной скетч о понедельнике: забытые задачи, сто чатов, и как всё спасает ' +
        'таск-трекер «Флоу». Можно с друзьями.',
      category: OrderCategory.ENTERTAINMENT,
      platforms: [TIKTOK],
      cpm: 1,
      budget: 300,
      minViews: 1000,
      durations: [15, 60],
      requirements: [],
      daysAgo: 6,
      deadlineDays: 5,
    },
    // закрытые — из них история заработка героини
    {
      advertiserId: lumi.id,
      title: 'Lumi: вечерний уход за 3 шага',
      description: 'Вечерний уход с пенкой и кремом Lumi.',
      category: OrderCategory.BEAUTY,
      platforms: [INSTAGRAM, TIKTOK],
      cpm: 1.6,
      budget: 500,
      minViews: 500,
      durations: [20, 60],
      requirements: [],
      daysAgo: 35,
      deadlineDays: -10,
      status: OrderStatus.CLOSED,
    },
    {
      advertiserId: zerno.id,
      title: 'Кофейня «Зерно»: завтрак с собой',
      description: 'Утро с кофе и круассаном из «Зерна».',
      category: OrderCategory.FOOD,
      platforms: [TIKTOK, INSTAGRAM],
      cpm: 1.4,
      budget: 400,
      minViews: 1000,
      durations: [15, 45],
      requirements: [],
      daysAgo: 28,
      deadlineDays: -5,
      status: OrderStatus.CLOSED,
    },
  ];

  // заказ «Зерна» для уроков заказчика: идёт 12 дней, роликов много, есть ссылка на товар.
  // Последним в списке — id остальных заказов не меняются (record.mjs: ZERNO_ORDER)
  orderSeeds.push({
    advertiserId: zerno.id,
    title: 'Кофейня «Зерно»: осеннее меню',
    description:
      'Попробуйте новые осенние напитки «Зерна» — тыквенный латте и пряный какао — и расскажите, ' +
      'какой понравился больше. Уютная атмосфера, крупные планы, название кофейни в кадре.',
    category: OrderCategory.FOOD,
    platforms: [TIKTOK, INSTAGRAM, YOUTUBE],
    cpm: 1.4,
    budget: 1200,
    minViews: 1000,
    maxPayout: 80,
    durations: [15, 60],
    requirements: ['Название «Зерно» в кадре или голосом'],
    daysAgo: 12,
    deadlineDays: 18,
    targetUrl: 'https://zerno.example/menu',
  });

  const orders: Order[] = [];
  for (const [i, o] of orderSeeds.entries()) {
    const created = ago(o.daysAgo);
    orders.push(
      await prisma.order.create({
        data: {
          advertiserId: o.advertiserId,
          title: o.title,
          description: o.description,
          exampleUrls: [1, 2, 3].map(
            (n) =>
              `https://www.tiktok.com/@fixum.examples/video/740000000000000${i}${n}`,
          ),
          category: o.category,
          platforms: o.platforms,
          orientation: VideoOrientation.VERTICAL,
          minDurationSec: o.durations[0],
          maxDurationSec: o.durations[1],
          requirements: o.requirements,
          budgetMinor: usd(o.budget),
          approvedBudgetMinor: usd(o.budget),
          feePercent: 20,
          cpmMinor: usd(o.cpm),
          minViews: o.minViews,
          maxPayoutMinor: o.maxPayout ? usd(o.maxPayout) : null,
          deadline: new Date(Date.now() + o.deadlineDays * DAY),
          targetUrl: o.targetUrl ?? null,
          status: o.status ?? OrderStatus.OPEN,
          moderatorId: 1,
          createdAt: created,
          moderationRequestedAt: created,
          decidedAt: new Date(created.getTime() + 3_600_000),
          closedAt: o.status === OrderStatus.CLOSED ? ago(3) : null,
          // как в сиде дев-стенда: бот не шлёт по демо-заказам советы
          insightsSentAt: new Date('2000-01-01'),
        },
      }),
    );
  }
  const [homeyO, , fitboxO, lumiO, pixelO, flowO, lumiOld, zernoOld, autumnO] =
    orders;

  let videoN = 0;
  /** Одобренный ролик: деньги начислены, `finalDaysAgo` — холд уже прошёл (к выводу). */
  async function approved(
    order: Order,
    creatorId: number,
    views: number,
    daysAgo: number,
    finalDaysAgo?: number,
  ) {
    videoN += 1;
    const payout = payoutFor(views, order.cpmMinor!, order.maxPayoutMinor);
    // ежедневные замеры в холде (как у ScheduledJob): просмотры растут ещё на ~25% — из них
    // столбики «Просмотры по дням» в статистике заказчика
    const holdDays = Math.min(5, daysAgo - (finalDaysAgo ?? 0));
    const checks = Array.from({ length: Math.floor(holdDays) }, (_, d) => ({
      views: Math.round(views * (1 + (0.25 * (d + 1)) / 5)),
      source: 'CHECK' as const,
      at: ago(daysAgo - d - 1),
    }));
    return prisma.submission.create({
      data: {
        orderId: order.id,
        creatorId,
        trackCode: code(),
        videoUrl: videoUrlFor(
          order.platforms[videoN % order.platforms.length],
          videoN,
        ),
        clicks: order.targetUrl ? Math.round(views * 0.012) : 0,
        status: SubmissionStatus.MODERATOR_APPROVED,
        views,
        likes: Math.round(views * 0.07),
        payoutMinor: payout,
        agreedPayoutMinor: payout,
        terms: termsOf(order),
        moderatorId: 1,
        createdAt: ago(daysAgo + 3),
        submittedAt: ago(daysAgo + 1),
        decidedAt: ago(daysAgo),
        finalizedAt: finalDaysAgo === undefined ? null : ago(finalDaysAgo),
        viewSnapshots: {
          create: [
            {
              views: Math.round(views * 0.8),
              source: 'SUBMIT',
              at: ago(daysAgo + 1),
            },
            { views, source: 'APPROVE', at: ago(daysAgo) },
            ...checks,
          ],
        },
      },
    });
  }

  // героиня: два ролика после холда (к выводу), один в холде, одна выплата уже пришла
  await approved(lumiOld, hero.id, 31_200, 20, 15); // 49.92
  await approved(zernoOld, hero.id, 42_500, 12, 7); // 59.50
  await approved(fitboxO, hero.id, 11_550, 1); // 23.10, в холде
  await prisma.payout.create({
    data: {
      creatorId: hero.id,
      amountMinor: usd(40),
      wallet: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
      status: PayoutStatus.PAID,
      moderatorId: 1,
      createdAt: ago(9),
      decidedAt: ago(8),
    },
  });

  // другие креаторы — чтобы у заказов был потраченный бюджет
  const spend: [Order, number][] = [
    [homeyO, 24_000],
    [fitboxO, 38_000],
    [fitboxO, 17_400],
    [lumiO, 52_000],
    [lumiO, 9_800],
    [pixelO, 61_000],
    [pixelO, 26_500],
    [flowO, 96_000],
    [flowO, 88_000],
    [lumiOld, 18_000],
    [zernoOld, 30_000],
  ];
  for (const [i, [order, views]] of spend.entries())
    await approved(order, others[i % others.length].id, views, 2 + i, 1);

  // «Осеннее меню»: ролики всех креаторов в разные дни — от свежих (в холде) до прошедших холд
  const autumn = [
    [32_000, 10],
    [21_500, 9],
    [14_800, 8],
    [9_600, 6],
    [27_300, 5],
    [6_200, 3],
    [18_900, 2],
    [4_100, 1],
  ];
  for (const [i, [views, daysAgo]] of autumn.entries())
    await approved(
      autumnO,
      [...others, hero][i % (others.length + 1)].id,
      views,
      daysAgo,
      daysAgo > 5 ? daysAgo - 5 : undefined,
    );
  // уроки модератора: в очереди — новый заказ, сданный ролик и итог холда, в «Выплатах» — заявка
  await prisma.order.create({
    data: {
      advertiserId: fitbox.id,
      title: 'FitBox: протеиновый батончик после тренировки',
      description:
        'Снимите перекус после тренировки с батончиком FitBox: откройте, попробуйте, скажите, ' +
        'чем он вам зашёл. Живо, без сценария, батончик — крупным планом.',
      exampleUrls: [1, 2, 3].map(
        (n) =>
          `https://www.tiktok.com/@fixum.examples/video/74000000000000${90 + n}`,
      ),
      category: OrderCategory.FITNESS,
      platforms: [TIKTOK, INSTAGRAM],
      orientation: VideoOrientation.VERTICAL,
      minDurationSec: 15,
      maxDurationSec: 60,
      requirements: ['Батончик FitBox в кадре крупным планом'],
      budgetMinor: usd(600),
      feePercent: 20,
      minViews: 1000,
      deadline: new Date(Date.now() + 21 * DAY),
      status: OrderStatus.PENDING_MODERATION,
      createdAt: ago(0.25),
      // 6 часов в очереди — оранжевым, «ждут дольше 4 часов»
      moderationRequestedAt: ago(0.25),
      insightsSentAt: new Date('2000-01-01'),
    },
  });
  // сдан 2 дня назад «почти ровно на порог» — сигнал накрутки, а сейчас просмотров уже больше
  const reserve = payoutFor(
    pixelO.minViews,
    pixelO.cpmMinor!,
    pixelO.maxPayoutMinor,
  );
  await prisma.submission.create({
    data: {
      orderId: pixelO.id,
      creatorId: others[1].id,
      trackCode: code(),
      videoUrl: videoUrlFor(TIKTOK, 90),
      status: SubmissionStatus.SUBMITTED,
      views: 1_040,
      likes: 96,
      payoutMinor: reserve,
      agreedPayoutMinor: reserve,
      terms: termsOf(pixelO),
      createdAt: ago(4),
      submittedAt: ago(0.2),
      viewSnapshots: {
        create: [{ views: 1_040, likes: 96, source: 'SUBMIT', at: ago(0.2) }],
      },
    },
  });
  await approved(pixelO, others[2].id, 15_400, 6); // холд прошёл — в «Итогах»
  await prisma.user.update({
    where: { id: others[0].id },
    data: {
      payoutWallet: 'TCdV4uagM7n7EFykkbJRTjXiQFiTBxQt3k',
      walletChangedAt: ago(30),
    },
  });
  await prisma.payout.create({
    data: {
      creatorId: others[0].id,
      amountMinor: usd(35),
      wallet: 'TCdV4uagM7n7EFykkbJRTjXiQFiTBxQt3k',
      status: PayoutStatus.REQUESTED,
      createdAt: ago(0.1),
    },
  });

  // воронка заказов «Зерна»: открыли заказ — больше, чем взяли
  const viewers = await Promise.all(
    Array.from({ length: 24 }, (_, i) =>
      prisma.user.create({
        data: { telegramId: 9300000001 + i, firstName: `Зритель ${i + 1}` },
      }),
    ),
  );
  for (const order of [autumnO, zernoOld])
    await prisma.orderView.createMany({
      data: [...viewers, ...others].map((u) => ({
        orderId: order.id,
        userId: u.id,
      })),
    });

  const [heroCheck] = await prisma.$queryRaw<{ available: bigint }[]>`
    SELECT SUM("payoutMinor") FILTER (WHERE "finalizedAt" IS NOT NULL) AS available
    FROM "Submission" WHERE "creatorId" = ${hero.id}`;
  console.log(
    `Демо-данные: ${orders.length} заказов, ${others.length + 1} креаторов. ` +
      `К выводу у героини: ${(Number(heroCheck.available) - usd(40)) / 100} USDT`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());

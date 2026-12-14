import type { CSSProperties, ReactNode } from 'react';

/**
 * Живая сцена первого экрана: сделка за четыре шага — бюджет, ролик, проверка, оплата. Одна картинка
 * SVG, поэтому сама масштабируется под телефон. Что видно на каком шаге, решает CSS по data-step
 * (landing.css), сами шаги переключает deal.ts. Сумм и валюты нет намеренно: оплата — монета
 * со знаком «play», платят за просмотры.
 */

const INK = '#17141f';
const LIME = '#d6f44c';
const LIME_DARK = '#a9c91f';
const VIOLET = '#5a2dff';
const VIOLET_DARK = '#3a16c4';

const STEPS = [
  { title: ['Бренд задаёт', 'бюджет'], note: 'Потратить больше нельзя' },
  { title: ['Креатор публикует', 'ролик'] },
  {
    title: ['Модератор', 'проверяет ролик'],
    note: 'Платите за подтверждённые просмотры',
  },
  { title: ['Просмотры', 'становятся оплатой'] },
];

/** Элемент, который виден на шаге `on`; на остальных — прозрачен и сдвинут на `off`. */
function Move({
  on,
  off,
  delay = 0,
  x = 0,
  y = 0,
  children,
}: {
  on: number;
  off: string;
  delay?: number;
  x?: number;
  y?: number;
  children: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        className={`mv on${on}`}
        style={{ '--off': off, '--delay': `${delay}s` } as CSSProperties}
      >
        {children}
      </g>
    </g>
  );
}

function Coin({ size, rotate = 0 }: { size: number; rotate?: number }) {
  return (
    <g transform={`scale(${size / 100}) rotate(${rotate} 50 50)`}>
      <circle cx="50" cy="50" r="50" fill={LIME_DARK} />
      <circle cx="50" cy="47" r="47" fill={LIME} />
      <circle
        cx="50"
        cy="47"
        r="36"
        fill="none"
        stroke={LIME_DARK}
        strokeWidth="5"
      />
      <path
        d="M41 31v32l26-16z"
        fill={INK}
        stroke={INK}
        strokeWidth="5"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Стопка монет: `count` дисков, верхний — со знаком «play». Начало координат — левый низ стопки. */
function Stack({ count }: { count: number }) {
  const top = -30 - count * 32;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(0 ${-30 - (i + 1) * 32})`}>
          <path
            d="M2 0v32a81 30 0 0 0 162 0v-32z"
            fill={i % 2 ? '#bfe02f' : LIME_DARK}
          />
          <ellipse cx="83" cy="0" rx="81" ry="30" fill={LIME} />
        </g>
      ))}
      <ellipse
        cx="83"
        cy={top}
        rx="60"
        ry="20"
        fill="none"
        stroke={LIME_DARK}
        strokeWidth="4"
      />
      <path d={`M71 ${top - 11}v22l28-11z`} fill={INK} />
    </>
  );
}

/** Кадр ролика — лавандовый раф; рисунок свой, 270×480. */
function Reel() {
  return (
    <g transform="scale(0.874)" clipPath="url(#reel)">
      <clipPath id="reel">
        <rect width="270" height="480" rx="30" />
      </clipPath>
      <rect width="270" height="480" fill="#ff9a5c" />
      <circle cx="206" cy="112" r="64" fill="#ffd9a8" />
      <rect y="356" width="270" height="124" fill="#7a3b22" />
      <rect y="356" width="270" height="10" fill="#5f2c18" />
      <ellipse cx="135" cy="398" rx="86" ry="13" fill="#5f2c18" />
      <path
        d="M76 176h118l-14 206a16 16 0 0 1-16 14h-58a16 16 0 0 1-16-14z"
        fill="#fff3e4"
      />
      <path
        d="M80 226h110l-11 152a12 12 0 0 1-12 10h-64a12 12 0 0 1-12-10z"
        fill="#b98cff"
      />
      <path
        d="M84 288c20 12 36-10 54 0s30 8 48-2l-7 92a12 12 0 0 1-12 10h-64a12 12 0 0 1-12-10z"
        fill="#8a4f2d"
      />
      <path
        d="M70 178c-8-26 16-42 34-34 8-22 44-24 54-2 22-10 46 10 40 36z"
        fill="#fff"
      />
      <path
        d="M168 150L204 62"
        stroke="#4f5e00"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <g fill="#6a3df0">
        <circle cx="204" cy="62" r="9" />
        <circle cx="192" cy="74" r="8" />
        <circle cx="208" cy="80" r="8" />
        <circle cx="188" cy="92" r="8" />
        <circle cx="202" cy="98" r="8" />
        <circle cx="184" cy="110" r="7" />
      </g>
      <path
        d="M98 206l8 150"
        stroke="#fff"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.45"
      />
      <g fill="#fff">
        <path d="M242 262c-14-10-20-17-14-25 5-6 12-3 14 2 2-5 9-8 14-2 6 8 0 15-14 25z" />
        <path d="M228 286h28v20h-16l-8 8v-8h-4z" />
        <path d="M228 344l28-12-9 28-6-11z" />
      </g>
    </g>
  );
}

/** Монеты вылетают из ролика (около 135, 330) и ложатся в кошелёк: место, размер, поворот, пауза. */
const COINS = [
  { x: 334, y: 270, size: 84, rotate: -14, delay: 0.45 },
  { x: 410, y: 252, size: 92, rotate: 12, delay: 0.67 },
  { x: 500, y: 266, size: 62, rotate: 22, delay: 0.89 },
  { x: 262, y: 226, size: 50, rotate: -20, delay: 1.1 },
];

export function DealScene() {
  return (
    <div className="deal" data-step="1">
      <svg
        viewBox="0 0 592 620"
        role="img"
        aria-label="Как проходит сделка: бренд задаёт бюджет, креатор публикует ролик, модератор проверяет его, просмотры становятся оплатой"
      >
        {STEPS.map(({ title, note }, i) => (
          <g key={title[0]} className={`caption on${i + 1}`}>
            <rect x="36" y="34" width="96" height="38" rx="19" />
            <text className="dealstep" x="84" y="60" textAnchor="middle">
              Шаг {i + 1}
            </text>
            <text className="dealtitle">
              <tspan x="36" y="118">
                {title[0]}
              </tspan>
              <tspan x="36" y="161">
                {title[1]}
              </tspan>
            </text>
            {note && (
              <text className="dealnote" x="36" y="581">
                {note}
              </text>
            )}
          </g>
        ))}

        {/* 1. Бюджет: стопки монет поднимаются снизу */}
        {[4, 7, 6].map((count, i) => (
          <Move
            key={count}
            on={1}
            off="translateY(330px)"
            delay={0.08 * i}
            x={36 + 176 * i}
            y={506}
          >
            <Stack count={count} />
          </Move>
        ))}
        <Move
          on={1}
          off="translateY(-260px) rotate(-120deg)"
          delay={0.45}
          x={78}
          y={212}
        >
          <Coin size={84} />
        </Move>

        {/* 2 и 4. Ролик: на шаге оплаты возвращается — монеты летят из него */}
        <g transform="translate(52 212)">
          <g className="reel">
            <Reel />
          </g>
        </g>
        <Move on={2} off="translateX(40px)" delay={0.25} x={322} y={322}>
          <text className="dealviews" y="48" data-views="">
            12&nbsp;400
          </text>
          <text className="dealviewslabel" y="84">
            просмотров
          </text>
        </Move>

        {/* 3. Проверка */}
        <Move
          on={3}
          off="scale(0.3) rotate(-40deg)"
          delay={0.1}
          x={156}
          y={212}
        >
          <circle cx="140" cy="140" r="140" fill={INK} />
          <path
            d="M86 144l35 35 73-74"
            fill="none"
            stroke={LIME}
            strokeWidth="25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Move>

        {/* 4. Оплата: задняя стенка кошелька, монеты, передняя стенка */}
        <Move on={4} off="translateY(260px)" x={300} y={312}>
          <path
            d="M0 79V35A26 26 0 0 1 26 9h192a18 18 0 0 1 18 18v52z"
            fill={VIOLET_DARK}
          />
        </Move>
        {COINS.map((c) => (
          <Move
            key={c.x}
            on={4}
            off={`translate(${135 - c.x}px, ${330 - c.y}px) scale(0.3) rotate(-240deg)`}
            delay={c.delay}
            x={c.x}
            y={c.y}
          >
            <Coin size={c.size} rotate={c.rotate} />
          </Move>
        ))}
        <Move on={4} off="translateY(260px)" x={300} y={310}>
          <g transform="scale(0.873)">
            <path
              d="M0 40h270a30 30 0 0 1 30 30v116a30 30 0 0 1-30 30H30a30 30 0 0 1-30-30z"
              fill={VIOLET}
            />
            <path
              d="M0 62a24 24 0 0 0 24 14h276v14H24A40 40 0 0 1 0 82z"
              fill={VIOLET_DARK}
            />
            <path d="M300 108h-66a26 26 0 0 0 0 52h66z" fill={VIOLET_DARK} />
            <circle cx="236" cy="134" r="10" fill={LIME} />
          </g>
        </Move>
      </svg>
      {/* без JS сцена стоит на месте — и кнопка не нужна: показывает её deal.ts */}
      <button type="button" aria-label="Остановить анимацию" hidden>
        <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true">
          <path className="iconpause" d="M4 2.5h3v11H4zM9 2.5h3v11H9z" />
          <path className="iconplay" d="M4 2.5v11l9-5.5z" />
        </svg>
      </button>
    </div>
  );
}

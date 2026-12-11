// Фоновая музыка для обучающих роликов: синтезируем сами, поэтому без чужих авторских прав.
// Лёгкий поп в 96 BPM: пэд, арпеджио (щипок Karplus–Strong), бас, мягкие барабаны, ревер.
// Детерминирована: тот же файл при каждом запуске. Отдельно: node scripts/demo/music.mjs out.wav
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const BPM = 96;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

/** Аккорды по тактам: IV–V–iii–vi в до мажоре (Fmaj7 – G6 – Em7 – Am7), MIDI-ноты. */
const CHORDS = [
  [53, 57, 60, 64],
  [55, 59, 62, 64],
  [52, 55, 59, 62],
  [57, 60, 64, 67],
];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/** Простой генератор псевдослучайных чисел — шум одинаковый от запуска к запуску. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function writeMusic(file, seconds = 90) {
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const sendL = new Float32Array(n); // в ревер
  const sendR = new Float32Array(n);
  const rand = rng(7);
  const bars = Math.ceil(seconds / BAR);
  const add = (buf, i, v) => {
    if (i >= 0 && i < n) buf[i] += v;
  };

  for (let bar = 0; bar < bars; bar++) {
    const chord = CHORDS[bar % 4];
    const t0 = bar * BAR;
    const drums = bar >= 4 && bar < bars - 2; // вступление и концовка — без барабанов

    // пэд: треугольник + синус, медленная атака, затухание к концу такта
    for (const [v, m] of chord.entries()) {
      const f = hz(m);
      const start = Math.floor(t0 * SR);
      const len = Math.floor(BAR * 1.15 * SR);
      let lp = 0;
      for (let k = 0; k < len; k++) {
        const t = k / SR;
        const env = Math.min(1, t / 0.6) * Math.exp(-t / 3);
        const ph = (f * t + v * 0.13) % 1;
        const tri = 4 * Math.abs(ph - 0.5) - 1;
        const raw = 0.6 * tri + 0.4 * Math.sin(2 * Math.PI * f * 1.003 * t);
        lp += 0.08 * (raw - lp); // мягче — меньше верхов
        const s = lp * env * 0.055;
        const pan = 0.35 + 0.1 * v;
        add(L, start + k, s * (1 - pan));
        add(R, start + k, s * pan);
        add(sendL, start + k, s * 0.5);
        add(sendR, start + k, s * 0.5);
      }
    }

    // арпеджио восьмыми, октавой выше — щипок Karplus–Strong
    const arp = [0, 1, 2, 3, 2, 1, 2, 3].map((i) => chord[i] + 12);
    for (const [j, m] of arp.entries()) {
      const start = Math.floor((t0 + j * BEAT * 0.5) * SR);
      const period = Math.round(SR / hz(m));
      const ring = Float32Array.from({ length: period }, () => rand() * 2 - 1);
      const len = Math.floor(0.9 * SR);
      const vel = j % 2 ? 0.07 : 0.1;
      const pan = j % 2 ? 0.65 : 0.35;
      for (let k = 0, p = 0; k < len; k++) {
        const a = ring[p];
        const b = ring[(p + 1) % period];
        ring[p] = 0.996 * 0.5 * (a + b);
        p = (p + 1) % period;
        const s = a * vel * Math.min(1, k / 40);
        add(L, start + k, s * (1 - pan));
        add(R, start + k, s * pan);
        add(sendL, start + k, s * 0.7);
        add(sendR, start + k, s * 0.7);
      }
    }

    // бас: синус по долям 1, «и» второй, 3
    for (const beat of [0, 1.5, 2]) {
      const start = Math.floor((t0 + beat * BEAT) * SR);
      const f = hz(chord[0] - 24);
      const len = Math.floor(BEAT * 1.2 * SR);
      for (let k = 0; k < len; k++) {
        const t = k / SR;
        const env = Math.min(1, t / 0.01) * Math.exp(-t / 0.35);
        const s =
          (Math.sin(2 * Math.PI * f * t) +
            0.25 * Math.sin(4 * Math.PI * f * t)) *
          env *
          0.16;
        add(L, start + k, s);
        add(R, start + k, s);
      }
    }

    if (!drums) continue;
    for (let beat = 0; beat < 4; beat++) {
      const at = Math.floor((t0 + beat * BEAT) * SR);
      // бочка на 1 и 3: синус с падающей частотой
      if (beat % 2 === 0) {
        let ph = 0;
        for (let k = 0; k < 0.3 * SR; k++) {
          const t = k / SR;
          ph += (2 * Math.PI * (45 + 90 * Math.exp(-t / 0.03))) / SR;
          const s = Math.sin(ph) * Math.exp(-t / 0.09) * 0.32;
          add(L, at + k, s);
          add(R, at + k, s);
        }
      }
      // хлопок на 2 и 4: шум с быстрым затуханием
      if (beat % 2 === 1) {
        let hp = 0;
        let prev = 0;
        for (let k = 0; k < 0.18 * SR; k++) {
          const t = k / SR;
          const x = rand() * 2 - 1;
          hp = 0.7 * (hp + x - prev);
          prev = x;
          const s = hp * Math.exp(-t / 0.045) * 0.09;
          add(L, at + k, s);
          add(R, at + k, s);
          add(sendL, at + k, s * 0.6);
          add(sendR, at + k, s * 0.6);
        }
      }
      // хай-хэт восьмыми, вторая восьмая с лёгким свингом
      for (const half of [0, 1]) {
        const h = at + Math.floor((half ? 0.56 : 0) * BEAT * SR);
        let hp = 0;
        let prev = 0;
        const vel = half ? 0.022 : 0.03;
        for (let k = 0; k < 0.05 * SR; k++) {
          const x = rand() * 2 - 1;
          hp = 0.35 * (hp + x - prev);
          prev = x;
          const s = hp * Math.exp(-k / SR / 0.012) * vel;
          add(L, h + k, s * 0.8);
          add(R, h + k, s);
        }
      }
    }
  }

  // ревер: четыре гребенчатых фильтра на канал (схема Шрёдера), разные задержки — объём
  for (const [dry, send, delays] of [
    [L, sendL, [1557, 1617, 1491, 1422]],
    [R, sendR, [1277, 1356, 1188, 1116]],
  ]) {
    for (const d of delays) {
      const buf = new Float32Array(d);
      for (let i = 0, p = 0; i < n; i++) {
        const y = buf[p];
        buf[p] = send[i] + y * 0.82;
        p = (p + 1) % d;
        dry[i] += y * 0.09;
      }
    }
  }

  // нормализация к −3 дБ и 16-бит WAV
  let peak = 0;
  for (let i = 0; i < n; i++)
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const gain = 0.7 / peak;
  const wav = Buffer.alloc(44 + n * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + n * 4, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SR, 24);
  wav.writeUInt32LE(SR * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    wav.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, L[i] * gain)) * 32767),
      44 + i * 4,
    );
    wav.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, R[i] * gain)) * 32767),
      46 + i * 4,
    );
  }
  writeFileSync(file, wav);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  writeMusic(process.argv[2] ?? 'music.wav', Number(process.argv[3] ?? 90));

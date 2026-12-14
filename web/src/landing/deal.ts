/** Переключает шаги сцены сделки (DealScene.tsx): 4 шага по 3 секунды, по кругу. */
const STEP_MS = 3000;
const VIEWS = 12400;

export function playDeal(scene: HTMLElement) {
  const button = scene.querySelector('button')!;
  const counter = scene.querySelector('[data-views]')!;
  let step = 1;
  let timer = 0;
  let counting = 0;

  const showViews = (n: number) =>
    (counter.textContent = n.toLocaleString('ru-RU'));

  function show(next: number) {
    step = next;
    scene.dataset.step = String(step);
    clearInterval(counting);
    if (step !== 2) return;
    // счётчик просмотров: быстро в начале, плавно к концу
    let tick = 0;
    showViews(0);
    counting = window.setInterval(() => {
      tick += 1;
      showViews(Math.round(VIEWS * (1 - (1 - tick / 36) ** 3)));
      if (tick === 36) clearInterval(counting);
    }, 45);
  }

  function play(on: boolean) {
    clearInterval(timer);
    clearInterval(counting);
    showViews(VIEWS);
    if (on) timer = window.setInterval(() => show((step % 4) + 1), STEP_MS);
    scene.classList.toggle('paused', !on);
    button.setAttribute(
      'aria-label',
      on ? 'Остановить анимацию' : 'Запустить анимацию',
    );
  }

  button.hidden = false;
  button.addEventListener('click', () =>
    play(scene.classList.contains('paused')),
  );

  // просили меньше движения — стоим на итоговом кадре, запустить можно кнопкой
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) show(4);
  play(!calm);
}

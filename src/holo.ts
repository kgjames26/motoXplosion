import type { Collector } from './level';

/**
 * v2.86: a holographic collector shown big, like a lenticular card: its 2-3 pictures swap as the
 * phone is tilted left/right, under a rainbow foil that slides with the tilt. Without a tilt sensor
 * (computer, or permission refused) the finger dragged across the card does the same, and the card
 * sways on its own when left alone. A tap turns it over (name, story, the steps); outside closes.
 */
const UPSCALE = 1.35;

type OrientationPerm = { requestPermission?: () => Promise<'granted' | 'denied'> };

export function openCollector(c: Collector, owned: boolean, where: string): void {
  const ov = document.createElement('div');
  ov.className = 'sv-ov holo-ov';
  const frames = c.frames.map((src, i) => `<img class="hl-frame" data-i="${i}" src="${src}" alt="" draggable="false">`).join('');
  ov.innerHTML = `<button class="sv-close" aria-label="Fermer">✕</button>
<div class="sv-card holo-card${owned ? '' : ' locked'}"><div class="sv-inner">
  <div class="sv-face sv-front">${frames}<i class="hl-foil"></i><i class="hl-glare"></i><span class="hl-step"></span><span class="hl-badge">★ COLLECTOR</span>${owned ? '' : `<span class="hl-lock">🔒 ${where}</span>`}</div>
  <div class="sv-face sv-back"><div class="sv-back-in">
    <small>Collection holographique · ${c.id + 1}/20</small>
    <em>★ Collector</em>
    <b>${c.name}</b>
    <p>${c.bio}</p>
    <i>${c.steps.join(' → ')}</i>
    <i>⭐ ${where}</i>
  </div></div>
</div></div>
<div class="sv-hint">Penche le téléphone (ou glisse le doigt) · touche pour retourner</div>`;
  document.body.appendChild(ov);
  const box = ov.querySelector<HTMLElement>('.sv-card')!;
  const front = ov.querySelector<HTMLElement>('.sv-front')!;
  const imgs = [...ov.querySelectorAll<HTMLImageElement>('.hl-frame')];
  const step = ov.querySelector<HTMLElement>('.hl-step')!;
  const first = imgs[0];

  const fit = (): void => {
    const nw = first.naturalWidth || 345;
    const nh = first.naturalHeight || 275;
    const m = Math.max(22, Math.min(innerWidth, innerHeight) * 0.08);
    const s = Math.min(UPSCALE, (innerWidth - 2 * m) / nw, (innerHeight - 2 * m - 18) / nh);
    box.style.width = `${Math.round(nw * s)}px`;
    box.style.height = `${Math.round(nh * s)}px`;
    box.style.setProperty('--fs', `${Math.max(11, Math.min(nw, nh) * s * 0.055)}px`);
  };
  fit();
  if (!first.complete) first.addEventListener('load', fit, { once: true });
  addEventListener('resize', fit);
  requestAnimationFrame(() => ov.classList.add('in'));

  // ---- tilt: t in -1..1
  let target = 0;
  let t = 0;
  let lastInput = -1e9;
  let base: number | null = null;
  const onTilt = (e: DeviceOrientationEvent): void => {
    if (e.beta == null || e.gamma == null) return;
    // the game is played in landscape: then the left/right tilt is beta
    const ang = (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
    const raw = ang === 90 ? -e.beta : ang === 270 || ang === -90 ? e.beta : e.gamma;
    if (base === null) base = raw;
    base += (raw - base) * 0.004; // slowly re-centres on the way the phone is held
    target = Math.max(-1, Math.min(1, (raw - base) / 18));
    lastInput = performance.now();
  };
  const perm = (window.DeviceOrientationEvent as unknown as OrientationPerm | undefined)?.requestPermission;
  if (perm) perm.call(window.DeviceOrientationEvent).then((r) => r === 'granted' && addEventListener('deviceorientation', onTilt)).catch(() => {});
  else addEventListener('deviceorientation', onTilt);
  const onMove = (e: PointerEvent): void => {
    const r = box.getBoundingClientRect();
    target = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    lastInput = performance.now();
  };
  box.addEventListener('pointermove', onMove);

  let raf = 0;
  let shown = -1;
  const tick = (now: number): void => {
    // left alone: a slow sway, so the card shows what it holds
    const goal = now - lastInput > 1800 ? Math.sin(now / 1100) * 0.95 : target;
    t += (goal - t) * 0.12;
    const n = imgs.length;
    const p = ((t + 1) / 2) * (n - 1);
    imgs.forEach((im, i) => (im.style.opacity = String(Math.max(0, Math.min(1, 1 - (Math.abs(p - i) - 0.3) * 2.5)))));
    const cur = Math.round(p);
    if (cur !== shown) {
      shown = cur;
      step.textContent = c.steps[cur] ?? '';
    }
    front.style.setProperty('--tx', t.toFixed(3));
    box.style.setProperty('--ry', `${(t * 9).toFixed(2)}deg`);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  const close = (): void => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', fit);
    removeEventListener('deviceorientation', onTilt);
    ov.classList.remove('in');
    ov.classList.add('out');
    setTimeout(() => ov.remove(), 240);
  };
  ov.addEventListener('click', (e) => {
    e.stopPropagation();
    const el = e.target as HTMLElement;
    if (el.closest('.sv-close') || !el.closest('.sv-card')) close();
    else ov.classList.toggle('flipped');
  });
}

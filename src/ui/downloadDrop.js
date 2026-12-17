// ui/downloadDrop.js — the little ball that falls into the Descargas tab the
// moment a download starts: the queue has a visible home before its screen
// opens. Pure flourish: it must never get in the way of the download itself.
import { Container, colors } from 'flet-box';

const BALL = 12;
const FALL_MS = 520;

/**
 * Drops a ball from the pressed control into the Descargas tab of the bottom
 * navigation. `fromElement` is the control that started the download (the
 * event's currentTarget).
 */
export const dropToDownloadsTab = (fromElement) => {
  try {
    const target = document.getElementById('nav-downloads');
    if (!fromElement || !target) return;
    const from = fromElement.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const startX = from.left + from.width / 2 - BALL / 2;
    const startY = from.top + from.height / 2 - BALL / 2;
    // Lands on the icon's middle, a touch above the tab's own centre.
    const endX = to.left + to.width / 2 - 4;
    const endY = to.top + to.height / 2 - 4;
    const ball = Container({
      position: 'fixed',
      left: `${startX}px`,
      top: `${startY}px`,
      width: `${BALL}px`,
      height: `${BALL}px`,
      borderRadius: 999,
      bgColor: colors.primary,
      zIndex: 9999,
      opacity: 1,
      // Falling: `top` accelerates like gravity while `left` eases to the tab,
      // and the ball shrinks into the icon instead of stopping on top of it.
      transition: [
        `top ${FALL_MS}ms cubic-bezier(0.55, 0, 1, 0.45)`,
        `left ${FALL_MS}ms cubic-bezier(0.2, 0.6, 0.4, 1)`,
        `width ${FALL_MS}ms ease-in`,
        `height ${FALL_MS}ms ease-in`,
        `opacity 140ms ${FALL_MS - 140}ms`,
      ].join(', '),
    });
    document.body.appendChild(ball);
    if (ball.style) ball.style.pointerEvents = 'none';
    requestAnimationFrame(() => {
      ball.update({ left: `${endX}px`, top: `${endY}px`, width: '8px', height: '8px', opacity: 0 });
    });
    setTimeout(() => ball.remove(), FALL_MS + 220);
  } catch {
    // A broken flourish must never break the download.
  }
};

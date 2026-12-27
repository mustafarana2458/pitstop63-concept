import type Lenis from "lenis";
import { BRAKE, END, FINISH, STOPS } from "./lap";

/**
 * The scroll position is the only source of truth for the whole lap.
 * Buttons and keys move the scroll; nothing sets the drink directly.
 */
export const track = { lenis: null as Lenis | null, top: 0, step: 1, goal: null as number | null };

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const scrolled = () => (window.scrollY - track.top) / track.step;

function to(i: number, duration: number) {
  const y = Math.round(track.top + i * track.step);
  if (track.lenis) track.lenis.scrollTo(y, { duration, easing: ease });
  else window.scrollTo(0, y);
}

/** Scrolls to a position on the lap, in screens. */
export function goTo(i: number) {
  const goal = Math.min(END, Math.max(0, i));
  track.goal = goal;
  to(goal, Math.min(2.6, 0.75 + 0.25 * Math.abs(goal - scrolled())));
}
const nearest = (p: number) => STOPS.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a));
/** Repeated presses add up, even while the page is still moving. */
export const nudge = (n: number) => goTo(STOPS[Math.min(STOPS.length - 1, Math.max(0, STOPS.indexOf(nearest(track.goal ?? scrolled())) + n))]);

/** Brings a half-way scroll to rest on the nearest drink or chapter. Any new input cancels it. */
export function watchSettle() {
  let timer = 0, touching = false;
  const settle = () => {
    const p = scrolled();
    if (touching || !track.lenis || p <= 0 || p >= END) { if (!touching) track.goal = null; return; }
    // Drinks and chapters always rest whole. The tunnel may rest anywhere; the landing either waits or completes.
    if (p > FINISH + 0.5 && p <= BRAKE) { track.goal = null; return; }
    const near = p <= FINISH + 0.5 ? Math.min(FINISH, Math.round(p)) : p < BRAKE + 0.35 ? BRAKE : END, off = Math.abs(p - near);
    if (off * track.step < 1.5) { track.goal = null; return; }
    to(near, 0.5 + off * 0.9);
  };
  const arm = () => { clearTimeout(timer); timer = window.setTimeout(settle, 180); };
  const input = () => { track.goal = null; };
  const down = () => { touching = true; input(); clearTimeout(timer); };
  const up = (e: TouchEvent) => { if (e.touches.length === 0) { touching = false; arm(); } };
  addEventListener("scroll", arm, { passive: true });
  addEventListener("wheel", input, { passive: true });
  addEventListener("touchstart", down, { passive: true });
  addEventListener("touchend", up, { passive: true });
  addEventListener("touchcancel", up, { passive: true });
  return () => {
    clearTimeout(timer);
    removeEventListener("scroll", arm); removeEventListener("wheel", input);
    removeEventListener("touchstart", down); removeEventListener("touchend", up); removeEventListener("touchcancel", up);
  };
}

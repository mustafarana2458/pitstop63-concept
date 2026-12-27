import type Lenis from "lenis";
import { LAST } from "./drinks";

/**
 * The scroll position is the only source of truth for the hero.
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

export function goTo(i: number) {
  const goal = Math.min(LAST, Math.max(0, i));
  track.goal = goal;
  to(goal, Math.min(1.9, 0.75 + 0.25 * Math.abs(goal - scrolled())));
}
/** Repeated presses add up, even while the page is still moving. */
export const nudge = (n: number) => goTo((track.goal ?? Math.round(scrolled())) + n);

/** Brings a half-way scroll to rest on the nearest drink. Any new input cancels it. */
export function watchSettle() {
  let timer = 0, touching = false;
  const settle = () => {
    const p = scrolled();
    if (touching || !track.lenis || p <= 0 || p >= LAST) { if (!touching) track.goal = null; return; }
    const near = Math.round(p), off = Math.abs(p - near);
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

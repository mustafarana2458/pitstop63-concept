import { END } from "./lap";
import { scrolled, track } from "./scroller";
import { rig } from "./store";

/** Runs before the first paint (see layout.tsx): decides between the full intro and the very short one. A session cookie is shared by all tabs and ends with the browser. */
export const INTRO_SCRIPT = `try{if(/(^|; )ps63=1/.test(document.cookie)&&!/[?&]intro=1(&|$)/.test(location.search))document.documentElement.dataset.intro="short"}catch(e){}`;
export const isShort = () => document.documentElement.dataset.intro === "short";
export const introSeen = () => { document.cookie = "ps63=1; path=/; SameSite=Lax"; };

/** Which 3D a refreshed page is looking at. The cup's stage slides away during the screen after the landing, and goes first while any of it shows. */
export const inView = () => {
  const g = document.getElementById("garage")!.getBoundingClientRect(), cups = scrolled() < END + 1;
  return { cups, car: !cups && g.top < innerHeight * 0.9 && g.bottom > 0 };
};

const KEY = "ps63-at", SECTIONS = ["menu", "garage", "visit", "end"];
const top = (id: string) => (document.getElementById(id)?.getBoundingClientRect().top ?? 0) + scrollY;

/** Kept as "lap, 4.02 screens" or "garage, 310 pixels in", which survives fonts loading late or a resized window better than one pixel number. */
export function savePlace() {
  const lap = scrolled(), id = lap < END ? "lap" : SECTIONS.filter((s) => top(s) <= scrollY + 1).at(-1) ?? "menu";
  try { sessionStorage.setItem(KEY, JSON.stringify({ id, at: id === "lap" ? lap : scrollY - top(id) })); } catch { /* storage switched off */ }
}

/** After a refresh, puts the page and the cup straight back where they were. Safe to call again once the layout has settled. */
export function restorePlace() {
  const how = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type;
  let y = 0;
  if (isShort() && how !== "navigate") try {
    const p = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (p) y = p.id === "lap" ? track.top + p.at * track.step : top(p.id) + p.at;
  } catch { /* start at the top */ }
  y = Math.round(y);
  track.lenis?.resize(); // it may still know the page as shorter than it is
  if (Math.abs(scrollY - y) > 0.5) { if (track.lenis) track.lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y); }
  rig.s = Math.min(END, Math.max(0, scrolled())); rig.v = 0;
}
